import { describe, expect, it, vi } from 'vitest';
import { RUBRIC_CRITERIA } from '../../data/bioglowSeason';
import {
  STORAGE_KEY,
  computeRubricTotals,
  createEmptyTeamRecord,
  isTeamRecordNonEmpty,
  loadStorageState,
  saveStorageState,
} from '../storage';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('storage utilities', () => {
  it('creates an empty team record with safe defaults', () => {
    const team = createEmptyTeamRecord({ teamNumber: '1234', teamName: 'Canopy Bots' });
    expect(team.id.length).toBeGreaterThan(0);
    expect(team.teamNumber).toBe('1234');
    expect(team.teamName).toBe('Canopy Bots');
    expect(team.rubricScores).toEqual({});
    expect(team.awardNominations).toEqual([]);
    expect(team.askedQuestionIds).toEqual([]);
    expect(isTeamRecordNonEmpty(team)).toBe(true);

    const blank = createEmptyTeamRecord();
    expect(isTeamRecordNonEmpty(blank)).toBe(false);
  });

  it('recovers gracefully from missing, corrupt, or invalid localStorage payloads', () => {
    const emptyStore = createMemoryStorage();
    const fresh = loadStorageState(emptyStore);
    expect(fresh.version).toBe(1);
    expect(fresh.teams).toHaveLength(1);
    expect(fresh.activeTeamId).toBe(fresh.teams[0].id);

    const corruptStore = createMemoryStorage({ [STORAGE_KEY]: '{not valid json' });
    const recovered = loadStorageState(corruptStore);
    expect(recovered.version).toBe(1);
    expect(recovered.teams).toHaveLength(1);

    const wrongVersionStore = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 99, teams: [] }),
    });
    expect(loadStorageState(wrongVersionStore).teams).toHaveLength(1);
  });

  it('normalizes malformed fields inside a v1 storage payload', () => {
    const weirdStore = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 1,
        activeTeamId: 'non-existent-id',
        teams: [
          {
            id: 'team-a',
            teamNumber: 4242, // wrong type -> coerced to ''
            teamName: 'BioBuilders',
            sections: {
              general: 'Friendly group',
              innovationProject: 123, // wrong type -> coerced to ''
            },
            rubricScores: {
              'ip-identify-problem': { score: 4, exceedsComment: 'Great depth' },
              'ip-identify-research': { score: 99, exceedsComment: 'bad score' }, // invalid score -> null
              badRow: 'not-an-object',
            },
            awardNominations: ['breakthrough', 'invalid-award', 'breakthrough'],
            askedQuestionIds: ['q-1', '', 'q-1', 42],
          },
          'not-an-object',
        ],
      }),
    });

    const loaded = loadStorageState(weirdStore);
    expect(loaded.teams).toHaveLength(1);
    expect(loaded.activeTeamId).toBe('team-a');

    const team = loaded.teams[0];
    expect(team.teamNumber).toBe('');
    expect(team.teamName).toBe('BioBuilders');
    expect(team.sections.general).toBe('Friendly group');
    expect(team.sections.innovationProject).toBe('');
    expect(team.rubricScores['ip-identify-problem']).toEqual({
      score: 4,
      exceedsComment: 'Great depth',
    });
    expect(team.rubricScores['ip-identify-research']).toEqual({
      score: null,
      exceedsComment: 'bad score',
    });
    expect(team.rubricScores.badRow).toBeUndefined();
    expect(team.awardNominations).toEqual(['breakthrough']);
    expect(team.askedQuestionIds).toEqual(['q-1']);
  });

  it('saves state cleanly and returns structured error on QuotaExceededError', () => {
    const store = createMemoryStorage();
    const team = createEmptyTeamRecord({ id: 't1', teamNumber: '101' });
    const state = { version: 1 as const, activeTeamId: 't1', teams: [team] };

    expect(saveStorageState(state, store)).toEqual({ ok: true });
    expect(loadStorageState(store).teams[0].teamNumber).toBe('101');

    const failingStore: Storage = {
      ...store,
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError');
      }),
    };
    const res = saveStorageState(state, failingStore);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('QuotaExceededError');
  });

  it('detects non-empty records across sections, scores, awards, and asked questions', () => {
    const blank = createEmptyTeamRecord();
    expect(isTeamRecordNonEmpty(blank)).toBe(false);

    expect(
      isTeamRecordNonEmpty({
        ...blank,
        sections: { ...blank.sections, feedbackGreatJob: 'Nice teamwork' },
      })
    ).toBe(true);

    expect(
      isTeamRecordNonEmpty({
        ...blank,
        rubricScores: { 'ip-identify-problem': { score: 3, exceedsComment: '' } },
      })
    ).toBe(true);

    expect(
      isTeamRecordNonEmpty({
        ...blank,
        awardNominations: ['motivate'],
      })
    ).toBe(true);

    expect(
      isTeamRecordNonEmpty({
        ...blank,
        askedQuestionIds: ['q-welcome-years'],
      })
    ).toBe(true);
  });

  it('computes partial IP, RD, Dual-CV totals and missing Exceeds comments accurately', () => {
    const summary = computeRubricTotals(
      {
        'ip-identify-problem': { score: 3, exceedsComment: '' },
        'ip-identify-research': { score: 4, exceedsComment: '' }, // dual CV, missing comment!
        'rd-identify-resources': { score: 4, exceedsComment: 'Cited local ecologist' }, // dual CV, has comment
        'rd-create-attachments': { score: 2, exceedsComment: '' },
      },
      RUBRIC_CRITERIA
    );

    expect(summary.ip).toEqual({ pts: 7, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(summary.rd).toEqual({ pts: 6, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(summary.dualCv).toEqual({ pts: 8, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(summary.missingExceedsCount).toBe(1);
    expect(summary.missingExceedsRowIds).toEqual(['ip-identify-research']);
  });
});

import { createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { RUBRIC_CRITERIA } from '../../data/bioglowSeason';
import {
  buildExportFilename,
  exportTeamAsJson,
  exportTeamAsMarkdown,
  exportTeamAsText,
  sanitizeFilenameSegment,
} from '../exportNotes';
import {
  STORAGE_KEY,
  computeRubricTotals,
  createEmptyTeamRecord,
  loadStorageState,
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

describe('Challenger Storage, Export & XSS Edge-Case Probes', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('recovers from wrong version, empty teams array, dangling activeTeamId, duplicate IDs, and invalid rubricScores', () => {
    // version: 2
    const v2 = loadStorageState(
      createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          version: 2,
          activeTeamId: 't1',
          teams: [{ id: 't1', teamNumber: '123' }],
        }),
      })
    );
    expect(v2.version).toBe(1);
    expect(v2.teams).toHaveLength(1);
    expect(v2.teams[0].teamNumber).toBe('');

    // teams: []
    const emptyTeams = loadStorageState(
      createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          version: 1,
          activeTeamId: 'ghost',
          teams: [],
        }),
      })
    );
    expect(emptyTeams.teams).toHaveLength(1);
    expect(emptyTeams.activeTeamId).toBe(emptyTeams.teams[0].id);

    // Invalid rubricScores levels (0, 5, "abc", 2.5, "4") + duplicate IDs + dangling activeTeamId
    const malformed = loadStorageState(
      createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          version: 1,
          activeTeamId: 'dangling-id',
          teams: [
            {
              id: 'dup-id',
              teamNumber: '100',
              rubricScores: {
                'ip-identify-problem': { score: 0, exceedsComment: '' },
                'ip-identify-research': { score: 5, exceedsComment: '' },
                'ip-design-plan': { score: 'abc', exceedsComment: '' },
                'ip-design-involvement': { score: 2.5, exceedsComment: '' },
                'ip-create-innovation': { score: '4', exceedsComment: '' },
                'ip-create-model': { score: 3, exceedsComment: '' },
              },
            },
            {
              id: 'dup-id',
              teamNumber: '200',
            },
          ],
        }),
      })
    );
    expect(malformed.teams).toHaveLength(2);
    expect(malformed.activeTeamId).toBe('dup-id');
    expect(malformed.teams[0].id).not.toBe(malformed.teams[1].id);
    expect(malformed.teams[0].rubricScores['ip-identify-problem']).toBeUndefined();
    expect(malformed.teams[0].rubricScores['ip-identify-research']).toBeUndefined();
    expect(malformed.teams[0].rubricScores['ip-design-plan']).toBeUndefined();
    expect(malformed.teams[0].rubricScores['ip-design-involvement']).toBeUndefined();
    expect(malformed.teams[0].rubricScores['ip-create-innovation']).toBeUndefined();
    expect(malformed.teams[0].rubricScores['ip-create-model']).toEqual({
      score: 3,
      exceedsComment: '',
    });

    // Throwing getItem / disabled storage
    const throwingStorage: Storage = {
      ...createMemoryStorage(),
      getItem: () => {
        throw new DOMException('SecurityError');
      },
    };
    const safe = loadStorageState(throwingStorage);
    expect(safe.version).toBe(1);
    expect(safe.teams).toHaveLength(1);
  });

  it('sanitizes path traversal and OS-reserved filename inputs cleanly', () => {
    expect(sanitizeFilenameSegment('../../etc/passwd')).toBe('etc-passwd');
    expect(sanitizeFilenameSegment('..\\..\\Windows\\System32')).toBe('Windows-System32');
    expect(sanitizeFilenameSegment('<>:"/\\|?*')).toBe('untitled-team');
    expect(sanitizeFilenameSegment('   \t\n  ')).toBe('untitled-team');

    expect(
      buildExportFilename({ teamNumber: '../../etc/passwd', teamName: '<>:"/\\|?*' }, 'md')
    ).toBe('fll-bioglow-etc-passwd-notes.md');
    expect(buildExportFilename({ teamNumber: '', teamName: 'CON' }, 'txt')).toBe(
      'fll-bioglow-CON-notes.txt'
    );
    expect(buildExportFilename({ teamNumber: '   ', teamName: '  ' }, 'json')).toBe(
      'fll-bioglow-untitled-team-notes.json'
    );
  });

  it('exports accurate partial totals, [MISSING EXCEEDS COMMENT] flags, and valid JSON', () => {
    const team = createEmptyTeamRecord({
      id: 'edge-team',
      teamNumber: '9001',
      teamName: 'Canopy <Bots> & Co',
      judgingRoom: 'Room A',
    });
    team.rubricScores = {
      'ip-identify-problem': { score: 2, exceedsComment: '' },
      'ip-identify-research': { score: 4, exceedsComment: '   ' }, // whitespace-only -> missing!
      'rd-identify-strategy': { score: 1, exceedsComment: '' },
      'rd-design-ideas': { score: 4, exceedsComment: 'Used decision matrix' },
    };

    const totals = computeRubricTotals(team.rubricScores, RUBRIC_CRITERIA);
    expect(totals.ip).toEqual({ pts: 6, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(totals.rd).toEqual({ pts: 5, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(totals.dualCv).toEqual({ pts: 8, maxPts: 40, scoredCount: 2, totalCount: 10 });
    expect(totals.missingExceedsCount).toBe(1);

    const md = exportTeamAsMarkdown(team, RUBRIC_CRITERIA);
    expect(md).toContain('6 / 40 pts (2 / 10 scored)');
    expect(md).toContain('5 / 40 pts (2 / 10 scored)');
    expect(md).toContain('8 / 40 pts (2 / 10 scored)');
    expect(md).toContain('**4 (Exceeds)** [MISSING EXCEEDS COMMENT]');
    expect(md).toContain('Used decision matrix');

    const txt = exportTeamAsText(team, RUBRIC_CRITERIA);
    expect(txt).toContain('4 (Exceeds) [MISSING EXCEEDS COMMENT]');
    expect(txt).toContain('Used decision matrix');

    const json = JSON.parse(exportTeamAsJson(team));
    expect(json.team.teamName).toBe('Canopy <Bots> & Co');
    expect(json.team.rubricScores['rd-design-ideas'].exceedsComment).toBe('Used decision matrix');
  });

  it('guards deleting the last non-empty team, allows Cancel, and escapes XSS payloads safely in React DOM', () => {
    const { container } = render(createElement(App));

    const xssPayload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    fireEvent.change(screen.getByLabelText('Team #'), { target: { value: xssPayload } });
    fireEvent.change(screen.getByLabelText('Team Name'), { target: { value: xssPayload } });
    fireEvent.change(screen.getByLabelText('General Notes'), { target: { value: xssPayload } });
    fireEvent.change(screen.getByLabelText('Search Questions'), { target: { value: xssPayload } });

    // No script or img nodes should ever be injected into DOM
    expect(container.querySelectorAll('script')).toHaveLength(0);
    expect(container.querySelectorAll('img')).toHaveLength(0);

    // Deleting last non-empty team prompts inline confirmation; Cancel preserves data
    fireEvent.click(screen.getByRole('button', { name: 'Delete Team' }));
    expect(screen.getByRole('button', { name: 'Confirm Delete' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Team Name')).toHaveValue(xssPayload);

    // Confirm Delete resets last team cleanly to 1 fresh blank team
    fireEvent.click(screen.getByRole('button', { name: 'Delete Team' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    expect(screen.getByLabelText('Team #')).toHaveValue('');
    expect(screen.getByLabelText('Team Name')).toHaveValue('');
    expect(screen.getByLabelText('General Notes')).toHaveValue('');
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).teams).toHaveLength(1);
  });

  it('keeps in-memory notes working on QuotaExceededError and resets delete confirmation when switching teams', () => {
    render(createElement(App));

    // Create Team 1 with notes, then Team 2
    fireEvent.change(screen.getByLabelText('Team #'), { target: { value: '1111' } });
    fireEvent.click(screen.getByRole('button', { name: '+ New Team' }));
    fireEvent.change(screen.getByLabelText('Team #'), { target: { value: '2222' } });

    // Open Delete Team confirmation on Team 2, then switch to Team 1 -> confirmation closes
    fireEvent.click(screen.getByRole('button', { name: 'Delete Team' }));
    expect(screen.getByRole('button', { name: 'Confirm Delete' })).toBeInTheDocument();

    const switcher = screen.getByLabelText(/Active Team/i) as HTMLSelectElement;
    fireEvent.change(switcher, { target: { value: switcher.options[0].value } });
    expect(screen.queryByRole('button', { name: 'Confirm Delete' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Team #')).toHaveValue('1111');

    // Simulate QuotaExceededError on setItem -> non-blocking warning, in-memory edits continue
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });
    fireEvent.change(screen.getByLabelText('General Notes'), {
      target: { value: 'In-memory note during quota failure' },
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Local storage warning: (QuotaExceededError|Unable to save notes to local storage\.)/i
    );
    expect(screen.getByTestId('autosave-status')).toHaveTextContent('Unsaved to storage');
    expect(screen.getByLabelText('General Notes')).toHaveValue(
      'In-memory note during quota failure'
    );
    setItemSpy.mockRestore();
  });
});

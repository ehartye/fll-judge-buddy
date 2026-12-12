import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_PHASES,
  CORE_VALUES_PILLARS,
  OFFICIAL_SOURCES,
  OPTIONAL_AWARDS,
  RUBRIC_CRITERIA,
  SEASON_OVERVIEW,
  SEED_QUESTIONS,
  VERBAL_FEEDBACK_STEMS,
} from '../bioglowSeason';

describe('2026-2027 BIOGLOW season data', () => {
  it('defines the 7 official Challenge judging phases totaling 30+10 minutes (2400s)', () => {
    expect(CHALLENGE_PHASES).toHaveLength(7);
    expect(CHALLENGE_PHASES.map((p) => p.id)).toEqual([
      'welcome',
      'ip-presentation',
      'ip-qa',
      'rd-explanation',
      'rd-qa',
      'feedback',
      'deliberation',
    ]);

    const totalSeconds = CHALLENGE_PHASES.reduce((sum, p) => sum + p.durationSeconds, 0);
    const teamPresentSeconds = CHALLENGE_PHASES.filter((p) => p.teamPresent).reduce(
      (sum, p) => sum + p.durationSeconds,
      0
    );
    const deliberationSeconds = CHALLENGE_PHASES.filter((p) => !p.teamPresent).reduce(
      (sum, p) => sum + p.durationSeconds,
      0
    );

    expect(totalSeconds).toBe(2400);
    expect(teamPresentSeconds).toBe(1800);
    expect(deliberationSeconds).toBe(600);
  });

  it('defines 10 Innovation Project and 10 Robot Design rubric rows with exact 5+5 dual Core Values rows', () => {
    expect(RUBRIC_CRITERIA).toHaveLength(20);
    const uniqueIds = new Set(RUBRIC_CRITERIA.map((r) => r.id));
    expect(uniqueIds.size).toBe(20);

    const ipRows = RUBRIC_CRITERIA.filter((r) => r.area === 'innovation-project');
    const rdRows = RUBRIC_CRITERIA.filter((r) => r.area === 'robot-design');
    expect(ipRows).toHaveLength(10);
    expect(rdRows).toHaveLength(10);

    expect(ipRows.filter((r) => r.dualCoreValues)).toHaveLength(5);
    expect(rdRows.filter((r) => r.dualCoreValues)).toHaveLength(5);

    expect(ipRows.filter((r) => r.dualCoreValues).map((r) => r.id)).toEqual([
      'ip-identify-research',
      'ip-design-involvement',
      'ip-create-innovation',
      'ip-communicate-impact',
      'ip-communicate-pride',
    ]);
    expect(rdRows.filter((r) => r.dualCoreValues).map((r) => r.id)).toEqual([
      'rd-identify-resources',
      'rd-design-ideas',
      'rd-iterate-improvements',
      'rd-communicate-process',
      'rd-communicate-pride',
    ]);

    for (const row of RUBRIC_CRITERIA) {
      expect(row.descriptors[1].trim().length).toBeGreaterThan(0);
      expect(row.descriptors[2].trim().length).toBeGreaterThan(0);
      expect(row.descriptors[3].trim().length).toBeGreaterThan(0);
    }
  });

  it('includes all verified 2026-2027 seed questions and verbal feedback stems', () => {
    expect(SEED_QUESTIONS).toHaveLength(39);
    const uniqueIds = new Set(SEED_QUESTIONS.map((q) => q.id));
    expect(uniqueIds.size).toBe(39);

    expect(SEED_QUESTIONS.filter((q) => q.phase === 'welcome')).toHaveLength(2);
    expect(SEED_QUESTIONS.filter((q) => q.phase === 'ip-qa')).toHaveLength(17);
    expect(SEED_QUESTIONS.filter((q) => q.phase === 'rd-qa')).toHaveLength(16);
    expect(SEED_QUESTIONS.filter((q) => q.phase === 'feedback')).toHaveLength(4);

    expect(VERBAL_FEEDBACK_STEMS.some((s) => s.tone === 'positive')).toBe(true);
    expect(VERBAL_FEEDBACK_STEMS.some((s) => s.tone === 'constructive')).toBe(true);
  });

  it('defines Core Values pillars, optional awards, season overview, and official sources', () => {
    expect(CORE_VALUES_PILLARS).toHaveLength(6);
    expect(OPTIONAL_AWARDS.map((a) => a.id)).toEqual([
      'breakthrough',
      'rising-all-star',
      'motivate',
    ]);
    expect(SEASON_OVERVIEW.projectSparks).toHaveLength(4);
    expect(OFFICIAL_SOURCES.length).toBeGreaterThanOrEqual(13);
    expect(OFFICIAL_SOURCES.every((s) => s.url.startsWith('https://'))).toBe(true);
  });
});

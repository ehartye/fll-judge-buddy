import { VERBAL_FEEDBACK_STEMS } from '../data/bioglowSeason';
import type { RubricCriterionRow, TeamNotesRecord } from '../types/judging';

const LEVEL_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Beginning',
  2: 'Developing',
  3: 'Accomplished',
  4: 'Exceeds',
};

const AREA_LABELS: Record<RubricCriterionRow['area'], string> = {
  'innovation-project': 'Innovation Project',
  'robot-design': 'Robot Design',
};

export const GREAT_JOB_MARKER = 'GREAT JOB:';
export const THINK_ABOUT_MARKER = 'THINK ABOUT:';

/** True when the judge has written something the draft can be grounded in. */
export function hasDraftableEvidence(team: TeamNotesRecord): boolean {
  const { general, innovationProject, robotDesign, coreValues } = team.sections;
  const anyNotes = [general, innovationProject, robotDesign, coreValues].some(
    (s) => s.trim().length > 0
  );
  const anyScores = Object.values(team.rubricScores).some((e) => e.score !== null);
  return anyNotes || anyScores;
}

function section(label: string, text: string): string {
  return `### ${label}\n${text.trim() || '(none recorded)'}`;
}

function rubricLines(team: TeamNotesRecord, criteria: RubricCriterionRow[]): string {
  const lines = criteria.flatMap((row) => {
    const entry = team.rubricScores[row.id];
    if (!entry || entry.score === null) return [];
    const comment = entry.exceedsComment.trim();
    return [
      `- ${AREA_LABELS[row.area]} / ${row.strand}: ${LEVEL_LABELS[entry.score]}` +
        (comment ? ` (judge comment: ${comment})` : ''),
    ];
  });
  return lines.length ? lines.join('\n') : '(no rubric rows scored yet)';
}

/**
 * Build a self-contained prompt (the sample capability is memoryless) asking
 * Claude to draft the two written-feedback boxes from the judge's own notes.
 */
export function buildFeedbackPrompt(
  team: TeamNotesRecord,
  criteria: RubricCriterionRow[]
): string {
  const stems = VERBAL_FEEDBACK_STEMS.map((s) => `- (${s.tone}) ${s.stem}`).join('\n');

  return [
    'You help a volunteer judge at a FIRST LEGO League Challenge tournament (2026-2027 BIOGLOW season) write short written feedback for a team of students aged 9-16.',
    '',
    'Rules:',
    '- Use ONLY the judge notes and rubric levels below. Do not invent achievements, details, or scores.',
    '- Do not name individual students. Refer to "your team".',
    '- Warm, specific, encouraging, plain language a 10-year-old understands.',
    '- "Great job" = 2-3 sentences celebrating concrete strengths seen in the notes.',
    '- "Think about" = 1-2 sentences with one constructive, actionable next step.',
    '- If the notes are too thin for a point, keep it general rather than inventing detail.',
    '',
    'The official verbal feedback stems, for tone:',
    stems,
    '',
    'Reply in exactly this plain-text format and nothing else:',
    `${GREAT_JOB_MARKER} <text>`,
    `${THINK_ABOUT_MARKER} <text>`,
    '',
    '## Judge notes',
    section('General', team.sections.general),
    section('Innovation Project', team.sections.innovationProject),
    section('Robot Design', team.sections.robotDesign),
    section('Core Values', team.sections.coreValues),
    '',
    '## Rubric levels the judge selected',
    rubricLines(team, criteria),
  ].join('\n');
}

export interface FeedbackDraft {
  greatJob: string;
  thinkAbout: string;
}

/**
 * Split Claude's answer into the two boxes. Tolerates partial (streaming)
 * text: whatever follows a marker so far is returned.
 */
export function parseFeedbackDraft(text: string): FeedbackDraft {
  const upper = text.toUpperCase();
  const g = upper.indexOf(GREAT_JOB_MARKER);
  const t = upper.indexOf(THINK_ABOUT_MARKER);

  const slice = (start: number, end: number) =>
    start < 0 ? '' : text.slice(start, end < 0 || end < start ? undefined : end).trim();

  if (g < 0 && t < 0) return { greatJob: text.trim(), thinkAbout: '' };

  return {
    greatJob: slice(g < 0 ? -1 : g + GREAT_JOB_MARKER.length, t),
    thinkAbout: slice(t < 0 ? -1 : t + THINK_ABOUT_MARKER.length, g > t ? g : -1),
  };
}

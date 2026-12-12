import { OPTIONAL_AWARDS } from '../data/bioglowSeason';
import type { RubricCriterionRow, TeamNotesRecord } from '../types/judging';
import { computeRubricTotals } from './storage';

const AWARD_LABELS = new Map(OPTIONAL_AWARDS.map((a) => [a.id, a.name]));

const SCORE_LEVEL_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: '1 (Beginning)',
  2: '2 (Developing)',
  3: '3 (Accomplished)',
  4: '4 (Exceeds)',
};

export function sanitizeFilenameSegment(input: string): string {
  const normalized = input
    .trim()
    .replace(/[\s/\\]+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  return normalized || 'untitled-team';
}

export function buildExportFilename(
  team: Pick<TeamNotesRecord, 'teamNumber' | 'teamName'>,
  ext: 'md' | 'txt' | 'json'
): string {
  const combined = [team.teamNumber.trim(), team.teamName.trim()]
    .filter((part) => part.length > 0)
    .join('-');
  const segment = sanitizeFilenameSegment(combined);
  return `fll-bioglow-${segment}-notes.${ext}`;
}

function formatScore(score: 1 | 2 | 3 | 4 | null): string {
  return score === null ? 'Unscored' : SCORE_LEVEL_LABELS[score];
}

function formatTeamDisplay(team: TeamNotesRecord): string {
  const num = team.teamNumber.trim() || 'Unassigned #';
  const name = team.teamName.trim() || 'Unnamed Team';
  return `${num} — ${name}`;
}

function formatAwards(team: TeamNotesRecord): string {
  if (team.awardNominations.length === 0) {
    return 'None selected';
  }
  return team.awardNominations
    .map((id) => AWARD_LABELS.get(id) ?? id)
    .join(', ');
}

function sectionText(text: string): string {
  return text.trim() || '(No notes recorded)';
}

export function exportTeamAsMarkdown(
  team: TeamNotesRecord,
  criteria: RubricCriterionRow[]
): string {
  const totals = computeRubricTotals(team.rubricScores, criteria);
  const ipRows = criteria.filter((r) => r.area === 'innovation-project');
  const rdRows = criteria.filter((r) => r.area === 'robot-design');

  const lines: string[] = [
    `# FLL Judge Buddy Notes — ${formatTeamDisplay(team)}`,
    '',
    '- **Season**: 2026-2027 FLL Challenge BIOGLOW',
    `- **Team #**: ${team.teamNumber.trim() || 'N/A'}`,
    `- **Team Name**: ${team.teamName.trim() || 'N/A'}`,
    `- **Judging Room**: ${team.judgingRoom.trim() || 'N/A'}`,
    `- **Last Updated**: ${team.updatedAt}`,
    `- **Seed Questions Asked**: ${team.askedQuestionIds.length}`,
    `- **Optional Award Candidates**: ${formatAwards(team)}`,
    '',
    '## Rubric Summary',
    '',
    `- **Innovation Project**: ${totals.ip.pts} / ${totals.ip.maxPts} pts (${totals.ip.scoredCount} / ${totals.ip.totalCount} scored)`,
    `- **Robot Design**: ${totals.rd.pts} / ${totals.rd.maxPts} pts (${totals.rd.scoredCount} / ${totals.rd.totalCount} scored)`,
    `- **Dual-Weight Core Values (Rubric Portion)**: ${totals.dualCv.pts} / ${totals.dualCv.maxPts} pts (${totals.dualCv.scoredCount} / ${totals.dualCv.totalCount} scored) + 3 Robot Game Gracious Professionalism matches (max 12 pts)`,
    `- **Missing Required Exceeds Comments**: ${totals.missingExceedsCount}`,
    '',
    '## Judging Notes & Written Feedback',
    '',
    '### General / Icebreaker Notes',
    sectionText(team.sections.general),
    '',
    '### Innovation Project Notes',
    sectionText(team.sections.innovationProject),
    '',
    '### Robot Design Notes',
    sectionText(team.sections.robotDesign),
    '',
    '### Core Values Observations',
    sectionText(team.sections.coreValues),
    '',
    '### Feedback — Great job...',
    sectionText(team.sections.feedbackGreatJob),
    '',
    '### Feedback — Think about...',
    sectionText(team.sections.feedbackThinkAbout),
    '',
    '## Innovation Project Rubric (10 Rows)',
    '',
  ];

  for (const row of ipRows) {
    const entry = team.rubricScores[row.id];
    const score = entry?.score ?? null;
    const comment = entry?.exceedsComment?.trim() ?? '';
    const cvTag = row.dualCoreValues ? ' [CV ×2]' : '';
    const missingFlag = score === 4 && comment === '' ? ' [MISSING EXCEEDS COMMENT]' : '';
    const descriptor = score !== null && score !== 4 ? row.descriptors[score] : 'Exceeds (see comment)';
    lines.push(
      `- **${row.strand}**${cvTag} (${row.id}): **${formatScore(score)}**${missingFlag} — ${
        score === null ? row.descriptors[3] : descriptor
      }`
    );
    if (comment !== '') {
      lines.push(`  - *Exceeds comment*: ${comment}`);
    }
  }

  lines.push('', '## Robot Design Rubric (10 Rows)', '');

  for (const row of rdRows) {
    const entry = team.rubricScores[row.id];
    const score = entry?.score ?? null;
    const comment = entry?.exceedsComment?.trim() ?? '';
    const cvTag = row.dualCoreValues ? ' [CV ×2]' : '';
    const missingFlag = score === 4 && comment === '' ? ' [MISSING EXCEEDS COMMENT]' : '';
    const descriptor = score !== null && score !== 4 ? row.descriptors[score] : 'Exceeds (see comment)';
    lines.push(
      `- **${row.strand}**${cvTag} (${row.id}): **${formatScore(score)}**${missingFlag} — ${
        score === null ? row.descriptors[3] : descriptor
      }`
    );
    if (comment !== '') {
      lines.push(`  - *Exceeds comment*: ${comment}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function exportTeamAsText(
  team: TeamNotesRecord,
  criteria: RubricCriterionRow[]
): string {
  const totals = computeRubricTotals(team.rubricScores, criteria);
  const ipRows = criteria.filter((r) => r.area === 'innovation-project');
  const rdRows = criteria.filter((r) => r.area === 'robot-design');

  const lines: string[] = [
    `FLL JUDGE BUDDY NOTES — ${formatTeamDisplay(team)}`,
    '='.repeat(60),
    'Season: 2026-2027 FLL Challenge BIOGLOW',
    `Team #: ${team.teamNumber.trim() || 'N/A'}`,
    `Team Name: ${team.teamName.trim() || 'N/A'}`,
    `Judging Room: ${team.judgingRoom.trim() || 'N/A'}`,
    `Last Updated: ${team.updatedAt}`,
    `Seed Questions Asked: ${team.askedQuestionIds.length}`,
    `Optional Award Candidates: ${formatAwards(team)}`,
    '',
    'RUBRIC SUMMARY',
    '-'.repeat(40),
    `Innovation Project: ${totals.ip.pts} / ${totals.ip.maxPts} pts (${totals.ip.scoredCount} / ${totals.ip.totalCount} scored)`,
    `Robot Design: ${totals.rd.pts} / ${totals.rd.maxPts} pts (${totals.rd.scoredCount} / ${totals.rd.totalCount} scored)`,
    `Dual-Weight Core Values (Rubric Portion): ${totals.dualCv.pts} / ${totals.dualCv.maxPts} pts (${totals.dualCv.scoredCount} / ${totals.dualCv.totalCount} scored) + 3 Robot Game Gracious Professionalism matches (max 12 pts)`,
    `Missing Required Exceeds Comments: ${totals.missingExceedsCount}`,
    '',
    'JUDGING NOTES & WRITTEN FEEDBACK',
    '-'.repeat(40),
    '[General / Icebreaker Notes]',
    sectionText(team.sections.general),
    '',
    '[Innovation Project Notes]',
    sectionText(team.sections.innovationProject),
    '',
    '[Robot Design Notes]',
    sectionText(team.sections.robotDesign),
    '',
    '[Core Values Observations]',
    sectionText(team.sections.coreValues),
    '',
    '[Feedback — Great job...]',
    sectionText(team.sections.feedbackGreatJob),
    '',
    '[Feedback — Think about...]',
    sectionText(team.sections.feedbackThinkAbout),
    '',
    'INNOVATION PROJECT RUBRIC (10 ROWS)',
    '-'.repeat(40),
  ];

  for (const row of ipRows) {
    const entry = team.rubricScores[row.id];
    const score = entry?.score ?? null;
    const comment = entry?.exceedsComment?.trim() ?? '';
    const cvTag = row.dualCoreValues ? ' [CV x2]' : '';
    const missingFlag = score === 4 && comment === '' ? ' [MISSING EXCEEDS COMMENT]' : '';
    const descriptor = score !== null && score !== 4 ? row.descriptors[score] : 'Exceeds (see comment)';
    lines.push(
      `* ${row.strand}${cvTag} (${row.id}): ${formatScore(score)}${missingFlag} — ${
        score === null ? row.descriptors[3] : descriptor
      }`
    );
    if (comment !== '') {
      lines.push(`  Exceeds comment: ${comment}`);
    }
  }

  lines.push('', 'ROBOT DESIGN RUBRIC (10 ROWS)', '-'.repeat(40));

  for (const row of rdRows) {
    const entry = team.rubricScores[row.id];
    const score = entry?.score ?? null;
    const comment = entry?.exceedsComment?.trim() ?? '';
    const cvTag = row.dualCoreValues ? ' [CV x2]' : '';
    const missingFlag = score === 4 && comment === '' ? ' [MISSING EXCEEDS COMMENT]' : '';
    const descriptor = score !== null && score !== 4 ? row.descriptors[score] : 'Exceeds (see comment)';
    lines.push(
      `* ${row.strand}${cvTag} (${row.id}): ${formatScore(score)}${missingFlag} — ${
        score === null ? row.descriptors[3] : descriptor
      }`
    );
    if (comment !== '') {
      lines.push(`  Exceeds comment: ${comment}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function exportTeamAsJson(team: TeamNotesRecord): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      season: '2026-2027 BIOGLOW',
      team,
    },
    null,
    2
  );
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }
}

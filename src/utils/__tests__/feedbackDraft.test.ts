import { describe, expect, it } from 'vitest';
import { RUBRIC_CRITERIA } from '../../data/bioglowSeason';
import { createEmptyTeamRecord } from '../storage';
import { buildFeedbackPrompt, hasDraftableEvidence, parseFeedbackDraft } from '../feedbackDraft';

describe('feedbackDraft', () => {
  it('needs notes or scores before drafting', () => {
    const team = createEmptyTeamRecord();
    expect(hasDraftableEvidence(team)).toBe(false);
    team.sections.robotDesign = 'Gyro turns were very consistent';
    expect(hasDraftableEvidence(team)).toBe(true);
  });

  it('grounds the prompt in the judge notes and selected rubric levels only', () => {
    const team = createEmptyTeamRecord();
    team.sections.innovationProject = 'Glowing algae sensor prototype';
    const row = RUBRIC_CRITERIA[0];
    team.rubricScores[row.id] = { score: 4, exceedsComment: 'Interviewed three experts' };

    const prompt = buildFeedbackPrompt(team, RUBRIC_CRITERIA);
    expect(prompt).toContain('Glowing algae sensor prototype');
    expect(prompt).toContain(`${row.strand}: Exceeds (judge comment: Interviewed three experts)`);
    expect(prompt).toContain('Do not name individual students');
    expect(prompt).toContain('GREAT JOB:');
  });

  it('parses complete and streaming answers', () => {
    expect(parseFeedbackDraft('GREAT JOB: Lovely teamwork.\nTHINK ABOUT: Test more.')).toEqual({
      greatJob: 'Lovely teamwork.',
      thinkAbout: 'Test more.',
    });
    expect(parseFeedbackDraft('GREAT JOB: Lovely tea')).toEqual({
      greatJob: 'Lovely tea',
      thinkAbout: '',
    });
    expect(parseFeedbackDraft('No markers at all')).toEqual({
      greatJob: 'No markers at all',
      thinkAbout: '',
    });
  });
});

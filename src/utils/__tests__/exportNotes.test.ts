import { describe, expect, it, vi } from 'vitest';
import { RUBRIC_CRITERIA } from '../../data/bioglowSeason';
import {
  buildExportFilename,
  exportTeamAsJson,
  exportTeamAsMarkdown,
  exportTeamAsText,
  sanitizeFilenameSegment,
  triggerFileDownload,
} from '../exportNotes';
import { createEmptyTeamRecord } from '../storage';

describe('exportNotes utilities', () => {
  it('sanitizes filenames safely and falls back to untitled-team when blank', () => {
    expect(sanitizeFilenameSegment('  4242 / Canopy Crew!  ')).toBe('4242-Canopy-Crew');
    expect(sanitizeFilenameSegment('***')).toBe('untitled-team');
    expect(
      buildExportFilename({ teamNumber: '4242', teamName: 'Rainforest Explorers' }, 'md')
    ).toBe('fll-bioglow-4242-Rainforest-Explorers-notes.md');
    expect(buildExportFilename({ teamNumber: '', teamName: '' }, 'json')).toBe(
      'fll-bioglow-untitled-team-notes.json'
    );
  });

  it('exports Markdown and Plain Text with metadata, 6 sections, 20 rubric rows, and missing Exceeds flags', () => {
    const team = createEmptyTeamRecord({
      id: 'team-1',
      teamNumber: '7777',
      teamName: 'Glow Bots',
      judgingRoom: 'Room B',
    });
    team.sections = {
      general: '3rd year team, great energy.',
      innovationProject: 'Acoustic frog monitor for understory canopy.',
      robotDesign: 'Compact SPIKE Prime chassis with passive hook.',
      coreValues: 'All 6 members presented.',
      feedbackGreatJob: 'Strong iterative testing logs.',
      feedbackThinkAbout: 'Include sample size on field trials.',
    };
    team.rubricScores = {
      'ip-identify-research': { score: 4, exceedsComment: '' }, // missing comment!
      'rd-communicate-process': { score: 4, exceedsComment: 'Shared full iteration table' },
      'ip-identify-problem': { score: 3, exceedsComment: '' },
    };
    team.awardNominations = ['rising-all-star'];
    team.askedQuestionIds = ['q-welcome-years', 'q-ip-identify-problem'];

    const md = exportTeamAsMarkdown(team, RUBRIC_CRITERIA);
    expect(md).toContain('2026-2027 FLL Challenge BIOGLOW');
    expect(md).toContain('7777');
    expect(md).toContain('Glow Bots');
    expect(md).toContain('Room B');
    expect(md).toContain('7 / 40 pts (2 / 10 scored)');
    expect(md).toContain('4 / 40 pts (1 / 10 scored)');
    expect(md).toContain('8 / 40 pts (2 / 10 scored)');
    expect(md).toContain('Missing Required Exceeds Comments**: 1');
    expect(md).toContain('Acoustic frog monitor for understory canopy.');
    expect(md).toContain('Include sample size on field trials.');
    expect(md).toContain('[CV ×2]');
    expect(md).toContain('[MISSING EXCEEDS COMMENT]');
    expect(md).toContain('Shared full iteration table');
    expect(md).toContain('Rising All-Star');
    expect(md).toContain('Seed Questions Asked**: 2');

    const txt = exportTeamAsText(team, RUBRIC_CRITERIA);
    expect(txt).toContain('FLL JUDGE BUDDY NOTES');
    expect(txt).toContain('7 / 40 pts (2 / 10 scored)');
    expect(txt).toContain('[MISSING EXCEEDS COMMENT]');
    expect(txt).toContain('Shared full iteration table');
  });

  it('exports structured JSON with season and team payload', () => {
    const team = createEmptyTeamRecord({ teamNumber: '123', teamName: 'Canopy' });
    const parsed = JSON.parse(exportTeamAsJson(team));
    expect(parsed.season).toBe('2026-2027 BIOGLOW');
    expect(typeof parsed.exportedAt).toBe('string');
    expect(parsed.team.teamNumber).toBe('123');
    expect(parsed.team.teamName).toBe('Canopy');
  });

  it('triggers file download and revokes object URL cleanly', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

    const clickSpy = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'a') {
        el.click = clickSpy;
      }
      return el;
    });

    triggerFileDownload('test-notes.md', '# Hello', 'text/markdown');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});

import { useMemo } from 'react';
import {
  CHALLENGE_PHASES,
  OPTIONAL_AWARDS,
  RUBRIC_CRITERIA,
  SEASON_OVERVIEW,
} from '../data/bioglowSeason';
import type {
  OptionalAwardId,
  RubricArea,
  RubricCriterionRow,
  RubricScoreLevel,
  RubricStrand,
  TeamNotesRecord,
} from '../types/judging';
import { computeRubricTotals } from '../utils/storage';
import type { TeamNoteSectionKey } from '../hooks/useTeamSessions';

interface RubricPanelProps {
  team: TeamNotesRecord;
  onSetScore: (rowId: string, score: RubricScoreLevel | null) => void;
  onSetExceedsComment: (rowId: string, comment: string) => void;
  onToggleAward: (awardId: OptionalAwardId) => void;
  onUpdateSection: (section: TeamNoteSectionKey, value: string) => void;
}

const STRAND_ORDER: RubricStrand[] = ['IDENTIFY', 'DESIGN', 'CREATE', 'ITERATE', 'COMMUNICATE'];

const LEVEL_NAMES: Record<RubricScoreLevel, string> = {
  1: 'Beginning',
  2: 'Developing',
  3: 'Accomplished',
  4: 'Exceeds',
};

function BrickMeter({ filled, total }: { filled: number; total: number }) {
  return (
    <div className="brick-meter" aria-hidden="true">
      {Array.from({ length: total }, (_, idx) => (
        <span
          key={idx}
          className={`brick-meter__cell ${idx < filled ? 'brick-meter__cell--filled' : ''}`}
        />
      ))}
    </div>
  );
}

function groupRowsByStrand(area: RubricArea) {
  const areaRows = RUBRIC_CRITERIA.filter((row) => row.area === area);
  return STRAND_ORDER.map((strand) => {
    const rows = areaRows.filter((r) => r.strand === strand);
    return {
      strand,
      description: rows[0]?.strandDescription ?? '',
      rows,
    };
  });
}

export function RubricPanel({
  team,
  onSetScore,
  onSetExceedsComment,
  onToggleAward,
  onUpdateSection,
}: RubricPanelProps) {
  const totals = useMemo(
    () => computeRubricTotals(team.rubricScores, RUBRIC_CRITERIA),
    [team.rubricScores]
  );

  const ipGroups = useMemo(() => groupRowsByStrand('innovation-project'), []);
  const rdGroups = useMemo(() => groupRowsByStrand('robot-design'), []);

  const totalScored = totals.ip.scoredCount + totals.rd.scoredCount;
  const totalRows = totals.ip.totalCount + totals.rd.totalCount;
  const allRowsScored = totalRows > 0 && totalScored === totalRows;

  const renderCriterionRow = (row: RubricCriterionRow) => {
    const entry = team.rubricScores[row.id] ?? { score: null, exceedsComment: '' };
    const isExceeds = entry.score === 4;
    const isMissingComment = isExceeds && entry.exceedsComment.trim() === '';

    return (
      <div key={row.id} className="rubric-row" data-testid={`rubric-row-${row.id}`}>
        <div className="rubric-row__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.94rem' }}>{row.descriptors[3]}</strong>
            {row.dualCoreValues && (
              <span className="cv-dual-badge" title="Counts toward both this rubric and Core Values">
                CV ×2
              </span>
            )}
          </div>
          <span className="pill-tag">
            {entry.score === null ? 'Unscored' : `${entry.score} · ${LEVEL_NAMES[entry.score]}`}
          </span>
        </div>

        <div className="score-chips" role="group" aria-label={`Score for ${row.descriptors[3]}`}>
          {([1, 2, 3, 4] as RubricScoreLevel[]).map((level) => {
            const selected = entry.score === level;
            const desc = level === 4 ? 'Exceeds (comment required)' : row.descriptors[level];
            const selectedVariant = selected
              ? level === 4
                ? 'score-chip--selected score-chip--selected-exceeds'
                : row.area === 'innovation-project'
                  ? 'score-chip--selected score-chip--selected-ip'
                  : 'score-chip--selected score-chip--selected-rd'
              : '';
            return (
              <button
                key={level}
                type="button"
                className={`score-chip ${selectedVariant}`}
                aria-pressed={selected}
                onClick={() => onSetScore(row.id, selected ? null : level)}
              >
                <span className="brick-studs" aria-hidden="true">
                  {Array.from({ length: level }, (_, pipIdx) => (
                    <span key={pipIdx} className="brick-stud" />
                  ))}
                </span>
                <span className="score-chip__num">
                  {level} · {LEVEL_NAMES[level]}
                </span>
                <span className="score-chip__desc">{desc}</span>
              </button>
            );
          })}
        </div>

        {isExceeds && (
          <div className={`exceeds-box ${isMissingComment ? 'exceeds-box--missing' : ''}`}>
            <label className="field-label" htmlFor={`exceeds-${row.id}`}>
              How has the team exceeded? {isMissingComment ? '(Required)' : '✓'}
            </label>
            <input
              id={`exceeds-${row.id}`}
              type="text"
              className="input-field"
              placeholder="Explain specific evidence for Exceeds (4)..."
              value={entry.exceedsComment}
              onChange={(e) => onSetExceedsComment(row.id, e.target.value)}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="panel-card" aria-label="Rubrics and Scoring">
      <div className="panel-stud-rail panel-stud-rail--rubrics" aria-hidden="true">
        <span className="stud-dots">
          <span className="stud-dot stud-dot--blue" />
          <span className="stud-dot stud-dot--green" />
          <span className="stud-dot stud-dot--red" />
          <span className="stud-dot stud-dot--gold" />
        </span>
        <span className="panel-rail-tag">
          Rubric Brick Tower · {totalScored}/{totalRows} Snapped
        </span>
      </div>

      <header className="panel-header">
        <div>
          <h2 className="panel-title">2026–2027 BIOGLOW™ Judging Rubrics</h2>
          <p className="panel-subtitle">
            Snap 1–4 score bricks across all 20 criteria. Criteria marked <strong>CV ×2</strong>{' '}
            combine with 3 Robot Game Gracious Professionalism® scores to form the Core Values
            score.
          </p>
        </div>
        {totals.missingExceedsCount > 0 && (
          <span className="area-tag area-tag--cv" role="status">
            {totals.missingExceedsCount} Exceeds comment{totals.missingExceedsCount === 1 ? '' : 's'}{' '}
            required
          </span>
        )}
      </header>

      {allRowsScored && (
        <div className="rubric-complete-banner">
          <span aria-hidden="true">★</span>
          <span>All 20 rubric bricks snapped in — ready for deliberation!</span>
        </div>
      )}

      <div className="rubric-summary-grid" aria-label="Live rubric score totals">
        <div className="rubric-stat rubric-stat--ip">
          <div className="rubric-stat__label">Innovation Project</div>
          <div className="rubric-stat__value" data-testid="subtotal-ip">
            {totals.ip.pts} / {totals.ip.maxPts} pts · {totals.ip.scoredCount} /{' '}
            {totals.ip.totalCount} scored
          </div>
          <BrickMeter filled={totals.ip.scoredCount} total={totals.ip.totalCount} />
          <div className="rubric-stat__note">25% Champion&apos;s Rank weight</div>
        </div>

        <div className="rubric-stat rubric-stat--rd">
          <div className="rubric-stat__label">Robot Design</div>
          <div className="rubric-stat__value" data-testid="subtotal-rd">
            {totals.rd.pts} / {totals.rd.maxPts} pts · {totals.rd.scoredCount} /{' '}
            {totals.rd.totalCount} scored
          </div>
          <BrickMeter filled={totals.rd.scoredCount} total={totals.rd.totalCount} />
          <div className="rubric-stat__note">25% Champion&apos;s Rank weight</div>
        </div>

        <div className="rubric-stat rubric-stat--cv">
          <div className="rubric-stat__label">Dual-Weight Core Values</div>
          <div className="rubric-stat__value" data-testid="subtotal-cv">
            {totals.dualCv.pts} / {totals.dualCv.maxPts} pts · {totals.dualCv.scoredCount} /{' '}
            {totals.dualCv.totalCount} scored
          </div>
          <BrickMeter filled={totals.dualCv.scoredCount} total={totals.dualCv.totalCount} />
          <div className="rubric-stat__note">
            + 3 Robot Game GP matches (starts at 3 Accomplished, max 12 pts)
          </div>
        </div>
      </div>

      {/* Innovation Project Rubric */}
      <div className="rubric-area-section">
        <h3 className="rubric-area-heading rubric-area-heading--ip">
          <span>Innovation Project Rubric (10 Rows)</span>
          <span>
            {totals.ip.pts} / {totals.ip.maxPts} pts
          </span>
        </h3>
        {ipGroups.map((group) => (
          <div key={`ip-${group.strand}`} className="strand-group">
            <div className="strand-group__header">
              <h4 className="strand-group__title">{group.strand}</h4>
              <p className="strand-group__desc">{group.description}</p>
            </div>
            {group.rows.map(renderCriterionRow)}
          </div>
        ))}
      </div>

      {/* Robot Design Rubric */}
      <div className="rubric-area-section">
        <h3 className="rubric-area-heading rubric-area-heading--rd">
          <span>Robot Design Rubric (10 Rows)</span>
          <span>
            {totals.rd.pts} / {totals.rd.maxPts} pts
          </span>
        </h3>
        {rdGroups.map((group) => (
          <div key={`rd-${group.strand}`} className="strand-group">
            <div className="strand-group__header">
              <h4 className="strand-group__title">{group.strand}</h4>
              <p className="strand-group__desc">{group.description}</p>
            </div>
            {group.rows.map(renderCriterionRow)}
          </div>
        ))}
      </div>

      {/* Written Feedback Sheet */}
      <div className="rubric-area-section">
        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Written Feedback Summary (Synced with Note Taker)
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '10px',
          }}
        >
          <div>
            <label className="field-label" htmlFor="rubric-feedback-great">
              Great job... (Core Values, Innovation Project, Robot Design)
            </label>
            <textarea
              id="rubric-feedback-great"
              className="textarea-field"
              placeholder="Specific team strengths to celebrate..."
              value={team.sections.feedbackGreatJob}
              onChange={(e) => onUpdateSection('feedbackGreatJob', e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="rubric-feedback-think">
              Think about... (Next-step constructive feedback)
            </label>
            <textarea
              id="rubric-feedback-think"
              className="textarea-field"
              placeholder="Actionable ideas for next iteration..."
              value={team.sections.feedbackThinkAbout}
              onChange={(e) => onUpdateSection('feedbackThinkAbout', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Optional Award Nominations */}
      <div className="rubric-area-section">
        <h3 className="panel-title" style={{ fontSize: '1.05rem' }}>
          Optional Award Candidates (Judging Feedback Sheet)
        </h3>
        <div className="awards-grid">
          {OPTIONAL_AWARDS.map((award) => {
            const checked = team.awardNominations.includes(award.id);
            return (
              <label key={award.id} className="award-check-card">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleAward(award.id)}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{award.name}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                    {award.description}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Official 30+10m Judging Flowchart Overview */}
      <div className="callout-box callout-box--muted">
        <h3 className="panel-title" style={{ fontSize: '1rem', marginBottom: '6px' }}>
          Official Judging Session Flowchart ({SEASON_OVERVIEW.judgingFlowSummary.teamSessionMinutes}{' '}
          min + {SEASON_OVERVIEW.judgingFlowSummary.deliberationMinutes} min Deliberation)
        </h3>
        <ol className="flowchart-list">
          {CHALLENGE_PHASES.map((phase) => (
            <li key={phase.id}>
              <strong>{phase.label}</strong> ({Math.round(phase.durationSeconds / 60)} min ·{' '}
              {phase.teamPresent ? 'Team Present' : 'Team Leaves'}): {phase.cue}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

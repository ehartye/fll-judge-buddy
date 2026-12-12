import { useMemo, useRef, useState } from 'react';
import { SEED_QUESTIONS, VERBAL_FEEDBACK_STEMS } from '../data/bioglowSeason';
import type { JudgingArea, PhaseId, SeedQuestion } from '../types/judging';

interface SeedQuestionsPanelProps {
  currentTimerPhaseId: PhaseId;
  currentTimerPhaseLabel: string;
  askedQuestionIds: string[];
  onToggleAsked: (questionId: string) => void;
  onClearAsked: () => void;
}

type AreaFilter = 'all' | JudgingArea;
type QuestionPhaseFilter = 'all' | SeedQuestion['phase'];

const AREA_LABEL: Record<JudgingArea, string> = {
  'core-values': 'Core Values',
  'innovation-project': 'Innovation Project',
  'robot-design': 'Robot Design',
};

const AREA_TAG_CLASS: Record<JudgingArea, string> = {
  'core-values': 'area-tag--cv',
  'innovation-project': 'area-tag--ip',
  'robot-design': 'area-tag--rd',
};

const CARD_AREA_CLASS: Record<JudgingArea, string> = {
  'core-values': 'question-card--cv',
  'innovation-project': 'question-card--ip',
  'robot-design': 'question-card--rd',
};

const FILTER_CHIP_AREA_CLASS: Record<AreaFilter, string> = {
  all: '',
  'core-values': 'filter-chip--cv',
  'innovation-project': 'filter-chip--ip',
  'robot-design': 'filter-chip--rd',
};

const PHASE_LABEL: Record<SeedQuestion['phase'], string> = {
  welcome: 'Team Welcome',
  'ip-qa': 'Innovation Project Q&A',
  'rd-qa': 'Robot Design Q&A',
  feedback: 'Final Share & Feedback',
};

function mapTimerPhaseToQuestionPhase(phaseId: PhaseId): QuestionPhaseFilter {
  switch (phaseId) {
    case 'welcome':
      return 'welcome';
    case 'ip-presentation':
    case 'ip-qa':
      return 'ip-qa';
    case 'rd-explanation':
    case 'rd-qa':
      return 'rd-qa';
    case 'feedback':
      return 'feedback';
    case 'deliberation':
      return 'all';
  }
}

export function SeedQuestionsPanel({
  currentTimerPhaseId,
  currentTimerPhaseLabel,
  askedQuestionIds,
  onToggleAsked,
  onClearAsked,
}: SeedQuestionsPanelProps) {
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const [manualPhaseFilter, setManualPhaseFilter] = useState<QuestionPhaseFilter>('all');
  const [syncToTimer, setSyncToTimer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [spotlightQuestionId, setSpotlightQuestionId] = useState<string | null>(null);

  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const effectivePhaseFilter: QuestionPhaseFilter = syncToTimer
    ? mapTimerPhaseToQuestionPhase(currentTimerPhaseId)
    : manualPhaseFilter;

  const askedSet = useMemo(() => new Set(askedQuestionIds), [askedQuestionIds]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SEED_QUESTIONS.filter((item) => {
      if (areaFilter !== 'all' && item.area !== areaFilter) {
        return false;
      }
      if (effectivePhaseFilter !== 'all' && item.phase !== effectivePhaseFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.text,
          item.strand,
          item.coreValueTag ?? '',
          AREA_LABEL[item.area],
          PHASE_LABEL[item.phase],
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [areaFilter, effectivePhaseFilter, searchQuery]);

  const handlePickSurprise = () => {
    if (filteredQuestions.length === 0) {
      return;
    }
    const unasked = filteredQuestions.filter((q) => !askedSet.has(q.id));
    const basePool = unasked.length > 0 ? unasked : filteredQuestions;
    const distinctPool =
      basePool.length > 1
        ? basePool.filter((q) => q.id !== spotlightQuestionId)
        : basePool;
    const picked = distinctPool[Math.floor(Math.random() * distinctPool.length)];
    if (!picked) {
      return;
    }
    setSpotlightQuestionId(picked.id);
    const el = cardRefs.current[picked.id];
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };

  const showFeedbackStems =
    effectivePhaseFilter === 'feedback' || effectivePhaseFilter === 'all';

  return (
    <section className="panel-card" aria-label="Sample Seed Questions">
      <div className="panel-stud-rail panel-stud-rail--questions" aria-hidden="true">
        <span className="stud-dots">
          <span className="stud-dot stud-dot--red" />
          <span className="stud-dot stud-dot--blue" />
          <span className="stud-dot stud-dot--green" />
          <span className="stud-dot stud-dot--gold" />
        </span>
        <span className="panel-rail-tag">Conversation Deck · 39 Official Sparks</span>
      </div>

      <header className="panel-header">
        <div>
          <h2 className="panel-title">Official Sample Seed Questions</h2>
          <p className="panel-subtitle">
            2026–2027 BIOGLOW™ Judging Session Script &amp; Questions ·{' '}
            <strong>{askedQuestionIds.length}</strong> marked asked for this team
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--sm btn--firefly"
            onClick={handlePickSurprise}
            disabled={filteredQuestions.length === 0}
          >
            <span aria-hidden="true">✦</span>
            <span>{spotlightQuestionId ? 'Spin Another Question' : 'Surprise Question'}</span>
          </button>
          <button
            type="button"
            className={`btn btn--sm ${syncToTimer ? 'btn--active-sync' : ''}`}
            aria-pressed={syncToTimer}
            onClick={() => setSyncToTimer((prev) => !prev)}
          >
            {syncToTimer ? `Synced: ${currentTimerPhaseLabel}` : 'Sync to Timer Phase'}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={onClearAsked}
            disabled={askedQuestionIds.length === 0}
          >
            Clear asked
          </button>
        </div>
      </header>

      <div className="filter-toolbar">
        <div className="filter-chips" role="group" aria-label="Filter questions by judging area">
          {(
            [
              ['all', 'All Areas'],
              ['core-values', 'Core Values (Red)'],
              ['innovation-project', 'Innovation Project (Blue)'],
              ['robot-design', 'Robot Design (Green)'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`filter-chip ${FILTER_CHIP_AREA_CLASS[value]} ${
                areaFilter === value ? 'filter-chip--active' : ''
              }`}
              aria-pressed={areaFilter === value}
              onClick={() => setAreaFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="filter-controls-row">
          <div>
            <label className="field-label" htmlFor="question-phase-select">
              Session Phase
            </label>
            <select
              id="question-phase-select"
              className="select-field"
              value={effectivePhaseFilter}
              onChange={(e) => {
                setSyncToTimer(false);
                setManualPhaseFilter(e.target.value as QuestionPhaseFilter);
              }}
            >
              <option value="all">All Phases</option>
              <option value="welcome">Team Welcome (Icebreakers)</option>
              <option value="ip-qa">Innovation Project Q&amp;A</option>
              <option value="rd-qa">Robot Design Q&amp;A</option>
              <option value="feedback">Final Share &amp; Feedback</option>
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="question-search-input">
              Search Questions
            </label>
            <input
              id="question-search-input"
              type="search"
              className="input-field"
              placeholder="Filter by keyword, strand, or Core Value..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn--sm"
            onClick={() => {
              setAreaFilter('all');
              setSyncToTimer(false);
              setManualPhaseFilter('all');
              setSearchQuery('');
              setSpotlightQuestionId(null);
            }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      {showFeedbackStems && (
        <section className="feedback-stems-box" aria-label="Official Verbal Feedback Stems">
          <div>
            <h3 className="panel-title" style={{ fontSize: '1rem' }}>
              Verbal Feedback Stems (Final Share &amp; Feedback Phase)
            </h3>
            <p className="panel-subtitle">
              Ask if the team would like specific feedback, then balance positive and constructive
              observations across IP, RD, and Core Values.
            </p>
          </div>
          <div className="feedback-stems-grid">
            {VERBAL_FEEDBACK_STEMS.map((stem) => (
              <div key={stem.id} className="stem-card">
                <div className="stem-card__label">
                  {stem.tone === 'positive' ? 'Positive' : 'Constructive'} · {stem.label}
                </div>
                <p className="stem-card__text">{stem.stem}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="questions-list" aria-label="Seed question list">
        {filteredQuestions.length === 0 ? (
          <div className="callout-box callout-box--muted">
            No seed questions match the current area, phase, and search filters. Clear or adjust
            filters to view all {SEED_QUESTIONS.length} official questions.
          </div>
        ) : (
          filteredQuestions.map((question) => {
            const isAsked = askedSet.has(question.id);
            const isSpotlight = spotlightQuestionId === question.id;
            return (
              <article
                key={question.id}
                ref={(node) => {
                  cardRefs.current[question.id] = node;
                }}
                className={`question-card ${CARD_AREA_CLASS[question.area]} ${
                  isAsked ? 'question-card--asked' : ''
                } ${isSpotlight ? 'question-card--spotlight' : ''}`}
                data-spotlight={isSpotlight ? 'true' : undefined}
              >
                <div className="question-card__body">
                  <div className="question-card__tags">
                    {isSpotlight && (
                      <span className="area-tag area-tag--firefly">
                        <span aria-hidden="true">✦</span> Firefly Pick
                      </span>
                    )}
                    <span className={`area-tag ${AREA_TAG_CLASS[question.area]}`}>
                      {AREA_LABEL[question.area]}
                    </span>
                    <span className="pill-tag">{PHASE_LABEL[question.phase]}</span>
                    <span className="pill-tag">{question.strand.replace(/_/g, ' ')}</span>
                    {question.coreValueTag && (
                      <span className="area-tag area-tag--cv">CV: {question.coreValueTag}</span>
                    )}
                  </div>
                  <p className="question-card__text">{question.text}</p>
                </div>

                <button
                  type="button"
                  className="asked-btn"
                  aria-pressed={isAsked}
                  onClick={() => onToggleAsked(question.id)}
                >
                  {isAsked ? 'Asked ✓' : 'Asked'}
                </button>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

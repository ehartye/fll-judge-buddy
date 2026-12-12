import { useState } from 'react';
import { NoteTakerPanel } from './components/NoteTakerPanel';
import { RubricPanel } from './components/RubricPanel';
import { SeedQuestionsPanel } from './components/SeedQuestionsPanel';
import { SourcesPanel } from './components/SourcesPanel';
import { TimerDeck } from './components/TimerDeck';
import { useJudgingTimer } from './hooks/useJudgingTimer';
import { useTeamSessions } from './hooks/useTeamSessions';

type LeftTab = 'questions' | 'rubrics' | 'sources';
type MobileTab = 'notes' | LeftTab;

export default function App() {
  const timer = useJudgingTimer();
  const sessions = useTeamSessions();

  const [leftTab, setLeftTab] = useState<LeftTab>('questions');
  const [mobileTab, setMobileTab] = useState<MobileTab>('questions');

  const handleSelectLeftTab = (tab: LeftTab) => {
    setLeftTab(tab);
    setMobileTab(tab);
  };

  const handleSelectMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab !== 'notes') {
      setLeftTab(tab);
    }
  };

  return (
    <div className="app-shell">
      <TimerDeck timer={timer} />

      {/* Mobile / Tablet (< 1024px) 4-Tab Bar */}
      <nav className="mobile-tabs" aria-label="Workspace sections (mobile and tablet)">
        {(
          [
            ['notes', 'Notes'],
            ['questions', 'Questions'],
            ['rubrics', 'Rubrics'],
            ['sources', 'Sources'],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            className={`mobile-tab-btn ${mobileTab === tabId ? 'mobile-tab-btn--active' : ''}`}
            aria-pressed={mobileTab === tabId}
            onClick={() => handleSelectMobileTab(tabId)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="cockpit">
        <div className={`cockpit-left ${mobileTab === 'notes' ? 'is-hidden-mobile' : ''}`}>
          {/* Desktop (>= 1024px) Left-Column Tab Bar */}
          <nav className="desktop-tabs" aria-label="Judging reference and rubric tabs">
            <button
              type="button"
              className={`desktop-tab-btn ${leftTab === 'questions' ? 'desktop-tab-btn--active' : ''}`}
              aria-pressed={leftTab === 'questions'}
              onClick={() => handleSelectLeftTab('questions')}
            >
              Seed Questions
            </button>
            <button
              type="button"
              className={`desktop-tab-btn ${leftTab === 'rubrics' ? 'desktop-tab-btn--active' : ''}`}
              aria-pressed={leftTab === 'rubrics'}
              onClick={() => handleSelectLeftTab('rubrics')}
            >
              Rubrics &amp; Scoring
            </button>
            <button
              type="button"
              className={`desktop-tab-btn ${leftTab === 'sources' ? 'desktop-tab-btn--active' : ''}`}
              aria-pressed={leftTab === 'sources'}
              onClick={() => handleSelectLeftTab('sources')}
            >
              Season &amp; Sources
            </button>
          </nav>

          {leftTab === 'questions' && (
            <SeedQuestionsPanel
              currentTimerPhaseId={timer.currentPhase.id}
              currentTimerPhaseLabel={timer.currentPhase.shortLabel}
              askedQuestionIds={sessions.activeTeam.askedQuestionIds}
              onToggleAsked={sessions.toggleAskedQuestion}
              onClearAsked={sessions.clearAskedQuestions}
            />
          )}

          {leftTab === 'rubrics' && (
            <RubricPanel
              team={sessions.activeTeam}
              onSetScore={sessions.setRubricScore}
              onSetExceedsComment={sessions.setRubricExceedsComment}
              onToggleAward={sessions.toggleAwardNomination}
              onUpdateSection={sessions.updateNoteSection}
            />
          )}

          {leftTab === 'sources' && <SourcesPanel />}
        </div>

        <aside
          className={`cockpit-right ${mobileTab !== 'notes' ? 'is-hidden-mobile' : ''}`}
          aria-label="Note Taker workspace"
        >
          <NoteTakerPanel
            teams={sessions.teams}
            activeTeam={sessions.activeTeam}
            activeTeamNonEmpty={sessions.activeTeamNonEmpty}
            storageWarning={sessions.storageWarning}
            lastSavedIso={sessions.lastSavedIso}
            onSelectTeam={sessions.selectTeam}
            onCreateNewTeam={sessions.createNewTeam}
            onDeleteActiveTeam={sessions.deleteActiveTeam}
            onUpdateMeta={sessions.updateTeamMeta}
            onUpdateSection={sessions.updateNoteSection}
          />
        </aside>
      </main>
    </div>
  );
}

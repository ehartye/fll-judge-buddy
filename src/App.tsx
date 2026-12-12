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

function TabIcon({ kind }: { kind: MobileTab }) {
  switch (kind) {
    case 'questions':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5" />
          <circle cx="12" cy="15.5" r="0.5" fill="currentColor" />
        </svg>
      );
    case 'rubrics':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="8" width="18" height="12" rx="2" />
          <path d="M7 8V5h4v3M13 8V5h4v3" />
          <path d="M8 14h8" />
        </svg>
      );
    case 'sources':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    case 'notes':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M8 12h8M8 16h5" />
        </svg>
      );
  }
}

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
            <span className="tab-icon" aria-hidden="true">
              <TabIcon kind={tabId} />
            </span>
            <span>{label}</span>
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
              <span className="tab-icon" aria-hidden="true">
                <TabIcon kind="questions" />
              </span>
              <span>Seed Questions</span>
            </button>
            <button
              type="button"
              className={`desktop-tab-btn ${leftTab === 'rubrics' ? 'desktop-tab-btn--active' : ''}`}
              aria-pressed={leftTab === 'rubrics'}
              onClick={() => handleSelectLeftTab('rubrics')}
            >
              <span className="tab-icon" aria-hidden="true">
                <TabIcon kind="rubrics" />
              </span>
              <span>Rubrics &amp; Scoring</span>
            </button>
            <button
              type="button"
              className={`desktop-tab-btn ${leftTab === 'sources' ? 'desktop-tab-btn--active' : ''}`}
              aria-pressed={leftTab === 'sources'}
              onClick={() => handleSelectLeftTab('sources')}
            >
              <span className="tab-icon" aria-hidden="true">
                <TabIcon kind="sources" />
              </span>
              <span>Season &amp; Sources</span>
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
            cloudStatus={sessions.cloudStatus}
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

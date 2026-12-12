import { useEffect, useState } from 'react';
import type { JudgingTimerState } from '../hooks/useJudgingTimer';

interface TimerDeckProps {
  timer: JudgingTimerState;
}

export function TimerDeck({ timer }: TimerDeckProps) {
  const [controlsExpanded, setControlsExpanded] = useState(false);
  const [confirmingResetSession, setConfirmingResetSession] = useState(false);

  useEffect(() => {
    setConfirmingResetSession(false);
  }, [timer.phaseIndex, timer.hasSessionProgressed]);

  const deckClasses = [
    'timer-deck',
    timer.isWarning ? 'timer-deck--warning' : '',
    timer.isExpired ? 'timer-deck--expired' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleResetSessionClick = () => {
    if (!timer.hasSessionProgressed) {
      timer.resetSession();
      return;
    }
    setConfirmingResetSession(true);
  };

  const handleConfirmResetSession = () => {
    setConfirmingResetSession(false);
    timer.resetSession();
  };

  const isFirstPhase = timer.phaseIndex === 0;
  const isLastPhase = timer.phaseIndex === timer.phases.length - 1;

  return (
    <header className={deckClasses} aria-label="Judging Session Timer">
      <div className="timer-deck__inner">
        <div className="timer-deck__primary">
          <div className="timer-deck__top-row">
            <div className="timer-deck__readout-group">
              <div
                className="timer-clock"
                data-testid="timer-clock"
                aria-label={`Time remaining ${timer.formattedTime}`}
              >
                {timer.formattedTime}
              </div>

              <div className="timer-phase-meta">
                <div className="timer-phase-badges">
                  <span className="timer-eyebrow">
                    Phase {timer.phaseIndex + 1}/{timer.phases.length} · BIOGLOW™
                  </span>
                  <span
                    className={`timer-status-badge ${
                      timer.currentPhase.teamPresent
                        ? 'timer-status-badge--present'
                        : 'timer-status-badge--delib'
                    }`}
                  >
                    {timer.currentPhase.teamPresent ? 'Team Present' : 'Deliberation'}
                  </span>
                  {timer.isWarning && (
                    <span className="timer-status-badge timer-status-badge--warning">
                      &le; 60s
                    </span>
                  )}
                  {timer.isExpired && (
                    <span className="timer-status-badge timer-status-badge--expired">
                      TIME UP
                    </span>
                  )}
                </div>
                <h1 className="timer-phase-title" data-testid="timer-phase-title">
                  {timer.currentPhase.label}
                </h1>
              </div>
            </div>

            <button
              type="button"
              className="deck-btn deck-disclosure-btn"
              aria-expanded={controlsExpanded}
              aria-controls="timer-secondary-controls"
              onClick={() => setControlsExpanded((prev) => !prev)}
            >
              {controlsExpanded ? 'Hide Flow' : 'Flow & Controls'}
            </button>
          </div>

          <div className="timer-primary-actions">
            <button
              type="button"
              className={`deck-btn ${timer.isRunning ? 'deck-btn--pause' : 'deck-btn--start'}`}
              onClick={timer.toggleRunning}
              disabled={timer.isExpired && !timer.isRunning}
            >
              {timer.isRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              className="deck-btn"
              onClick={timer.nextPhase}
              disabled={isLastPhase}
            >
              Next Phase
            </button>
            <button type="button" className="deck-btn" onClick={timer.resetPhase}>
              Reset Phase
            </button>
          </div>
        </div>

        <div
          id="timer-secondary-controls"
          className={`timer-deck__secondary ${
            controlsExpanded ? 'timer-deck__secondary--expanded' : ''
          }`}
        >
          <div className="timer-cue-row">
            <p className="timer-cue">{timer.currentPhase.cue}</p>
            <span className="timer-session-remaining">
              Cycle left: {timer.formattedSessionRemaining}
            </span>
          </div>

          <div className="timer-stepper-row">
            <nav className="timer-stepper" aria-label="Judging session phases">
              {timer.phases.map((phase, idx) => {
                const isActive = idx === timer.phaseIndex;
                const mins = Math.round(phase.durationSeconds / 60);
                return (
                  <button
                    key={phase.id}
                    type="button"
                    className={`phase-pill ${isActive ? 'phase-pill--active' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => timer.goToPhase(idx)}
                  >
                    <span>{phase.shortLabel}</span>
                    <span className="phase-pill__dur">{mins}m</span>
                  </button>
                );
              })}
            </nav>

            <div className="timer-secondary-actions">
              <button
                type="button"
                className="deck-btn deck-btn--compact"
                onClick={timer.prevPhase}
                disabled={isFirstPhase}
              >
                Prev Phase
              </button>

              <button
                type="button"
                className={`deck-btn deck-btn--compact ${
                  timer.chimeEnabled ? 'deck-btn--active-toggle' : ''
                }`}
                aria-pressed={timer.chimeEnabled}
                onClick={timer.toggleChime}
              >
                Soft Chime: {timer.chimeEnabled ? 'On' : 'Off'}
              </button>

              {!confirmingResetSession ? (
                <button
                  type="button"
                  className="deck-btn deck-btn--compact"
                  onClick={handleResetSessionClick}
                >
                  Reset Session
                </button>
              ) : (
                <div className="inline-confirm" role="group" aria-label="Confirm session reset">
                  <span className="inline-confirm__label">Reset session?</span>
                  <button
                    type="button"
                    className="deck-btn deck-btn--compact deck-btn--danger"
                    onClick={handleConfirmResetSession}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    className="deck-btn deck-btn--compact"
                    onClick={() => setConfirmingResetSession(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live region announces phase changes and expiry only (never per-second ticks) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {timer.isExpired
          ? `Time up for ${timer.currentPhase.label}.`
          : `${timer.currentPhase.label}, ${Math.round(
              timer.currentPhase.durationSeconds / 60
            )} minutes.`}
      </div>
    </header>
  );
}

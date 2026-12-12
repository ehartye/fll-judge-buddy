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

  const progressPct =
    timer.currentPhase.durationSeconds > 0
      ? Math.max(0, Math.min(100, (timer.remainingSeconds / timer.currentPhase.durationSeconds) * 100))
      : 0;

  return (
    <header className={deckClasses} aria-label="Judging Session Timer">
      {/* Bioluminescent rainforest canopy atmosphere — zero layout height */}
      <div className="timer-deck__atmosphere" aria-hidden="true">
        <svg viewBox="0 0 1440 160" preserveAspectRatio="none">
          <defs>
            <radialGradient id="bioglow-orb-a" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#5eead4" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#5eead4" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="bioglow-orb-b" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="190" cy="24" r="140" fill="url(#bioglow-orb-a)" />
          <circle cx="1180" cy="18" r="150" fill="url(#bioglow-orb-b)" />
          {/* Subtle canopy frond silhouettes at far edges */}
          <path
            d="M0 0 C65 18 105 56 125 120 C75 90 36 80 0 92 Z"
            fill="#14453d"
            fillOpacity="0.45"
          />
          <path
            d="M1440 0 C1370 22 1325 60 1300 128 C1352 94 1396 82 1440 96 Z"
            fill="#14453d"
            fillOpacity="0.45"
          />
          {/* Bioluminescent firefly spore constellation */}
          <circle className="timer-deck__spore" cx="460" cy="28" r="2.6" fill="#6ee7b7" />
          <circle className="timer-deck__spore timer-deck__spore--b" cx="520" cy="54" r="1.8" fill="#5eead4" />
          <circle className="timer-deck__spore timer-deck__spore--c" cx="840" cy="24" r="2.8" fill="#fbbf24" />
          <circle className="timer-deck__spore" cx="920" cy="48" r="2" fill="#6ee7b7" />
          <circle className="timer-deck__spore timer-deck__spore--b" cx="1095" cy="34" r="2.4" fill="#5eead4" />
        </svg>
      </div>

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
              <span aria-hidden="true">{timer.isRunning ? '❚❚' : '▶'}</span>
              <span>{timer.isRunning ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              className="deck-btn"
              onClick={timer.nextPhase}
              disabled={isLastPhase}
            >
              <span>Next Phase</span>
              <span aria-hidden="true">→</span>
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
                const isDone = idx < timer.phaseIndex;
                const mins = Math.round(phase.durationSeconds / 60);
                return (
                  <button
                    key={phase.id}
                    type="button"
                    className={`phase-pill ${
                      isActive ? 'phase-pill--active' : isDone ? 'phase-pill--done' : ''
                    }`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => timer.goToPhase(idx)}
                  >
                    <span className="phase-pill__pip" aria-hidden="true" />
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
                <span aria-hidden="true">←</span>
                <span>Prev Phase</span>
              </button>

              <button
                type="button"
                className={`deck-btn deck-btn--compact ${
                  timer.chimeEnabled ? 'deck-btn--active-toggle' : ''
                }`}
                aria-pressed={timer.chimeEnabled}
                onClick={timer.toggleChime}
              >
                <span aria-hidden="true">{timer.chimeEnabled ? '🔔' : '🔕'}</span>
                <span>Soft Chime: {timer.chimeEnabled ? 'On' : 'Off'}</span>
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

      {/* Live Bioluminescent Countdown Progress Ribbon */}
      <div className="timer-progress-track" aria-hidden="true">
        <div className="timer-progress-fill" style={{ width: `${progressPct}%` }} />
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

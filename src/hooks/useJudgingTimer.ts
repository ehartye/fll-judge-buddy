import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHALLENGE_PHASES } from '../data/bioglowSeason';
import type { JudgingPhase } from '../types/judging';

export function formatSecondsMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function playSoftChime(): void {
  try {
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioCtx = window.AudioContext ?? win.webkitAudioContext;
    if (typeof AudioCtx !== 'function') {
      return;
    }

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, startOffset: 0, duration: 0.32 },
      { freq: 659.25, startOffset: 0.18, duration: 0.48 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.startOffset);

      gain.gain.setValueAtTime(0.0001, now + note.startOffset);
      gain.gain.exponentialRampToValueAtTime(0.12, now + note.startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.startOffset + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.startOffset);
      osc.stop(now + note.startOffset + note.duration + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Gracefully no-op if AudioContext is unavailable or blocked
  }
}

export interface JudgingTimerState {
  phases: JudgingPhase[];
  phaseIndex: number;
  currentPhase: JudgingPhase;
  remainingSeconds: number;
  formattedTime: string;
  totalSessionRemainingSeconds: number;
  formattedSessionRemaining: string;
  isRunning: boolean;
  isWarning: boolean;
  isExpired: boolean;
  hasSessionProgressed: boolean;
  chimeEnabled: boolean;
  setChimeEnabled: (enabled: boolean) => void;
  toggleChime: () => void;
  start: () => void;
  pause: () => void;
  toggleRunning: () => void;
  goToPhase: (index: number) => void;
  nextPhase: () => void;
  prevPhase: () => void;
  resetPhase: () => void;
  resetSession: () => void;
}

export function useJudgingTimer(phases: JudgingPhase[] = CHALLENGE_PHASES): JudgingTimerState {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(() => phases[0]?.durationSeconds ?? 0);
  const [isRunning, setIsRunning] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(false);

  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;
  const endTimestampMsRef = useRef<number | null>(null);
  const chimeEnabledRef = useRef(chimeEnabled);
  chimeEnabledRef.current = chimeEnabled;

  const currentPhase = phases[phaseIndex] ?? phases[0];

  const computeRemainingFromClock = useCallback((): number | null => {
    const endMs = endTimestampMsRef.current;
    if (endMs === null) {
      return null;
    }
    return Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
  }, []);

  const syncFromClock = useCallback(() => {
    const next = computeRemainingFromClock();
    if (next === null) {
      return;
    }
    remainingSecondsRef.current = next;
    setRemainingSeconds(next);
    if (next <= 0) {
      endTimestampMsRef.current = null;
      setIsRunning(false);
      if (chimeEnabledRef.current) {
        playSoftChime();
      }
    }
  }, [computeRemainingFromClock]);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    syncFromClock();
    const intervalId = window.setInterval(syncFromClock, 250);
    const handleVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncFromClock();
      }
    };
    const handleFocus = () => {
      syncFromClock();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isRunning, syncFromClock]);

  const start = useCallback(() => {
    const currentRemaining = remainingSecondsRef.current;
    if (currentRemaining <= 0) {
      return;
    }
    endTimestampMsRef.current = Date.now() + currentRemaining * 1000;
    setIsRunning(true);
  }, []);

  const pause = useCallback(() => {
    const next = computeRemainingFromClock();
    if (next !== null) {
      remainingSecondsRef.current = next;
      setRemainingSeconds(next);
    }
    endTimestampMsRef.current = null;
    setIsRunning(false);
  }, [computeRemainingFromClock]);

  const toggleRunning = useCallback(() => {
    if (isRunning) {
      pause();
    } else {
      start();
    }
  }, [isRunning, pause, start]);

  const goToPhase = useCallback(
    (targetIndex: number) => {
      const clampedIndex = Math.max(0, Math.min(phases.length - 1, targetIndex));
      const targetPhase = phases[clampedIndex];
      const nextDuration = targetPhase ? targetPhase.durationSeconds : 0;
      endTimestampMsRef.current = null;
      remainingSecondsRef.current = nextDuration;
      setIsRunning(false);
      setPhaseIndex(clampedIndex);
      setRemainingSeconds(nextDuration);
    },
    [phases]
  );

  const nextPhase = useCallback(() => {
    if (phaseIndex < phases.length - 1) {
      goToPhase(phaseIndex + 1);
    }
  }, [goToPhase, phaseIndex, phases.length]);

  const prevPhase = useCallback(() => {
    if (phaseIndex > 0) {
      goToPhase(phaseIndex - 1);
    }
  }, [goToPhase, phaseIndex]);

  const resetPhase = useCallback(() => {
    const nextDuration = currentPhase?.durationSeconds ?? 0;
    endTimestampMsRef.current = null;
    remainingSecondsRef.current = nextDuration;
    setIsRunning(false);
    setRemainingSeconds(nextDuration);
  }, [currentPhase]);

  const resetSession = useCallback(() => {
    goToPhase(0);
  }, [goToPhase]);

  const toggleChime = useCallback(() => {
    setChimeEnabled((prev) => !prev);
  }, []);

  const totalSessionRemainingSeconds = useMemo(() => {
    let future = 0;
    for (let i = phaseIndex + 1; i < phases.length; i += 1) {
      future += phases[i].durationSeconds;
    }
    return remainingSeconds + future;
  }, [phaseIndex, phases, remainingSeconds]);

  const isExpired = remainingSeconds === 0;
  const isWarning = remainingSeconds > 0 && remainingSeconds <= 60;
  const hasSessionProgressed =
    phaseIndex > 0 || remainingSeconds < (currentPhase?.durationSeconds ?? 0);

  return {
    phases,
    phaseIndex,
    currentPhase,
    remainingSeconds,
    formattedTime: formatSecondsMMSS(remainingSeconds),
    totalSessionRemainingSeconds,
    formattedSessionRemaining: formatSecondsMMSS(totalSessionRemainingSeconds),
    isRunning,
    isWarning,
    isExpired,
    hasSessionProgressed,
    chimeEnabled,
    setChimeEnabled,
    toggleChime,
    start,
    pause,
    toggleRunning,
    goToPhase,
    nextPhase,
    prevPhase,
    resetPhase,
    resetSession,
  };
}

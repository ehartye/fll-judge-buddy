import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHALLENGE_PHASES } from '../data/bioglowSeason';
import type { JudgingPhase } from '../types/judging';

export const TIMER_STORAGE_KEY = 'fll-judge-buddy:timer:v1';

interface PersistedTimerStateV1 {
  version: 1;
  phaseCount: number;
  phaseIndex: number;
  remainingSeconds: number;
  endTimestampMs: number | null;
  isRunning: boolean;
  chimeEnabled: boolean;
}

export interface ContinuousClockResolution {
  phaseIndex: number;
  remainingSeconds: number;
  endTimestampMs: number | null;
  isRunning: boolean;
  crossedPhaseBoundary: boolean;
}

export function formatSecondsMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function resolveContinuousClock(
  phases: JudgingPhase[],
  startPhaseIndex: number,
  startPhaseEndMs: number,
  nowMs: number
): ContinuousClockResolution {
  if (phases.length === 0) {
    return {
      phaseIndex: 0,
      remainingSeconds: 0,
      endTimestampMs: null,
      isRunning: false,
      crossedPhaseBoundary: false,
    };
  }

  let idx = Math.max(0, Math.min(phases.length - 1, startPhaseIndex));
  let phaseEndMs = startPhaseEndMs;

  if (nowMs < phaseEndMs) {
    return {
      phaseIndex: idx,
      remainingSeconds: Math.max(1, Math.ceil((phaseEndMs - nowMs) / 1000)),
      endTimestampMs: phaseEndMs,
      isRunning: true,
      crossedPhaseBoundary: false,
    };
  }

  while (nowMs >= phaseEndMs && idx < phases.length - 1) {
    idx += 1;
    phaseEndMs += phases[idx].durationSeconds * 1000;
  }

  if (nowMs < phaseEndMs) {
    return {
      phaseIndex: idx,
      remainingSeconds: Math.max(1, Math.ceil((phaseEndMs - nowMs) / 1000)),
      endTimestampMs: phaseEndMs,
      isRunning: true,
      crossedPhaseBoundary: true,
    };
  }

  return {
    phaseIndex: idx,
    remainingSeconds: 0,
    endTimestampMs: null,
    isRunning: false,
    crossedPhaseBoundary: true,
  };
}

interface InitialTimerSnapshot {
  phaseIndex: number;
  remainingSeconds: number;
  endTimestampMs: number | null;
  isRunning: boolean;
  chimeEnabled: boolean;
}

function loadInitialTimerState(phases: JudgingPhase[]): InitialTimerSnapshot {
  const fallback: InitialTimerSnapshot = {
    phaseIndex: 0,
    remainingSeconds: phases[0]?.durationSeconds ?? 0,
    endTimestampMs: null,
    isRunning: false,
    chimeEnabled: false,
  };

  if (typeof window === 'undefined' || phases.length === 0) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedTimerStateV1>;
    if (
      parsed?.version !== 1 ||
      parsed.phaseCount !== phases.length ||
      typeof parsed.phaseIndex !== 'number' ||
      !Number.isInteger(parsed.phaseIndex) ||
      parsed.phaseIndex < 0 ||
      parsed.phaseIndex >= phases.length ||
      typeof parsed.remainingSeconds !== 'number' ||
      !Number.isFinite(parsed.remainingSeconds) ||
      parsed.remainingSeconds < 0 ||
      typeof parsed.isRunning !== 'boolean' ||
      typeof parsed.chimeEnabled !== 'boolean' ||
      (parsed.endTimestampMs !== null &&
        (typeof parsed.endTimestampMs !== 'number' || !Number.isFinite(parsed.endTimestampMs)))
    ) {
      return fallback;
    }

    if (parsed.isRunning && typeof parsed.endTimestampMs === 'number') {
      const resolved = resolveContinuousClock(
        phases,
        parsed.phaseIndex,
        parsed.endTimestampMs,
        Date.now()
      );
      return {
        phaseIndex: resolved.phaseIndex,
        remainingSeconds: resolved.remainingSeconds,
        endTimestampMs: resolved.endTimestampMs,
        isRunning: resolved.isRunning,
        chimeEnabled: parsed.chimeEnabled,
      };
    }

    const maxDuration = phases[parsed.phaseIndex]?.durationSeconds ?? 0;
    return {
      phaseIndex: parsed.phaseIndex,
      remainingSeconds: Math.min(maxDuration, Math.floor(parsed.remainingSeconds)),
      endTimestampMs: null,
      isRunning: false,
      chimeEnabled: parsed.chimeEnabled,
    };
  } catch {
    return fallback;
  }
}

function saveTimerState(state: PersistedTimerStateV1): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage errors (e.g. QuotaExceededError or sandboxed storage)
  }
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
  const initialRef = useRef<InitialTimerSnapshot | null>(null);
  if (initialRef.current === null) {
    initialRef.current = loadInitialTimerState(phases);
  }
  const initial = initialRef.current;

  const [phaseIndex, setPhaseIndex] = useState(initial.phaseIndex);
  const [remainingSeconds, setRemainingSeconds] = useState(initial.remainingSeconds);
  const [isRunning, setIsRunning] = useState(initial.isRunning);
  const [chimeEnabled, setChimeEnabledState] = useState(initial.chimeEnabled);

  const phaseIndexRef = useRef(phaseIndex);
  phaseIndexRef.current = phaseIndex;
  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;
  const isRunningRef = useRef(isRunning);
  isRunningRef.current = isRunning;
  const endTimestampMsRef = useRef<number | null>(initial.endTimestampMs);
  const chimeEnabledRef = useRef(chimeEnabled);
  chimeEnabledRef.current = chimeEnabled;

  const persistSnapshot = useCallback(
    (overrides: Partial<InitialTimerSnapshot> = {}) => {
      saveTimerState({
        version: 1,
        phaseCount: phases.length,
        phaseIndex: overrides.phaseIndex ?? phaseIndexRef.current,
        remainingSeconds: overrides.remainingSeconds ?? remainingSecondsRef.current,
        endTimestampMs:
          overrides.endTimestampMs !== undefined
            ? overrides.endTimestampMs
            : endTimestampMsRef.current,
        isRunning: overrides.isRunning ?? isRunningRef.current,
        chimeEnabled: overrides.chimeEnabled ?? chimeEnabledRef.current,
      });
    },
    [phases.length]
  );

  const currentPhase = phases[phaseIndex] ?? phases[0];

  const syncFromClock = useCallback(() => {
    const endMs = endTimestampMsRef.current;
    if (endMs === null) {
      return;
    }

    const resolved = resolveContinuousClock(phases, phaseIndexRef.current, endMs, Date.now());
    phaseIndexRef.current = resolved.phaseIndex;
    remainingSecondsRef.current = resolved.remainingSeconds;
    endTimestampMsRef.current = resolved.endTimestampMs;
    isRunningRef.current = resolved.isRunning;

    setPhaseIndex(resolved.phaseIndex);
    setRemainingSeconds(resolved.remainingSeconds);
    setIsRunning(resolved.isRunning);

    if (resolved.crossedPhaseBoundary) {
      persistSnapshot({
        phaseIndex: resolved.phaseIndex,
        remainingSeconds: resolved.remainingSeconds,
        endTimestampMs: resolved.endTimestampMs,
        isRunning: resolved.isRunning,
      });
      if (chimeEnabledRef.current) {
        playSoftChime();
      }
    }
  }, [persistSnapshot, phases]);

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
    const nextEndMs = Date.now() + currentRemaining * 1000;
    endTimestampMsRef.current = nextEndMs;
    isRunningRef.current = true;
    setIsRunning(true);
    persistSnapshot({
      endTimestampMs: nextEndMs,
      isRunning: true,
    });
  }, [persistSnapshot]);

  const pause = useCallback(() => {
    const endMs = endTimestampMsRef.current;
    let nextPhaseIdx = phaseIndexRef.current;
    let nextRemaining = remainingSecondsRef.current;

    if (endMs !== null) {
      const resolved = resolveContinuousClock(phases, phaseIndexRef.current, endMs, Date.now());
      nextPhaseIdx = resolved.phaseIndex;
      nextRemaining = resolved.remainingSeconds;
      phaseIndexRef.current = nextPhaseIdx;
      remainingSecondsRef.current = nextRemaining;
      setPhaseIndex(nextPhaseIdx);
      setRemainingSeconds(nextRemaining);
    }

    endTimestampMsRef.current = null;
    isRunningRef.current = false;
    setIsRunning(false);
    persistSnapshot({
      phaseIndex: nextPhaseIdx,
      remainingSeconds: nextRemaining,
      endTimestampMs: null,
      isRunning: false,
    });
  }, [persistSnapshot, phases]);

  const toggleRunning = useCallback(() => {
    if (isRunningRef.current) {
      pause();
    } else {
      start();
    }
  }, [pause, start]);

  const goToPhase = useCallback(
    (targetIndex: number) => {
      const clampedIndex = Math.max(0, Math.min(phases.length - 1, targetIndex));
      const targetPhase = phases[clampedIndex];
      const nextDuration = targetPhase ? targetPhase.durationSeconds : 0;
      const keepRunning = isRunningRef.current && nextDuration > 0;
      const nextEndMs = keepRunning ? Date.now() + nextDuration * 1000 : null;

      phaseIndexRef.current = clampedIndex;
      remainingSecondsRef.current = nextDuration;
      endTimestampMsRef.current = nextEndMs;
      isRunningRef.current = keepRunning;

      setPhaseIndex(clampedIndex);
      setRemainingSeconds(nextDuration);
      setIsRunning(keepRunning);
      persistSnapshot({
        phaseIndex: clampedIndex,
        remainingSeconds: nextDuration,
        endTimestampMs: nextEndMs,
        isRunning: keepRunning,
      });
    },
    [persistSnapshot, phases]
  );

  const nextPhase = useCallback(() => {
    if (phaseIndexRef.current < phases.length - 1) {
      goToPhase(phaseIndexRef.current + 1);
    }
  }, [goToPhase, phases.length]);

  const prevPhase = useCallback(() => {
    if (phaseIndexRef.current > 0) {
      goToPhase(phaseIndexRef.current - 1);
    }
  }, [goToPhase]);

  const resetPhase = useCallback(() => {
    const nextDuration = phases[phaseIndexRef.current]?.durationSeconds ?? 0;
    endTimestampMsRef.current = null;
    remainingSecondsRef.current = nextDuration;
    isRunningRef.current = false;
    setIsRunning(false);
    setRemainingSeconds(nextDuration);
    persistSnapshot({
      remainingSeconds: nextDuration,
      endTimestampMs: null,
      isRunning: false,
    });
  }, [persistSnapshot, phases]);

  const resetSession = useCallback(() => {
    const firstDuration = phases[0]?.durationSeconds ?? 0;
    phaseIndexRef.current = 0;
    remainingSecondsRef.current = firstDuration;
    endTimestampMsRef.current = null;
    isRunningRef.current = false;
    setPhaseIndex(0);
    setRemainingSeconds(firstDuration);
    setIsRunning(false);
    persistSnapshot({
      phaseIndex: 0,
      remainingSeconds: firstDuration,
      endTimestampMs: null,
      isRunning: false,
    });
  }, [persistSnapshot, phases]);

  const setChimeEnabled = useCallback(
    (enabled: boolean) => {
      chimeEnabledRef.current = enabled;
      setChimeEnabledState(enabled);
      persistSnapshot({ chimeEnabled: enabled });
    },
    [persistSnapshot]
  );

  const toggleChime = useCallback(() => {
    const next = !chimeEnabledRef.current;
    chimeEnabledRef.current = next;
    setChimeEnabledState(next);
    persistSnapshot({ chimeEnabled: next });
  }, [persistSnapshot]);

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

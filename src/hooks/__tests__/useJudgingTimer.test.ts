import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_PHASES } from '../../data/bioglowSeason';
import {
  TIMER_STORAGE_KEY,
  formatSecondsMMSS,
  useJudgingTimer,
} from '../useJudgingTimer';

describe('formatSecondsMMSS', () => {
  it('formats seconds cleanly as MM:SS', () => {
    expect(formatSecondsMMSS(0)).toBe('00:00');
    expect(formatSecondsMMSS(59)).toBe('00:59');
    expect(formatSecondsMMSS(120)).toBe('02:00');
    expect(formatSecondsMMSS(605)).toBe('10:05');
    expect(formatSecondsMMSS(-5)).toBe('00:00');
  });
});

describe('useJudgingTimer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('initializes at Phase 1 (Team Welcome, 02:00) paused with chime off', () => {
    const { result } = renderHook(() => useJudgingTimer());

    expect(result.current.phaseIndex).toBe(0);
    expect(result.current.currentPhase.id).toBe('welcome');
    expect(result.current.remainingSeconds).toBe(120);
    expect(result.current.formattedTime).toBe('02:00');
    expect(result.current.totalSessionRemainingSeconds).toBe(2400);
    expect(result.current.formattedSessionRemaining).toBe('40:00');
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isExpired).toBe(false);
    expect(result.current.isWarning).toBe(false);
    expect(result.current.chimeEnabled).toBe(false);
    expect(result.current.hasSessionProgressed).toBe(false);
  });

  it('tracks wall-clock time accurately across interval ticks and visibilitychange/focus without drift', () => {
    const { result } = renderHook(() => useJudgingTimer());

    act(() => {
      result.current.start();
    });
    expect(result.current.isRunning).toBe(true);

    // Simulate background tab throttling where interval didn't fire for 65s, then tab regains focus
    act(() => {
      vi.setSystemTime(new Date('2026-12-12T10:01:05.000Z'));
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.remainingSeconds).toBe(55);
    expect(result.current.formattedTime).toBe('00:55');
    expect(result.current.isWarning).toBe(true);
    expect(result.current.hasSessionProgressed).toBe(true);

    // Pause preserves wall-clock remaining seconds
    act(() => {
      vi.setSystemTime(new Date('2026-12-12T10:01:10.000Z'));
      result.current.pause();
    });
    expect(result.current.isRunning).toBe(false);
    expect(result.current.remainingSeconds).toBe(50);
  });

  it('auto-advances continuously across phase boundaries, chimes only if enabled, and holds at 00:00 after Deliberation', () => {
    const oscStart = vi.fn();
    const oscStop = vi.fn();
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const mockAudioContext = vi.fn(() => ({
      currentTime: 0,
      destination: {},
      createOscillator: () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: oscStart,
        stop: oscStop,
      }),
      createGain: () => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }),
      close: closeSpy,
    }));

    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: mockAudioContext,
    });

    const { result } = renderHook(() => useJudgingTimer());

    // Roll past Phase 1 (02:00) by 5s with chime OFF -> auto-advances to Phase 2 (04:55), still running
    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(125_000);
    });

    expect(result.current.phaseIndex).toBe(1);
    expect(result.current.currentPhase.id).toBe('ip-presentation');
    expect(result.current.remainingSeconds).toBe(295);
    expect(result.current.formattedTime).toBe('04:55');
    expect(result.current.totalSessionRemainingSeconds).toBe(2275);
    expect(result.current.isRunning).toBe(true);
    expect(result.current.isExpired).toBe(false);
    expect(mockAudioContext).not.toHaveBeenCalled();

    // Enable chime and roll past Phase 2 into Phase 3 -> chime fires once, still running
    act(() => {
      result.current.toggleChime();
    });
    expect(result.current.chimeEnabled).toBe(true);

    act(() => {
      vi.advanceTimersByTime(296_000);
    });

    expect(result.current.phaseIndex).toBe(2);
    expect(result.current.currentPhase.id).toBe('ip-qa');
    expect(result.current.remainingSeconds).toBe(299);
    expect(result.current.isRunning).toBe(true);
    expect(mockAudioContext).toHaveBeenCalledTimes(1);
    expect(oscStart).toHaveBeenCalledTimes(2);

    // Jump to final phase (Deliberation, 10:00) while running and let it finish -> holds at 00:00
    act(() => {
      result.current.goToPhase(CHALLENGE_PHASES.length - 1);
    });
    expect(result.current.isRunning).toBe(true);

    act(() => {
      vi.advanceTimersByTime(601_000);
    });

    expect(result.current.phaseIndex).toBe(CHALLENGE_PHASES.length - 1);
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.formattedTime).toBe('00:00');
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isExpired).toBe(true);
    expect(mockAudioContext).toHaveBeenCalledTimes(2);
  });

  it('keeps running on nextPhase, prevPhase, and goToPhase when running, and stays paused when paused', () => {
    const { result } = renderHook(() => useJudgingTimer());

    // Running: manual phase jumps keep running and immediately count down in the new phase
    act(() => {
      result.current.start();
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current.isRunning).toBe(true);

    act(() => {
      result.current.nextPhase();
    });
    expect(result.current.phaseIndex).toBe(1);
    expect(result.current.currentPhase.id).toBe(CHALLENGE_PHASES[1].id);
    expect(result.current.remainingSeconds).toBe(CHALLENGE_PHASES[1].durationSeconds);
    expect(result.current.isRunning).toBe(true);

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(result.current.remainingSeconds).toBe(295);

    // Pause, then verify manual phase jumps stay paused at full duration
    act(() => {
      result.current.pause();
    });
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.goToPhase(5);
    });
    expect(result.current.phaseIndex).toBe(5);
    expect(result.current.currentPhase.id).toBe('feedback');
    expect(result.current.remainingSeconds).toBe(480);
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.prevPhase();
    });
    expect(result.current.phaseIndex).toBe(4);
    expect(result.current.currentPhase.id).toBe('rd-qa');
    expect(result.current.remainingSeconds).toBe(300);
    expect(result.current.isRunning).toBe(false);
  });

  it('splits resetPhase (current phase only) from resetSession (back to Phase 1)', () => {
    const { result } = renderHook(() => useJudgingTimer());

    act(() => {
      result.current.goToPhase(2); // IP Q&A (300s)
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.remainingSeconds).toBe(270);

    act(() => {
      result.current.resetPhase();
    });
    expect(result.current.phaseIndex).toBe(2);
    expect(result.current.remainingSeconds).toBe(300);
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.resetSession();
    });
    expect(result.current.phaseIndex).toBe(0);
    expect(result.current.currentPhase.id).toBe('welcome');
    expect(result.current.remainingSeconds).toBe(120);
    expect(result.current.isRunning).toBe(false);
    expect(result.current.hasSessionProgressed).toBe(false);
  });

  it('persists continuous wall-clock state across browser reload even across a phase boundary', () => {
    const first = renderHook(() => useJudgingTimer());

    act(() => {
      first.result.current.start();
    });
    expect(window.localStorage.getItem(TIMER_STORAGE_KEY)).not.toBeNull();

    // Unmount (simulate page refresh) at 10:00:45, remount at 10:03:00 (180s elapsed = 60s into Phase 2)
    act(() => {
      vi.setSystemTime(new Date('2026-12-12T10:00:45.000Z'));
    });
    first.unmount();

    vi.setSystemTime(new Date('2026-12-12T10:03:00.000Z'));
    const reloaded = renderHook(() => useJudgingTimer());

    expect(reloaded.result.current.phaseIndex).toBe(1);
    expect(reloaded.result.current.currentPhase.id).toBe('ip-presentation');
    expect(reloaded.result.current.remainingSeconds).toBe(240);
    expect(reloaded.result.current.formattedTime).toBe('04:00');
    expect(reloaded.result.current.totalSessionRemainingSeconds).toBe(2220);
    expect(reloaded.result.current.isRunning).toBe(true);
  });
});

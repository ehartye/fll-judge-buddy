import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_PHASES } from '../../data/bioglowSeason';
import { formatSecondsMMSS, useJudgingTimer } from '../useJudgingTimer';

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

  it('holds at 00:00 when time expires and plays soft chime only if enabled', () => {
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

    // Expire with chime OFF (default)
    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(125_000);
    });

    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.formattedTime).toBe('00:00');
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isExpired).toBe(true);
    expect(mockAudioContext).not.toHaveBeenCalled();

    // Reset phase, enable chime, and let it expire again
    act(() => {
      result.current.resetPhase();
      result.current.toggleChime();
    });
    expect(result.current.chimeEnabled).toBe(true);

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(121_000);
    });

    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isExpired).toBe(true);
    expect(mockAudioContext).toHaveBeenCalledTimes(1);
    expect(oscStart).toHaveBeenCalledTimes(2);
  });

  it('pauses and loads full duration on nextPhase, prevPhase, and goToPhase', () => {
    const { result } = renderHook(() => useJudgingTimer());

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
});

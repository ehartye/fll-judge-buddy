import { createElement } from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { CHALLENGE_PHASES } from '../../data/bioglowSeason';
import { useJudgingTimer } from '../useJudgingTimer';

describe('Challenger Timer Probes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T12:00:00.000Z'));
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('recovers from deep background-tab sleep past 00:00 on visibilitychange and fires chime at most once', () => {
    const oscStart = vi.fn();
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const mockAudioContext = vi.fn(() => ({
      currentTime: 0,
      destination: {},
      createOscillator: () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: oscStart,
        stop: vi.fn(),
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

    act(() => {
      result.current.setChimeEnabled(true);
      result.current.start();
    });
    expect(result.current.isRunning).toBe(true);

    // Simulate tab going hidden, sleeping 20 minutes past 02:00, then becoming visible
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    act(() => {
      vi.setSystemTime(new Date('2026-12-12T12:20:00.000Z'));
      document.dispatchEvent(new Event('visibilitychange'));
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      // Immediate focus event afterwards should NOT double-trigger chime
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.formattedTime).toBe('00:00');
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isExpired).toBe(true);
    expect(mockAudioContext).toHaveBeenCalledTimes(1);
    expect(oscStart).toHaveBeenCalledTimes(2);
  });

  it('handles missing or throwing AudioContext gracefully when chime is enabled', () => {
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(window, 'webkitAudioContext', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useJudgingTimer());
    expect(result.current.chimeEnabled).toBe(false);

    act(() => {
      result.current.toggleChime();
      result.current.start();
    });
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(125_000);
      });
    }).not.toThrow();
    expect(result.current.isExpired).toBe(true);
    expect(result.current.isRunning).toBe(false);

    // Throwing AudioContext + rejecting close()
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      writable: true,
      value: vi.fn(() => {
        throw new Error('NotAllowedError');
      }),
    });

    act(() => {
      result.current.resetPhase();
      result.current.start();
    });
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(125_000);
      });
    }).not.toThrow();
    expect(result.current.isExpired).toBe(true);
  });

  it('enforces Phase 1 Prev boundary, Phase 7 Next boundary, and refuses Start when expired', () => {
    const { result } = renderHook(() => useJudgingTimer());

    // At Phase 1 (welcome), prevPhase is a no-op and goToPhase(-5) clamps to 0
    act(() => {
      result.current.prevPhase();
      result.current.goToPhase(-5);
    });
    expect(result.current.phaseIndex).toBe(0);
    expect(result.current.currentPhase.id).toBe('welcome');

    // Jump to Phase 7 (deliberation), then verify nextPhase is a no-op at the upper boundary
    act(() => {
      result.current.goToPhase(999);
    });
    act(() => {
      result.current.nextPhase();
    });
    expect(result.current.phaseIndex).toBe(CHALLENGE_PHASES.length - 1);
    expect(result.current.currentPhase.id).toBe('deliberation');
    expect(result.current.remainingSeconds).toBe(600);

    // Expire Phase 7 and verify start() does nothing at 00:00
    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(605_000);
    });
    expect(result.current.isExpired).toBe(true);
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.start();
    });
    expect(result.current.isRunning).toBe(false);
    expect(result.current.remainingSeconds).toBe(0);
  });

  it('handles rapid Start/Pause/Reset/Next clicks and TimerDeck Reset Session Cancel vs Confirm', () => {
    render(createElement(App));

    const prevBtn = screen.getByRole('button', { name: 'Prev Phase' });
    const nextBtn = screen.getByRole('button', { name: 'Next Phase' });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    // Unprogressed Phase 1: Reset Session does not require confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Reset Session' }));
    expect(screen.queryByRole('button', { name: 'Confirm Reset' })).not.toBeInTheDocument();

    // Rapid Start -> Pause -> Start -> 3s elapsed -> Pause
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(screen.getByTestId('timer-clock')).toHaveTextContent('01:57');

    // Open Reset Session confirmation while running, then Cancel -> preserves running state & phase
    fireEvent.click(screen.getByRole('button', { name: 'Reset Session' }));
    expect(screen.getByRole('button', { name: 'Confirm Reset' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Confirm Reset' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();

    // Advance all the way to Phase 7 (deliberation)
    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Next Phase' }));
    }
    expect(screen.getByTestId('timer-phase-title')).toHaveTextContent(
      'Deliberation & Rubrics (Team Leaves)'
    );
    expect(screen.getByTestId('timer-clock')).toHaveTextContent('10:00');
    expect(nextBtn).toBeDisabled();
    expect(prevBtn).toBeEnabled();

    // Confirm Reset Session returns to Phase 1 paused at 02:00
    fireEvent.click(screen.getByRole('button', { name: 'Reset Session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reset' }));
    expect(screen.getByTestId('timer-phase-title')).toHaveTextContent('Team Welcome');
    expect(screen.getByTestId('timer-clock')).toHaveTextContent('02:00');
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(prevBtn).toBeDisabled();
  });
});

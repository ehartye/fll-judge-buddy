import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { STORAGE_KEY } from '../../utils/storage';

describe('App integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders TimerDeck, Seed Questions, and Note Taker on initial load', () => {
    render(<App />);

    expect(screen.getByTestId('timer-clock')).toHaveTextContent('02:00');
    expect(screen.getByTestId('timer-phase-title')).toHaveTextContent('Team Welcome');
    expect(screen.getByRole('heading', { name: 'Official Sample Seed Questions' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Judge Note Taker' })).toBeInTheDocument();
  });

  it('navigates timer phases and enforces inline two-step Reset Session confirmation without global Space interference', () => {
    render(<App />);

    // Typing into a note field must not toggle the timer
    const generalNotes = screen.getByLabelText('General Notes');
    fireEvent.keyDown(generalNotes, { key: ' ', code: 'Space' });
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();

    // Advance phase
    fireEvent.click(screen.getByRole('button', { name: 'Next Phase' }));
    expect(screen.getByTestId('timer-phase-title')).toHaveTextContent(
      'Innovation Project: Team Presentation'
    );
    expect(screen.getByTestId('timer-clock')).toHaveTextContent('05:00');

    // Reset Session requires inline Confirm Reset
    fireEvent.click(screen.getByRole('button', { name: 'Reset Session' }));
    expect(screen.getByRole('button', { name: 'Confirm Reset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reset' }));
    expect(screen.getByTestId('timer-phase-title')).toHaveTextContent('Team Welcome');
    expect(screen.getByTestId('timer-clock')).toHaveTextContent('02:00');
  });

  it('filters seed questions, syncs to timer phase, renders feedback stems, and persists Asked toggles', () => {
    const { unmount } = render(<App />);

    // Feedback stems are visible in All Phases
    expect(screen.getByLabelText('Official Verbal Feedback Stems')).toBeInTheDocument();

    // Sync to timer phase (currently welcome -> only welcome questions)
    fireEvent.click(screen.getByRole('button', { name: /Sync to Timer Phase/i }));
    expect(screen.getByText(/How do you all know each other/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/How did your team decide which missions to work on/i)
    ).not.toBeInTheDocument();

    // Mark first visible question as Asked
    const askedButtons = screen.getAllByRole('button', { name: 'Asked' });
    fireEvent.click(askedButtons[0]);
    expect(screen.getByRole('button', { name: 'Asked ✓' })).toHaveAttribute('aria-pressed', 'true');

    // Persists across reload/remount
    unmount();
    render(<App />);
    expect(
      screen.getByText((_, el) =>
        el?.tagName === 'P' && /1 marked asked for this team/i.test(el.textContent ?? '')
      )
    ).toBeInTheDocument();

    // Clear asked
    fireEvent.click(screen.getByRole('button', { name: 'Clear asked' }));
    expect(
      screen.getByText((_, el) =>
        el?.tagName === 'P' && /0 marked asked for this team/i.test(el.textContent ?? '')
      )
    ).toBeInTheDocument();

    // Area + search filtering
    fireEvent.click(screen.getByRole('button', { name: 'Robot Design (Green)' }));
    fireEvent.change(screen.getByLabelText('Search Questions'), { target: { value: 'sensors' } });
    expect(
      screen.getByText(/Explain how you used sensors and coding to complete missions/i)
    ).toBeInTheDocument();
  });

  it('scores rubrics, tracks CV x2 dual-weight totals, enforces Exceeds comments, and syncs awards', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Rubrics & Scoring' }));
    expect(screen.getByRole('heading', { name: '2026–2027 BIOGLOW™ Judging Rubrics' })).toBeInTheDocument();

    // 10 CV x2 badges across IP (5) and RD (5)
    expect(screen.getAllByText('CV ×2', { selector: '.cv-dual-badge' })).toHaveLength(10);

    // Score a dual-CV row in IP as 4 (Exceeds)
    const dualRow = screen.getByTestId('rubric-row-ip-identify-research');
    fireEvent.click(within(dualRow).getByRole('button', { name: /4 · Exceeds/i }));

    expect(screen.getByTestId('subtotal-ip')).toHaveTextContent('4 / 40 pts · 1 / 10 scored');
    expect(screen.getByTestId('subtotal-cv')).toHaveTextContent('4 / 40 pts · 1 / 10 scored');
    expect(screen.getByText(/1 Exceeds comment required/i)).toBeInTheDocument();

    const exceedsInput = within(dualRow).getByLabelText(/How has the team exceeded/i);
    fireEvent.change(exceedsInput, { target: { value: 'Consulted 3 rainforest biologists.' } });
    expect(screen.queryByText(/Exceeds comment required/i)).not.toBeInTheDocument();

    // Check optional award
    const breakthroughCheckbox = screen.getByRole('checkbox', { name: /Breakthrough Award/i });
    fireEvent.click(breakthroughCheckbox);
    expect(breakthroughCheckbox).toBeChecked();
  });

  it('persists notes across reload, guards non-empty team deletion, exports files, and warns on storage failure', () => {
    const createObjectUrlSpy = vi.fn(() => 'blob:mock-url');
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { unmount } = render(<App />);

    fireEvent.change(screen.getByLabelText('Team #'), { target: { value: '55102' } });
    fireEvent.change(screen.getByLabelText('Team Name'), { target: { value: 'Glow Worms' } });
    fireEvent.change(screen.getByLabelText('Innovation Project Notes'), {
      target: { value: 'Mapped understory frogs with acoustic sensors.' },
    });

    // Export triggers download
    fireEvent.click(screen.getByRole('button', { name: 'Export Markdown (.md)' }));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-url');

    // Reload / remount restores persisted values
    unmount();
    render(<App />);
    expect(screen.getByLabelText('Team #')).toHaveValue('55102');
    expect(screen.getByLabelText('Team Name')).toHaveValue('Glow Worms');
    expect(screen.getByLabelText('Innovation Project Notes')).toHaveValue(
      'Mapped understory frogs with acoustic sensors.'
    );

    // Multi-team & inline delete guard
    fireEvent.click(screen.getByRole('button', { name: '+ New Team' }));
    expect(screen.getByLabelText('Team #')).toHaveValue('');

    // Switch back to Glow Worms and trigger Delete Team -> inline Confirm Delete
    const switcher = screen.getByLabelText(/Active Team/i) as HTMLSelectElement;
    fireEvent.change(switcher, { target: { value: switcher.options[0].value } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Team' }));
    expect(screen.getByRole('button', { name: 'Confirm Delete' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).teams).toHaveLength(1);

    // Simulate localStorage write failure
    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
    fireEvent.change(screen.getByLabelText('Team #'), { target: { value: '99999' } });
    expect(screen.getByRole('status')).toHaveTextContent(/QuotaExceededError/i);
    setItemSpy.mockRestore();
  });

  it('displays 2026-2027 BIOGLOW season overview, Future Edition context, and clickable official FIRST sources', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Season & Sources' }));
    expect(
      screen.getByRole('heading', { name: /2026–2027 FIRST® CANOPY™/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Emergent Layer/i)).toBeInTheDocument();
    expect(screen.getByText(/Champion's Rank \(25% × 4\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Future Edition \(Ages 8\+ \/ Grades 3–8\)/i)).toBeInTheDocument();

    const rubricsLink = screen.getByRole('link', {
      name: /FIRST® LEGO® League Challenge BIOGLOW™ Rubrics/i,
    });
    expect(rubricsLink).toHaveAttribute(
      'href',
      'https://firstinspires.blob.core.windows.net/fll/challenge/2026-27/fll-challenge-bioglow-rubrics-color.pdf'
    );
    expect(rubricsLink).toHaveAttribute('target', '_blank');
  });

  it('spotlights a random unasked question with Surprise Question and stamps Core Values into notes', () => {
    render(<App />);

    // Surprise Question spotlights one card and switches button label
    const surpriseBtn = screen.getByRole('button', { name: 'Surprise Question' });
    fireEvent.click(surpriseBtn);
    expect(screen.getByRole('button', { name: 'Spin Another Question' })).toBeInTheDocument();
    expect(screen.getByText(/Firefly Pick/i)).toBeInTheDocument();

    // Core Values Spotter chips append formatted bullets into Core Values Observations
    fireEvent.click(screen.getByRole('button', { name: '+ Fun' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Teamwork' }));
    expect(screen.getByLabelText('Core Values Observations')).toHaveValue(
      '• [Fun]\n• [Teamwork] '
    );
  });

  it('auto-advances the timer continuously and updates synced seed questions hands-free', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: /Sync to Timer Phase/i }));
      expect(screen.getByText(/How do you all know each other/i)).toBeInTheDocument();
      expect(
        screen.queryByText(/Describe the problem you were trying to solve/i)
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      act(() => {
        vi.advanceTimersByTime(121_000);
      });

      expect(screen.getByTestId('timer-phase-title')).toHaveTextContent(
        'Innovation Project: Team Presentation'
      );
      expect(screen.getByTestId('timer-clock')).toHaveTextContent('04:59');
      expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
      expect(
        screen.getByText(/Describe the problem you were trying to solve/i)
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

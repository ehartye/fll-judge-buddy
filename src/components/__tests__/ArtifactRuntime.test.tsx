import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';

type Win = Window & { claude?: { use: (name: string) => Promise<unknown> } };

function installRuntime(caps: Record<string, unknown>) {
  (window as Win).claude = { use: vi.fn(async (name: string) => caps[name] ?? null) };
}

describe('Claude artifact runtime integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    delete (window as Win).claude;
    vi.restoreAllMocks();
  });

  it('hides the Claude drafter and keeps file exports outside the artifact runtime', () => {
    render(<App />);
    expect(screen.queryByText('Draft written feedback with Claude')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export Markdown (.md)' })).toBeInTheDocument();
  });

  it('drafts feedback through the sample capability and inserts it only on Use', async () => {
    const sample = vi.fn(async (_prompt: string, opts?: { onText?: (u: { text: string; delta: string }) => void }) => {
      opts?.onText?.({ text: 'GREAT JOB: Bright', delta: 'GREAT JOB: Bright' });
      return {
        text: 'GREAT JOB: Bright idea with the algae lamp.\nTHINK ABOUT: Test it with more users.',
        truncated: false,
      };
    });
    installRuntime({ sample });
    render(<App />);

    const draftBtn = await screen.findByRole('button', { name: 'Draft feedback' });
    expect(draftBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('General Notes'), {
      target: { value: 'Algae lamp prototype, great energy' },
    });
    expect(draftBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(draftBtn);
    });

    expect(sample).toHaveBeenCalledTimes(1);
    expect(sample.mock.calls[0][0]).toContain('Algae lamp prototype, great energy');
    expect(await screen.findByText('Bright idea with the algae lamp.')).toBeInTheDocument();
    expect(screen.getByLabelText('Feedback: Great job...')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Use draft for Great job' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use draft for Think about' }));
    expect(screen.getByLabelText('Feedback: Great job...')).toHaveValue(
      'Bright idea with the algae lamp.'
    );
    expect(screen.getByLabelText('Feedback: Think about...')).toHaveValue(
      'Test it with more users.'
    );
  });

  it('lights up when the runtime is injected after the app mounts', async () => {
    render(<App />);
    expect(screen.queryByText('Draft written feedback with Claude')).not.toBeInTheDocument();
    installRuntime({ sample: vi.fn(), downloads: { save: vi.fn() } });
    expect(await screen.findByText('Draft written feedback with Claude')).toBeInTheDocument();
  });

  it('hides the drafter when Claude access is not granted', async () => {
    const sample = vi.fn(async () => {
      throw { code: 'not_granted', message: 'no' };
    });
    installRuntime({ sample });
    render(<App />);

    fireEvent.change(screen.getByLabelText('General Notes'), { target: { value: 'notes' } });
    const draftBtn = await screen.findByRole('button', { name: 'Draft feedback' });
    await act(async () => {
      fireEvent.click(draftBtn);
    });
    await waitFor(() =>
      expect(screen.queryByText('Draft written feedback with Claude')).not.toBeInTheDocument()
    );
  });

  it('saves exports through the downloads capability', async () => {
    const save = vi.fn(async () => ({ status: 'saved' as const }));
    installRuntime({ downloads: { save } });
    render(<App />);

    await waitFor(() => expect((window as Win).claude!.use).toHaveBeenCalledWith('downloads'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Export Markdown (.md)' }));
    });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ filename: expect.stringMatching(/\.md$/) })
    );
  });

  it('offers clipboard copies when the artifact cannot save files', async () => {
    installRuntime({});
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<App />);

    const copyBtn = await screen.findByRole('button', { name: 'Copy JSON (.json)' });
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Copied JSON notes to the clipboard.')).toBeInTheDocument();
  });
});

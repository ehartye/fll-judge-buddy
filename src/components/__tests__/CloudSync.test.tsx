import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import type { DbQuerySnapshot } from '../../platform/claudeRuntime';
import { STORAGE_KEY, createEmptyTeamRecord } from '../../utils/storage';

type Win = Window & { claude?: { use: (name: string) => Promise<unknown> } };

const UID = 'judge-1';
const PATH = `data/users/${UID}`;

/** In-memory stand-in for the artifact `db` capability (one collection). */
function makeFakeDb() {
  const docs = new Map<string, Record<string, unknown>>();
  const listeners = new Set<(s: DbQuerySnapshot) => void>();
  const set = vi.fn(async (id: string, body: Record<string, unknown>) => {
    docs.set(id, structuredClone(body));
    emit(false);
  });
  const paths: string[] = [];

  function snapshot(fromCache: boolean): DbQuerySnapshot {
    return {
      metadata: { fromCache, hasPendingWrites: false },
      docs: [...docs].map(([id, body]) => ({
        id,
        exists: true,
        data: () => Object.freeze(structuredClone(body)),
        metadata: { fromCache, hasPendingWrites: false },
      })),
    };
  }
  function emit(fromCache: boolean) {
    const snap = snapshot(fromCache);
    listeners.forEach((l) => l(snap));
  }

  const api = {
    collection(path: string) {
      paths.push(path);
      return {
        doc: (id: string) => ({ set: (body: Record<string, unknown>) => set(id, body) }),
        onSnapshot(next: (s: DbQuerySnapshot) => void) {
          listeners.add(next);
          return () => listeners.delete(next);
        },
      };
    },
  };
  return { api, docs, set, emit, paths, listenerCount: () => listeners.size };
}

function install(db: ReturnType<typeof makeFakeDb>) {
  (window as Win).claude = {
    use: async (name: string) =>
      name === 'db' ? db.api : name === 'user' ? { id: async () => UID } : null,
  };
}

async function connected(db: ReturnType<typeof makeFakeDb>) {
  await waitFor(() => expect(db.listenerCount()).toBe(1));
}

describe('account sync through the db capability', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    delete (window as Win).claude;
    vi.restoreAllMocks();
  });

  it('writes nothing on a cached empty view, never uploads the blank starter, and loads stored teams', async () => {
    const db = makeFakeDb();
    install(db);
    render(<App />);
    await connected(db);
    expect(db.paths).toEqual([PATH]);

    act(() => db.emit(true)); // cached and empty: not proof that nothing is stored
    db.docs.set('t-glow', { ...createEmptyTeamRecord({ id: 't-glow', teamName: 'Glow Bots' }) });
    act(() => db.emit(false));

    await waitFor(() => expect(screen.getByLabelText('Team Name')).toHaveValue('Glow Bots'));
    await new Promise((r) => setTimeout(r, 1300));
    expect(db.set).not.toHaveBeenCalled();
    expect(screen.getByTestId('autosave-status')).toHaveTextContent('Saved to your account');
  });

  it('uploads notes made before sign-in, then saves a typing burst as one write', async () => {
    const existing = createEmptyTeamRecord({ id: 't-local', teamName: 'Canopy Crew' });
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, activeTeamId: existing.id, teams: [existing] })
    );
    const db = makeFakeDb();
    install(db);
    render(<App />);
    await connected(db);
    act(() => db.emit(false));

    await waitFor(() => expect(db.set).toHaveBeenCalledTimes(1));
    expect(db.docs.get('t-local')?.teamName).toBe('Canopy Crew');

    const notes = screen.getByLabelText('General Notes');
    for (const value of ['B', 'Br', 'Bri', 'Brig', 'Bright']) {
      fireEvent.change(notes, { target: { value } });
    }
    await waitFor(() => expect(db.set).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect((db.docs.get('t-local')?.sections as { general: string }).general).toBe('Bright');
    await new Promise((r) => setTimeout(r, 1300));
    expect(db.set).toHaveBeenCalledTimes(2);
  });

  it('applies a change from another device without writing it back', async () => {
    const mine = createEmptyTeamRecord({ id: 't-1', teamName: 'Old name' });
    const db = makeFakeDb();
    db.docs.set('t-1', { ...mine });
    install(db);
    render(<App />);
    await connected(db);
    act(() => db.emit(false));
    await waitFor(() => expect(screen.getByLabelText('Team Name')).toHaveValue('Old name'));

    db.docs.set('t-1', { ...mine, teamName: 'New name', updatedAt: new Date(Date.now() + 5000).toISOString() });
    act(() => db.emit(false));
    await waitFor(() => expect(screen.getByLabelText('Team Name')).toHaveValue('New name'));
    await new Promise((r) => setTimeout(r, 1300));
    expect(db.set).not.toHaveBeenCalled();
  });

  it('leaves a tombstone when a team is deleted', async () => {
    const a = createEmptyTeamRecord({ id: 't-a', teamName: 'Alpha' });
    const b = createEmptyTeamRecord({ id: 't-b', teamName: 'Beta' });
    const db = makeFakeDb();
    db.docs.set('t-a', { ...a });
    db.docs.set('t-b', { ...b });
    install(db);
    render(<App />);
    await connected(db);
    act(() => db.emit(false));
    await waitFor(() => expect(screen.getByLabelText('Team Name')).toHaveValue('Alpha'));

    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    const confirm = screen.queryByRole('button', { name: /confirm delete/i });
    if (confirm) fireEvent.click(confirm);

    await waitFor(() => expect(db.docs.get('t-a')?.deleted).toBe(true), { timeout: 3000 });
    expect(screen.getByLabelText('Team Name')).toHaveValue('Beta');
  });
});

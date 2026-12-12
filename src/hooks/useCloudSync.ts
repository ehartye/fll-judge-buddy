import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { errorCode, useCapability, type DbCollectionRef } from '../platform/claudeRuntime';
import type { JudgeBuddyStorageV1 } from '../types/judging';
import {
  mergeRemote,
  parseRemoteDoc,
  planWrites,
  serializeEntry,
  type RemoteEntry,
} from '../utils/cloudMerge';

/**
 * Keeps the judge's teams in their private account store
 * (`data/users/<id>/<teamId>`, readable only by them) when the page runs as a
 * Claude artifact with `db` + `user`. localStorage stays the immediate save
 * and the offline copy; without the store this hook does nothing.
 */

export type CloudStatus =
  | 'local' // no account store in this view: browser storage only
  | 'connecting' // waiting for the first confirmed read
  | 'synced' // every change is in the account
  | 'saving' // changes waiting to be written
  | 'offline' // store not reachable yet; saved on this device
  | 'error'; // store refused writes this visit; saved on this device

export const SAVE_DEBOUNCE_MS = 1000;
export const LOAD_TIMEOUT_MS = 10_000;

const FATAL_CODES = new Set([
  'invalid_argument',
  'revoked',
  'not_granted',
  'capability_disabled',
  'capability_removed',
  'transform_error',
  'quota_exceeded',
]);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useCloudSync(
  state: JudgeBuddyStorageV1,
  setState: Dispatch<SetStateAction<JudgeBuddyStorageV1>>
): CloudStatus {
  const db = useCapability('db');
  const user = useCapability('user');
  const [status, setStatus] = useState<CloudStatus>('local');

  const stateRef = useRef(state);
  stateRef.current = state;
  const collectionRef = useRef<DbCollectionRef | null>(null);
  const lastWritten = useRef(new Map<string, string>());
  const loaded = useRef(false);
  const stopped = useRef(false);
  const flushing = useRef(false);
  const dirty = useRef(false);

  const flush = async () => {
    const col = collectionRef.current;
    if (!col || !loaded.current || stopped.current) return;
    if (flushing.current) {
      dirty.current = true;
      return;
    }
    flushing.current = true;
    try {
      do {
        dirty.current = false;
        const writes = planWrites(stateRef.current, lastWritten.current).filter((e) =>
          isStorableId(idOf(e))
        );
        if (writes.length) setStatus('saving');
        for (const entry of writes) {
          if (stopped.current) return;
          await writeEntry(col, entry);
          lastWritten.current.set(idOf(entry), serializeEntry(entry));
        }
      } while (dirty.current);
      setStatus('synced');
    } catch (err) {
      const code = errorCode(err);
      if (FATAL_CODES.has(code)) {
        stopped.current = true;
        setStatus('error');
      } else {
        // resource_exhausted or a second `unavailable`: wait for the next change.
        setStatus('offline');
      }
    } finally {
      flushing.current = false;
    }
  };

  // Connect once both capabilities have answered.
  useEffect(() => {
    if (db.status === 'pending' || user.status === 'pending') return;
    if (db.status !== 'ready' || user.status !== 'ready') {
      setStatus('local');
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      const uid = await user.api.id().catch(() => null);
      if (cancelled) return;
      if (!uid) {
        setStatus('local');
        return;
      }

      let col: DbCollectionRef;
      try {
        col = db.api.collection(`data/users/${uid}`);
      } catch {
        setStatus('local');
        return;
      }
      collectionRef.current = col;
      setStatus('connecting');
      timer = setTimeout(() => {
        if (!loaded.current && !cancelled) setStatus('offline');
      }, LOAD_TIMEOUT_MS);

      unsubscribe = col.onSnapshot(
        (snap) => {
          if (cancelled) return;
          // Never act on an unconfirmed (cached) view before the first
          // confirmed read: "nothing stored" may just mean "not loaded yet".
          if (!loaded.current && snap.metadata.fromCache) return;

          const remote = new Map<string, RemoteEntry>();
          for (const doc of snap.docs) {
            if (!doc.exists) continue;
            const entry = parseRemoteDoc(doc.id, doc.data());
            if (entry) remote.set(doc.id, entry);
          }

          const known = new Map(lastWritten.current);
          setState((prev) => mergeRemote(prev, remote, known));
          // What the store holds now counts as written, so applying it never
          // echoes back as a write.
          for (const [id, entry] of remote) lastWritten.current.set(id, serializeEntry(entry));

          if (!loaded.current) {
            loaded.current = true;
            clearTimeout(timer);
            // Upload anything only this device had (e.g. notes from before sign-in).
            setTimeout(() => void flush(), 0);
          }
        },
        () => {
          if (cancelled) return;
          clearTimeout(timer);
          stopped.current = true;
          setStatus('error');
        }
      );
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubscribe?.();
      collectionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.status, user.status]);

  // Debounced save after each change.
  useEffect(() => {
    if (!loaded.current || stopped.current || !collectionRef.current) return;
    if (!planWrites(state, lastWritten.current).some((e) => isStorableId(idOf(e)))) return;
    setStatus('saving');
    const t = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return status;
}

/** Document ids allow letters, digits and `_ - . ~ : @ +` (not `.`/`..`). */
function isStorableId(id: string): boolean {
  return /^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(id) && id !== '.' && id !== '..';
}

function idOf(entry: RemoteEntry): string {
  return entry.kind === 'team' ? entry.team.id : entry.tombstone.id;
}

async function writeEntry(col: DbCollectionRef, entry: RemoteEntry): Promise<void> {
  const body = (entry.kind === 'team' ? entry.team : entry.tombstone) as unknown as Record<
    string,
    unknown
  >;
  const ref = col.doc(idOf(entry));
  try {
    await ref.set(body);
  } catch (err) {
    if (errorCode(err) !== 'unavailable') throw err;
    await delay(300 + Math.random() * 700);
    await ref.set(body);
  }
}

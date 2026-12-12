import { useEffect, useState } from 'react';

/**
 * Single entry point for the Claude artifact runtime (`window.claude.use`).
 *
 * When the app is served as a Claude artifact, the platform injects
 * `window.claude` and capabilities resolve asynchronously (or to `null` when
 * this view cannot run them). Everywhere else (local dev, GitHub Pages, tests)
 * `window.claude` is absent and every capability is treated as unavailable.
 */

export interface SampleResult {
  text: string;
  truncated: boolean;
}

export interface SampleError {
  code: string;
  message: string;
  text?: string;
}

export interface SampleOptions {
  onText?: (update: { text: string; delta: string }) => void;
  signal?: AbortSignal;
  modelTier?: 'quick' | 'default' | 'complex';
  cache?: boolean;
}

export type SampleFn = (
  input: string | Array<{ role: 'user' | 'assistant'; content: string }>,
  opts?: SampleOptions
) => Promise<SampleResult>;

export interface DownloadsApi {
  save(request: { filename: string; data: string | Blob }): Promise<{ status: 'saved' | 'delivered' }>;
}

export interface DbSnapshotMetadata {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export interface DbDocSnapshot {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: DbSnapshotMetadata;
}

export interface DbQuerySnapshot {
  docs: DbDocSnapshot[];
  metadata: DbSnapshotMetadata;
}

export interface DbDocRef {
  set(data: Record<string, unknown>): Promise<void>;
}

export interface DbCollectionRef {
  doc(id: string): DbDocRef;
  onSnapshot(
    next: (snap: DbQuerySnapshot) => void,
    error?: (e: { code: string; message: string }) => void
  ): () => void;
}

export interface DbApi {
  collection(path: string): DbCollectionRef;
}

export interface UserApi {
  id(): Promise<string | null>;
}

export interface CapabilityMap {
  sample: SampleFn;
  downloads: DownloadsApi;
  db: DbApi;
  user: UserApi;
}

interface ClaudeRuntime {
  use<K extends keyof CapabilityMap>(name: K): Promise<CapabilityMap[K] | null>;
}

function getRuntime(): ClaudeRuntime | null {
  if (typeof window === 'undefined') return null;
  const runtime = (window as Window & { claude?: ClaudeRuntime }).claude;
  return runtime && typeof runtime.use === 'function' ? runtime : null;
}

const RUNTIME_WAIT_MS = 5_000;
const RUNTIME_POLL_MS = 200;

/** True when the page is running inside the Claude artifact frame. */
export function isArtifactRuntime(): boolean {
  return getRuntime() !== null;
}

export type CapabilityState<T> =
  | { status: 'pending'; api: null }
  | { status: 'ready'; api: T }
  | { status: 'absent'; api: null };

/**
 * Resolve a capability once on mount. `pending` while the runtime answers,
 * `absent` when there is no runtime or the capability resolved `null`.
 */
export function useCapability<K extends keyof CapabilityMap>(
  name: K
): CapabilityState<CapabilityMap[K]> {
  const [state, setState] = useState<CapabilityState<CapabilityMap[K]>>(() =>
    getRuntime() ? { status: 'pending', api: null } : { status: 'absent', api: null }
  );

  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | undefined;

    const resolve = (runtime: ClaudeRuntime) => {
      setState({ status: 'pending', api: null });
      runtime
        .use(name)
        .then((api) => {
          if (cancelled) return;
          setState(api ? { status: 'ready', api } : { status: 'absent', api: null });
        })
        .catch(() => {
          if (!cancelled) setState({ status: 'absent', api: null });
        });
    };

    const runtime = getRuntime();
    if (runtime) {
      resolve(runtime);
    } else {
      // The runtime may be injected after the bundle runs: keep checking
      // briefly before settling on "absent".
      const deadline = Date.now() + RUNTIME_WAIT_MS;
      const check = () => {
        if (cancelled) return;
        const late = getRuntime();
        if (late) {
          resolve(late);
        } else if (Date.now() < deadline) {
          pollTimer = window.setTimeout(check, RUNTIME_POLL_MS);
        }
      };
      pollTimer = window.setTimeout(check, RUNTIME_POLL_MS);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(pollTimer);
    };
  }, [name]);

  return state;
}

export function errorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  if (err instanceof DOMException && err.name === 'AbortError') return 'aborted';
  return 'unknown';
}

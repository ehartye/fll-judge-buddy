import type { JudgeBuddyStorageV1, TeamNotesRecord } from '../types/judging';
import { createEmptyTeamRecord, isTeamRecordNonEmpty, normalizeTeamRecord } from './storage';

/**
 * Pure helpers for syncing teams with the judge's private account store.
 * One stored document per team; a deleted team leaves a tombstone so a stale
 * copy on another device cannot bring it back.
 */

export interface Tombstone {
  id: string;
  deleted: true;
  updatedAt: string;
}

export type RemoteEntry =
  | { kind: 'team'; team: TeamNotesRecord }
  | { kind: 'tombstone'; tombstone: Tombstone };

/** Serialize with sorted keys so equal records always compare equal. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function serializeEntry(entry: RemoteEntry): string {
  return stableStringify(entry.kind === 'team' ? entry.team : entry.tombstone);
}

/** Tombstones serialize with sorted keys, so `deleted` always leads. */
export function isTombstoneBody(serialized: string): boolean {
  return serialized.startsWith('{"deleted":true');
}

export function makeTombstone(id: string, now = new Date()): Tombstone {
  return { id, deleted: true, updatedAt: now.toISOString() };
}

/** Validate a stored document body (untrusted) into a team or tombstone. */
export function parseRemoteDoc(docId: string, body: unknown): RemoteEntry | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const obj = body as Record<string, unknown>;
  if (obj.deleted === true) {
    const updatedAt =
      typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
        ? obj.updatedAt
        : new Date(0).toISOString();
    return { kind: 'tombstone', tombstone: { id: docId, deleted: true, updatedAt } };
  }
  const team = normalizeTeamRecord({ ...obj, id: docId }, new Set());
  return team ? { kind: 'team', team } : null;
}

function entryTime(entry: RemoteEntry): number {
  return Date.parse(entry.kind === 'team' ? entry.team.updatedAt : entry.tombstone.updatedAt);
}

/**
 * Merge stored entries into local state. Newer `updatedAt` wins per team
 * (strictly newer, so echoes of this page's own writes never clobber typing).
 * Blank local teams the store has never seen are dropped when the store
 * already holds teams: they are just a fresh device's starter slot.
 */
export function mergeRemote(
  local: JudgeBuddyStorageV1,
  remote: Map<string, RemoteEntry>,
  lastWritten: ReadonlyMap<string, string> = new Map()
): JudgeBuddyStorageV1 {
  const byId = new Map(local.teams.map((t) => [t.id, t]));
  let changed = false;

  for (const [id, entry] of remote) {
    // Already in step with this document (our own echo, or a team deleted
    // here whose tombstone is not written yet): nothing new to apply.
    if (lastWritten.get(id) === serializeEntry(entry)) continue;
    const mine = byId.get(id);
    const mineTime = mine ? Date.parse(mine.updatedAt) : -Infinity;
    if (entryTime(entry) <= mineTime) continue;
    if (entry.kind === 'tombstone') {
      if (mine) {
        byId.delete(id);
        changed = true;
      }
    } else {
      byId.set(id, entry.team);
      changed = true;
    }
  }

  const remoteHasTeams = [...remote.values()].some((e) => e.kind === 'team');
  if (remoteHasTeams) {
    for (const [id, team] of byId) {
      if (!remote.has(id) && !isTeamRecordNonEmpty(team) && byId.size > 1) {
        byId.delete(id);
        changed = true;
      }
    }
  }

  if (!changed) return local;

  // Keep local order, then append teams that only exist remotely.
  const localOrder = local.teams.map((t) => t.id).filter((id) => byId.has(id));
  const remoteOnly = [...byId.keys()].filter((id) => !localOrder.includes(id));
  let teams = [...localOrder, ...remoteOnly].map((id) => byId.get(id)!);
  if (teams.length === 0) teams = [createEmptyTeamRecord()];

  const activeTeamId = teams.some((t) => t.id === local.activeTeamId)
    ? local.activeTeamId
    : teams[0].id;
  return { version: 1, activeTeamId, teams };
}

/**
 * The writes needed to bring the store in line with local state.
 * A blank team is uploaded only if the store already knows it (it was
 * emptied after being saved); a team removed locally becomes a tombstone.
 */
export function planWrites(
  local: JudgeBuddyStorageV1,
  lastWritten: Map<string, string>
): RemoteEntry[] {
  const writes: RemoteEntry[] = [];
  const localIds = new Set<string>();

  for (const team of local.teams) {
    localIds.add(team.id);
    const known = lastWritten.has(team.id);
    if (!known && !isTeamRecordNonEmpty(team)) continue;
    const entry: RemoteEntry = { kind: 'team', team };
    if (lastWritten.get(team.id) !== serializeEntry(entry)) writes.push(entry);
  }

  for (const [id, body] of lastWritten) {
    if (localIds.has(id)) continue;
    if (isTombstoneBody(body)) continue;
    writes.push({ kind: 'tombstone', tombstone: makeTombstone(id) });
  }

  return writes;
}

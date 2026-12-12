import { describe, expect, it } from 'vitest';
import type { JudgeBuddyStorageV1, TeamNotesRecord } from '../../types/judging';
import {
  makeTombstone,
  mergeRemote,
  parseRemoteDoc,
  planWrites,
  serializeEntry,
  type RemoteEntry,
} from '../cloudMerge';
import { createEmptyTeamRecord } from '../storage';

function team(id: string, name: string, updatedAt: string): TeamNotesRecord {
  return { ...createEmptyTeamRecord({ id, teamName: name }), updatedAt };
}

function stateOf(...teams: TeamNotesRecord[]): JudgeBuddyStorageV1 {
  return { version: 1, activeTeamId: teams[0].id, teams };
}

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-01T11:00:00.000Z';

describe('cloudMerge', () => {
  it('drops the blank starter slot when the account already has teams', () => {
    const starter = createEmptyTeamRecord({ id: 'starter' });
    const remote = new Map<string, RemoteEntry>([
      ['a', { kind: 'team', team: team('a', 'Glow Bots', T1) }],
    ]);
    const merged = mergeRemote(stateOf(starter), remote);
    expect(merged.teams.map((t) => t.id)).toEqual(['a']);
    expect(merged.activeTeamId).toBe('a');
  });

  it('keeps the newer copy of each team and ignores equal timestamps', () => {
    const local = stateOf(team('a', 'Local newer', T2), team('b', 'Local older', T1));
    const remote = new Map<string, RemoteEntry>([
      ['a', { kind: 'team', team: team('a', 'Remote older', T1) }],
      ['b', { kind: 'team', team: team('b', 'Remote newer', T2) }],
    ]);
    const merged = mergeRemote(local, remote);
    expect(merged.teams.map((t) => t.teamName)).toEqual(['Local newer', 'Remote newer']);
    expect(mergeRemote(merged, remote)).toBe(merged);
  });

  it('applies newer tombstones and ignores a document already in step', () => {
    const local = stateOf(team('a', 'Keep', T1), team('b', 'Gone', T1));
    const tomb = { kind: 'tombstone', tombstone: makeTombstone('b', new Date(T2)) } as const;
    expect(mergeRemote(local, new Map([['b', tomb]])).teams.map((t) => t.id)).toEqual(['a']);

    // Deleted here, tombstone not yet written: the old stored copy must not return.
    const afterDelete = stateOf(team('a', 'Keep', T1));
    const stale: RemoteEntry = { kind: 'team', team: team('b', 'Gone', T1) };
    const lastWritten = new Map([['b', serializeEntry(stale)]]);
    expect(mergeRemote(afterDelete, new Map([['b', stale]]), lastWritten)).toBe(afterDelete);
  });

  it('plans uploads for real notes, emptied known teams, and deletions only', () => {
    const blank = createEmptyTeamRecord({ id: 'blank' });
    const filled = team('filled', 'Glow Bots', T1);
    expect(planWrites(stateOf(blank, filled), new Map()).map((e) => e.kind)).toEqual(['team']);

    const known = new Map([
      ['blank', 'older-body'],
      ['removed', serializeEntry({ kind: 'team', team: team('removed', 'x', T1) })],
    ]);
    const writes = planWrites(stateOf(blank), known);
    expect(writes.map((e) => (e.kind === 'team' ? e.team.id : `tomb:${e.tombstone.id}`))).toEqual([
      'blank',
      'tomb:removed',
    ]);

    const settled = new Map(writes.map((e) => [e.kind === 'team' ? e.team.id : e.tombstone.id, serializeEntry(e)]));
    expect(planWrites(stateOf(blank), settled)).toEqual([]);
  });

  it('validates untrusted stored documents', () => {
    expect(parseRemoteDoc('x', null)).toBeNull();
    expect(parseRemoteDoc('x', { deleted: true, updatedAt: T1 })).toEqual({
      kind: 'tombstone',
      tombstone: { id: 'x', deleted: true, updatedAt: T1 },
    });
    const parsed = parseRemoteDoc('x', { teamName: 42, sections: 'nope', updatedAt: T1 });
    expect(parsed?.kind).toBe('team');
    if (parsed?.kind === 'team') {
      expect(parsed.team.id).toBe('x');
      expect(parsed.team.teamName).toBe('');
    }
  });
});

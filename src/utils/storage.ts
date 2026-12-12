import type {
  JudgeBuddyStorageV1,
  OptionalAwardId,
  RubricCriterionRow,
  RubricEntry,
  RubricScoreLevel,
  TeamNotesRecord,
} from '../types/judging';

export const STORAGE_KEY = 'fll-judge-buddy:v1';

const VALID_AWARDS = new Set<OptionalAwardId>(['breakthrough', 'rising-all-star', 'motivate']);
const VALID_SCORES = new Set<RubricScoreLevel>([1, 2, 3, 4]);

function generateId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `team-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyTeamRecord(
  overrides: Partial<Pick<TeamNotesRecord, 'id' | 'teamNumber' | 'teamName' | 'judgingRoom'>> = {}
): TeamNotesRecord {
  return {
    id: overrides.id && overrides.id.trim() ? overrides.id.trim() : generateId(),
    teamNumber: overrides.teamNumber ?? '',
    teamName: overrides.teamName ?? '',
    judgingRoom: overrides.judgingRoom ?? '',
    updatedAt: new Date().toISOString(),
    sections: {
      general: '',
      innovationProject: '',
      robotDesign: '',
      coreValues: '',
      feedbackGreatJob: '',
      feedbackThinkAbout: '',
    },
    rubricScores: {},
    awardNominations: [],
    askedQuestionIds: [],
  };
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeRubricScores(raw: unknown): Record<string, RubricEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, RubricEntry> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object' || Array.isArray(val)) {
      continue;
    }
    const candidate = val as Record<string, unknown>;
    const rawScore = candidate.score;
    const score: RubricScoreLevel | null =
      typeof rawScore === 'number' && VALID_SCORES.has(rawScore as RubricScoreLevel)
        ? (rawScore as RubricScoreLevel)
        : null;
    const exceedsComment = asString(candidate.exceedsComment, '');
    if (score !== null || exceedsComment !== '') {
      result[key] = { score, exceedsComment };
    }
  }
  return result;
}

function normalizeAwards(raw: unknown): OptionalAwardId[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<OptionalAwardId>();
  const out: OptionalAwardId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_AWARDS.has(item as OptionalAwardId)) {
      const award = item as OptionalAwardId;
      if (!seen.has(award)) {
        seen.add(award);
        out.push(award);
      }
    }
  }
  return out;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim() !== '' && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function normalizeTeamRecord(raw: unknown, usedIds: Set<string>): TeamNotesRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  let id = typeof obj.id === 'string' && obj.id.trim() !== '' ? obj.id.trim() : generateId();
  while (usedIds.has(id)) {
    id = generateId();
  }
  usedIds.add(id);

  const rawSections =
    obj.sections && typeof obj.sections === 'object' && !Array.isArray(obj.sections)
      ? (obj.sections as Record<string, unknown>)
      : {};

  const updatedAtRaw = asString(obj.updatedAt, '');
  const updatedAt =
    updatedAtRaw && !Number.isNaN(Date.parse(updatedAtRaw))
      ? updatedAtRaw
      : new Date().toISOString();

  return {
    id,
    teamNumber: asString(obj.teamNumber, ''),
    teamName: asString(obj.teamName, ''),
    judgingRoom: asString(obj.judgingRoom, ''),
    updatedAt,
    sections: {
      general: asString(rawSections.general, ''),
      innovationProject: asString(rawSections.innovationProject, ''),
      robotDesign: asString(rawSections.robotDesign, ''),
      coreValues: asString(rawSections.coreValues, ''),
      feedbackGreatJob: asString(rawSections.feedbackGreatJob, ''),
      feedbackThinkAbout: asString(rawSections.feedbackThinkAbout, ''),
    },
    rubricScores: normalizeRubricScores(obj.rubricScores),
    awardNominations: normalizeAwards(obj.awardNominations),
    askedQuestionIds: normalizeStringArray(obj.askedQuestionIds),
  };
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createFreshStorageState(): JudgeBuddyStorageV1 {
  const initialTeam = createEmptyTeamRecord();
  return {
    version: 1,
    activeTeamId: initialTeam.id,
    teams: [initialTeam],
  };
}

export function loadStorageState(storage?: Storage | null): JudgeBuddyStorageV1 {
  const targetStorage = storage === undefined ? getDefaultStorage() : storage;
  if (!targetStorage) {
    return createFreshStorageState();
  }

  try {
    const raw = targetStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshStorageState();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createFreshStorageState();
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1 || !Array.isArray(obj.teams)) {
      return createFreshStorageState();
    }

    const usedIds = new Set<string>();
    const teams: TeamNotesRecord[] = [];
    for (const rawTeam of obj.teams) {
      const normalized = normalizeTeamRecord(rawTeam, usedIds);
      if (normalized) {
        teams.push(normalized);
      }
    }

    if (teams.length === 0) {
      return createFreshStorageState();
    }

    const requestedActiveId = typeof obj.activeTeamId === 'string' ? obj.activeTeamId : '';
    const activeExists = teams.some((t) => t.id === requestedActiveId);

    return {
      version: 1,
      activeTeamId: activeExists ? requestedActiveId : teams[0].id,
      teams,
    };
  } catch {
    return createFreshStorageState();
  }
}

export function saveStorageState(
  state: JudgeBuddyStorageV1,
  storage?: Storage | null
): { ok: boolean; error?: string } {
  const targetStorage = storage === undefined ? getDefaultStorage() : storage;
  if (!targetStorage) {
    return { ok: false, error: 'Local storage is unavailable in this browser context.' };
  }

  try {
    targetStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Unable to save notes to local storage.';
    return { ok: false, error: message };
  }
}

export function isTeamRecordNonEmpty(team: TeamNotesRecord): boolean {
  if (
    team.teamNumber.trim() !== '' ||
    team.teamName.trim() !== '' ||
    team.judgingRoom.trim() !== ''
  ) {
    return true;
  }

  const sectionValues = Object.values(team.sections);
  if (sectionValues.some((text) => text.trim() !== '')) {
    return true;
  }

  for (const entry of Object.values(team.rubricScores)) {
    if (entry.score !== null || entry.exceedsComment.trim() !== '') {
      return true;
    }
  }

  if (team.awardNominations.length > 0 || team.askedQuestionIds.length > 0) {
    return true;
  }

  return false;
}

export interface RubricAreaSummary {
  pts: number;
  maxPts: number;
  scoredCount: number;
  totalCount: number;
}

export interface RubricTotalsSummary {
  ip: RubricAreaSummary;
  rd: RubricAreaSummary;
  dualCv: RubricAreaSummary;
  missingExceedsCount: number;
  missingExceedsRowIds: string[];
}

export function computeRubricTotals(
  rubricScores: Record<string, RubricEntry>,
  criteria: RubricCriterionRow[]
): RubricTotalsSummary {
  const ip: RubricAreaSummary = { pts: 0, maxPts: 0, scoredCount: 0, totalCount: 0 };
  const rd: RubricAreaSummary = { pts: 0, maxPts: 0, scoredCount: 0, totalCount: 0 };
  const dualCv: RubricAreaSummary = { pts: 0, maxPts: 0, scoredCount: 0, totalCount: 0 };
  const missingExceedsRowIds: string[] = [];

  for (const row of criteria) {
    const entry = rubricScores[row.id];
    const score = entry?.score ?? null;
    const comment = entry?.exceedsComment ?? '';

    const areaBucket = row.area === 'innovation-project' ? ip : rd;
    areaBucket.totalCount += 1;
    areaBucket.maxPts += 4;
    if (score !== null) {
      areaBucket.pts += score;
      areaBucket.scoredCount += 1;
    }

    if (row.dualCoreValues) {
      dualCv.totalCount += 1;
      dualCv.maxPts += 4;
      if (score !== null) {
        dualCv.pts += score;
        dualCv.scoredCount += 1;
      }
    }

    if (score === 4 && comment.trim() === '') {
      missingExceedsRowIds.push(row.id);
    }
  }

  return {
    ip,
    rd,
    dualCv,
    missingExceedsCount: missingExceedsRowIds.length,
    missingExceedsRowIds,
  };
}

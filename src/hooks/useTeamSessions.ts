import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  JudgeBuddyStorageV1,
  OptionalAwardId,
  RubricScoreLevel,
  TeamNotesRecord,
} from '../types/judging';
import { useCloudSync, type CloudStatus } from './useCloudSync';
import {
  createEmptyTeamRecord,
  isTeamRecordNonEmpty,
  loadStorageState,
  saveStorageState,
} from '../utils/storage';

export type TeamMetaField = 'teamNumber' | 'teamName' | 'judgingRoom';
export type TeamNoteSectionKey = keyof TeamNotesRecord['sections'];

export interface TeamSessionsState {
  teams: TeamNotesRecord[];
  activeTeam: TeamNotesRecord;
  activeTeamNonEmpty: boolean;
  storageWarning: string | null;
  lastSavedIso: string | null;
  cloudStatus: CloudStatus;
  selectTeam: (teamId: string) => void;
  createNewTeam: () => void;
  deleteActiveTeam: () => void;
  updateTeamMeta: (field: TeamMetaField, value: string) => void;
  updateNoteSection: (section: TeamNoteSectionKey, value: string) => void;
  setRubricScore: (rowId: string, score: RubricScoreLevel | null) => void;
  setRubricExceedsComment: (rowId: string, comment: string) => void;
  toggleAwardNomination: (awardId: OptionalAwardId) => void;
  toggleAskedQuestion: (questionId: string) => void;
  clearAskedQuestions: () => void;
}

export function useTeamSessions(): TeamSessionsState {
  const [state, setState] = useState<JudgeBuddyStorageV1>(() => loadStorageState());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [lastSavedIso, setLastSavedIso] = useState<string | null>(null);

  useEffect(() => {
    const result = saveStorageState(state);
    if (result.ok) {
      setStorageWarning(null);
      setLastSavedIso(new Date().toISOString());
    } else {
      setStorageWarning(
        result.error ?? 'Unable to persist notes to browser storage. Export your notes to keep a copy.'
      );
    }
  }, [state]);

  const cloudStatus = useCloudSync(state, setState);

  const activeTeam = useMemo(() => {
    return state.teams.find((t) => t.id === state.activeTeamId) ?? state.teams[0];
  }, [state.activeTeamId, state.teams]);

  const updateActiveTeam = useCallback(
    (transform: (team: TeamNotesRecord) => TeamNotesRecord) => {
      setState((prev) => {
        const targetId = prev.teams.some((t) => t.id === prev.activeTeamId)
          ? prev.activeTeamId
          : prev.teams[0].id;
        return {
          ...prev,
          activeTeamId: targetId,
          teams: prev.teams.map((team) =>
            team.id === targetId
              ? {
                  ...transform(team),
                  updatedAt: new Date().toISOString(),
                }
              : team
          ),
        };
      });
    },
    []
  );

  const selectTeam = useCallback((teamId: string) => {
    setState((prev) => {
      if (!prev.teams.some((t) => t.id === teamId)) {
        return prev;
      }
      return {
        ...prev,
        activeTeamId: teamId,
      };
    });
  }, []);

  const createNewTeam = useCallback(() => {
    const fresh = createEmptyTeamRecord();
    setState((prev) => ({
      ...prev,
      activeTeamId: fresh.id,
      teams: [...prev.teams, fresh],
    }));
  }, []);

  const deleteActiveTeam = useCallback(() => {
    setState((prev) => {
      if (prev.teams.length <= 1) {
        const fresh = createEmptyTeamRecord();
        return {
          version: 1,
          activeTeamId: fresh.id,
          teams: [fresh],
        };
      }
      const remaining = prev.teams.filter((t) => t.id !== prev.activeTeamId);
      const nextActive = remaining[0] ?? createEmptyTeamRecord();
      return {
        version: 1,
        activeTeamId: nextActive.id,
        teams: remaining.length > 0 ? remaining : [nextActive],
      };
    });
  }, []);

  const updateTeamMeta = useCallback(
    (field: TeamMetaField, value: string) => {
      updateActiveTeam((team) => ({
        ...team,
        [field]: value,
      }));
    },
    [updateActiveTeam]
  );

  const updateNoteSection = useCallback(
    (section: TeamNoteSectionKey, value: string) => {
      updateActiveTeam((team) => ({
        ...team,
        sections: {
          ...team.sections,
          [section]: value,
        },
      }));
    },
    [updateActiveTeam]
  );

  const setRubricScore = useCallback(
    (rowId: string, score: RubricScoreLevel | null) => {
      updateActiveTeam((team) => {
        const existing = team.rubricScores[rowId] ?? { score: null, exceedsComment: '' };
        const nextEntry = {
          score,
          exceedsComment: existing.exceedsComment,
        };
        const nextScores = { ...team.rubricScores };
        if (nextEntry.score === null && nextEntry.exceedsComment.trim() === '') {
          delete nextScores[rowId];
        } else {
          nextScores[rowId] = nextEntry;
        }
        return {
          ...team,
          rubricScores: nextScores,
        };
      });
    },
    [updateActiveTeam]
  );

  const setRubricExceedsComment = useCallback(
    (rowId: string, comment: string) => {
      updateActiveTeam((team) => {
        const existing = team.rubricScores[rowId] ?? { score: null, exceedsComment: '' };
        const nextEntry = {
          score: existing.score,
          exceedsComment: comment,
        };
        const nextScores = { ...team.rubricScores };
        if (nextEntry.score === null && nextEntry.exceedsComment.trim() === '') {
          delete nextScores[rowId];
        } else {
          nextScores[rowId] = nextEntry;
        }
        return {
          ...team,
          rubricScores: nextScores,
        };
      });
    },
    [updateActiveTeam]
  );

  const toggleAwardNomination = useCallback(
    (awardId: OptionalAwardId) => {
      updateActiveTeam((team) => {
        const exists = team.awardNominations.includes(awardId);
        return {
          ...team,
          awardNominations: exists
            ? team.awardNominations.filter((id) => id !== awardId)
            : [...team.awardNominations, awardId],
        };
      });
    },
    [updateActiveTeam]
  );

  const toggleAskedQuestion = useCallback(
    (questionId: string) => {
      updateActiveTeam((team) => {
        const exists = team.askedQuestionIds.includes(questionId);
        return {
          ...team,
          askedQuestionIds: exists
            ? team.askedQuestionIds.filter((id) => id !== questionId)
            : [...team.askedQuestionIds, questionId],
        };
      });
    },
    [updateActiveTeam]
  );

  const clearAskedQuestions = useCallback(() => {
    updateActiveTeam((team) => ({
      ...team,
      askedQuestionIds: [],
    }));
  }, [updateActiveTeam]);

  const activeTeamNonEmpty = useMemo(() => isTeamRecordNonEmpty(activeTeam), [activeTeam]);

  return {
    teams: state.teams,
    activeTeam,
    activeTeamNonEmpty,
    storageWarning,
    lastSavedIso,
    cloudStatus,
    selectTeam,
    createNewTeam,
    deleteActiveTeam,
    updateTeamMeta,
    updateNoteSection,
    setRubricScore,
    setRubricExceedsComment,
    toggleAwardNomination,
    toggleAskedQuestion,
    clearAskedQuestions,
  };
}

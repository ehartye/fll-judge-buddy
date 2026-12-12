export type PhaseId =
  | 'welcome'
  | 'ip-presentation'
  | 'ip-qa'
  | 'rd-explanation'
  | 'rd-qa'
  | 'feedback'
  | 'deliberation';

export interface JudgingPhase {
  id: PhaseId;
  shortLabel: string;
  label: string;
  durationSeconds: number;
  teamPresent: boolean;
  cue: string;
}

export type JudgingArea = 'core-values' | 'innovation-project' | 'robot-design';

export type RubricArea = 'innovation-project' | 'robot-design';

export type RubricStrand = 'IDENTIFY' | 'DESIGN' | 'CREATE' | 'ITERATE' | 'COMMUNICATE';

export type RubricScoreLevel = 1 | 2 | 3 | 4;

export interface RubricCriterionRow {
  id: string;
  area: RubricArea;
  strand: RubricStrand;
  strandDescription: string;
  dualCoreValues: boolean;
  descriptors: {
    1: string; // Beginning
    2: string; // Developing
    3: string; // Accomplished
    // 4 = Exceeds (comment required)
  };
}

export interface SeedQuestion {
  id: string;
  phase: 'welcome' | 'ip-qa' | 'rd-qa' | 'feedback';
  area: JudgingArea;
  strand:
    | 'ICEBREAKER'
    | 'IDENTIFY'
    | 'DESIGN'
    | 'CREATE'
    | 'ITERATE'
    | 'COMMUNICATE'
    | 'FOLLOW_UP'
    | 'ALL_CORE_VALUES';
  coreValueTag:
    | 'Discovery'
    | 'Teamwork'
    | 'Innovation'
    | 'Impact'
    | 'Fun'
    | 'Inclusion'
    | 'All Core Values'
    | null;
  text: string;
}

export interface VerbalFeedbackStem {
  id: string;
  tone: 'positive' | 'constructive';
  label: string;
  stem: string;
}

export type OptionalAwardId = 'breakthrough' | 'rising-all-star' | 'motivate';

export interface OptionalAwardInfo {
  id: OptionalAwardId;
  name: string;
  description: string;
}

export interface CoreValuePillar {
  name: 'Discovery' | 'Innovation' | 'Impact' | 'Inclusion' | 'Teamwork' | 'Fun';
  summary: string;
}

export interface SeasonSource {
  id: string;
  title: string;
  documentDetails: string;
  url: string;
  category: 'challenge-official' | 'season-hub' | 'future-edition-ref';
  verifiedDate: string;
}

export interface JudgingFlowSummary {
  teamSessionMinutes: number;
  deliberationMinutes: number;
  totalMinutes: number;
  championsFormula: string;
  coreValuesComposition: string;
  robotGameGraciousProfessionalismNote: string;
}

export interface ProjectSpark {
  layer: string;
  focus: string;
}

export interface SeasonOverview {
  umbrellaSeason: string;
  challengeName: string;
  innovationProjectPrompt: string;
  projectSparks: ProjectSpark[];
  judgingFlowSummary: JudgingFlowSummary;
  futureEditionNote: string;
}

export interface RubricEntry {
  score: RubricScoreLevel | null;
  exceedsComment: string;
}

export interface TeamNotesRecord {
  id: string;
  teamNumber: string;
  teamName: string;
  judgingRoom: string;
  updatedAt: string; // ISO timestamp
  sections: {
    general: string;
    innovationProject: string;
    robotDesign: string;
    coreValues: string;
    feedbackGreatJob: string;
    feedbackThinkAbout: string;
  };
  rubricScores: Record<string, RubricEntry>;
  awardNominations: OptionalAwardId[];
  askedQuestionIds: string[];
}

export interface JudgeBuddyStorageV1 {
  version: 1;
  activeTeamId: string;
  teams: TeamNotesRecord[];
}

export interface UserAuth {
  buque: string;
  famss: string;
  isGuest?: boolean;
}

export type SwipeVote = 'like' | 'dislike' | 'superlike';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type PhaseId = 'phase1' | 'phase2';

export type WorkflowActivePhase = 'phase1' | 'phase2' | 'bilan';

export type LockableStepId =
  | 'survey'
  | 'swipe'
  | 'post_swipe_survey'
  | 'tinder'
  | 'selector'
  | 'post_3d_survey';

export interface PhaseConfig {
  label: string;
  enabled: boolean;
  locked: boolean;
}

export interface WorkflowConfig {
  activePhase: WorkflowActivePhase;
  phases: {
    phase1: PhaseConfig;
    phase2: PhaseConfig;
  };
  defaultBilan: PhaseId;
  stepLocks?: Partial<Record<LockableStepId, boolean>>;
  guestModeEnabled?: boolean;
}

export type AppStep =
  | 'survey'
  | 'swipe'
  | 'post_swipe_survey'
  | 'tinder'
  | 'selector'
  | 'post_3d_survey'
  | 'stats_vote'
  | 'stats_survey';

// --- Phase 1: Sondage initial (Verrouillé / Lecture seule) ---

export interface SurveyOption {
  value: string;
  label: string;
  hint?: string;
  description?: string;
}

export interface SurveyQuestion {
  id: string;
  title: string;
  subtitle?: string;
  type: 'single_choice' | 'multiple_choice' | 'text';
  options?: SurveyOption[];
  required?: boolean;
  maxSelect?: number;
  placeholder?: string;
  phase?: 'initial' | 'post_swipe' | 'post_3d';
}

export interface InspirationPhoto {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
  fallbackGradient?: string;
  description: string;
  tags: string[];
}

export interface SurveyConfig {
  project: {
    title: string;
    subtitle: string;
    promo: string;
    targetAudience: number;
    description: string;
    swipeBatchSize?: number;
  };
  swipeBatchSize?: number;
  settings?: {
    swipeBatchSize?: number;
  };
  phase1Locked?: boolean;
  workflow?: WorkflowConfig;
  questions: SurveyQuestion[];
  photos: InspirationPhoto[];
}

export interface SuperlikeDetails {
  element: string;
  reason: string;
}

export interface Phase1Stats {
  totalResponses: number;
  targetAudience: number;
  completionRate: number;
  questionStats: Record<string, Record<string, number>>;
  photoStats: Record<string, { like: number; superlike: number; dislike: number; score: number }>;
  respondents: Array<{
    buque: string;
    famss: string;
    updatedAt: string;
    hasAnswers: boolean;
    hasSwipes: boolean;
  }>;
  textResponses?: Record<string, Array<{ buque: string; famss: string; text: string }>>;
  superlikeHighlights?: Array<{
    buque: string;
    famss: string;
    photoId: string;
    element: string;
    reason: string;
  }>;
}

// --- Phase 2: Premier Vote & Sélectionneur 3D ---

export interface SuperlikeNote {
  comment: string;
  updatedAt: string;
}

export interface PropositionItem {
  id: string;
  name: string;
  filename: string;
  url: string;
}

export type PartCategory = 'anneau' | 'tige' | 'panneton';

export interface SelectorPartItem {
  id: string;
  name: string;
  filename: string;
  category: PartCategory;
  format: 'glb' | 'gltf' | 'obj' | 'stl';
  url: string;
}

export interface WoodTextureItem {
  id: string;
  name: string;
  filename: string;
  url: string;
  previewColor: string;
}

export interface CatalogData {
  propositions: PropositionItem[];
  selectionneur: {
    anneau: SelectorPartItem[];
    tige: SelectorPartItem[];
    panneton: SelectorPartItem[];
  };
  textures: WoodTextureItem[];
  totalPromoTarget: number;
}

export type WoodMode = 'uniform' | 'per_part';

export interface SavedBuild {
  id: string;
  name: string;
  anneau: string;
  tige: string;
  panneton: string;
  woodMode: WoodMode;
  woods: {
    uniform?: string;
    anneau?: string;
    tige?: string;
    panneton?: string;
  };
  comment?: string;
  updatedAt: string;
}

export type BuildDraft = Omit<SavedBuild, 'id' | 'name' | 'updatedAt'>;

export interface PropositionStat {
  id: string;
  name: string;
  url: string;
  likes: number;
  superlikes: number;
  dislikes: number;
  totalVotes: number;
  score: number;
  approvalRate: number;
  notes: Array<{ buque: string; famss: string; comment: string }>;
}

export interface PartStat {
  id: string;
  name: string;
  count: number;
  percentage: number;
}

export interface ComboStat {
  key: string;
  anneauId: string;
  tigeId: string;
  pannetonId: string;
  woodMode: WoodMode;
  woods: SavedBuild['woods'];
  anneauName: string;
  tigeName: string;
  pannetonName: string;
  woodSummary: string;
  count: number;
  voters: string[];
}

export interface Phase2Stats {
  totalResponses: number;
  totalPromoTarget: number;
  totalBuildsSaved: number;
  propositionRanking: PropositionStat[];
  partStats: {
    anneau: PartStat[];
    tige: PartStat[];
    panneton: PartStat[];
    textures: PartStat[];
  };
  topCombos: ComboStat[];
  questionStats?: Record<string, Record<string, number>>;
  textResponses?: Record<string, Array<{ buque: string; famss: string; text: string }>>;
  respondents?: Array<{
    buque: string;
    famss: string;
    voteUpdatedAt: string;
    swipesCount: number;
    buildsCount: number;
  }>;
}

// --- Unified User Response Record ---

export interface UserResponseData {
  buque: string;
  famss: string;
  // Phase 1 (read-only)
  answers?: Record<string, string | string[]>;
  swipes?: Record<string, SwipeVote>;
  superlikeNotes?: Record<string, SuperlikeDetails>;
  submittedAt?: string;
  updatedAt?: string;
  // Phase 2
  voteSwipes?: Record<string, SwipeVote>;
  voteSuperlikeNotes?: Record<string, SuperlikeNote>;
  builds?: SavedBuild[];
  voteAnswers?: Record<string, string | string[]>;
  voteSubmittedAt?: string;
  voteUpdatedAt?: string;
}

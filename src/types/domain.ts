export type AppMode = 'normal' | 'ujian' | 'sakit' | 'libur';
export type PaceMode = 'steady' | 'aggressive';
export type PplDayKey = 'push' | 'pull' | 'legs';
export type SetType = 'warmup' | 'top' | 'backoff' | 'straight' | 'drop';
export type PortionMultiplier = 0.5 | 1 | 1.5 | 2;
export type SportCategory =
  | 'lari'
  | 'basket'
  | 'futsal'
  | 'badminton'
  | 'sepeda'
  | 'renang'
  | 'jalan'
  | 'custom';
export type ActivityIntensity = 'santai' | 'sedang' | 'berat';

export interface ActivityLog extends BaseEntity {
  date: string; // YYYY-MM-DD (logical day)
  loggedAt: number;
  category: SportCategory;
  name: string; // e.g. "Lari", "Basket", or custom name
  durationMin: number;
  distanceKm?: number;
  intensity: ActivityIntensity;
  notes?: string;
}

export interface BaseEntity {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Profile extends BaseEntity {
  heightCm: number;
  birthYear: number;
  startWeightKg: number;
  targetWeightKg: number;
  milestones: number[];
  pace: PaceMode;
  kcalMin: number;
  kcalMax: number;
  proteinTargetG: number;
  sleepStartTime: string; // "03:00"
  wakeStartTime: string; // "09:00"
  sleepTargetTime: string; // "00:00"
  wakeTargetTime: string; // "07:00"
  sleepCampaignStartDate: string; // YYYY-MM-DD
  mode: AppMode;
  dayBoundaryHour: number; // default 4 (04:00)
  weeklyGymTarget: number; // 2..6, default 3
  geminiApiKey: string;
  onboardingDone: boolean;
}

export interface WeightEntry extends BaseEntity {
  date: string; // YYYY-MM-DD (logical day)
  kg: number;
  loggedAt: number;
}

export interface FoodItem extends BaseEntity {
  name: string;
  place: string;
  kcalMin: number;
  kcalMax: number;
  proteinG: number;
  defaultPortion: PortionMultiplier;
  source: 'ai' | 'manual' | 'seed';
  useCount: number;
}

export interface TemplateItem {
  foodId?: string;
  name: string;
  kcalMin: number;
  kcalMax: number;
  proteinG: number;
  portion: PortionMultiplier;
}

export interface MealTemplate extends BaseEntity {
  name: string;
  place: string;
  items: TemplateItem[];
  lastUsedAt: number;
}

export interface MealLogItem {
  name: string;
  kcalMin: number; // already scaled by portion
  kcalMax: number;
  proteinG: number;
  portion: PortionMultiplier;
  baseKcalMin: number;
  baseKcalMax: number;
  baseProteinG: number;
}

export interface MealLog extends BaseEntity {
  date: string; // YYYY-MM-DD (logical day)
  loggedAt: number;
  items: MealLogItem[];
  rawText: string;
  status: 'ok' | 'pending_ai';
  source: 'template' | 'ai' | 'manual';
  templateName?: string;
}

export interface Exercise extends BaseEntity {
  name: string;
  muscle: string;
  kind: 'compound' | 'isolation';
  isMainLift: boolean;
  repMin: number;
  repMax: number;
  defaultWorkingSets: number;
  allowDropSet: boolean;
  optional?: boolean;
  dayKey: PplDayKey;
  sortOrder: number;
  alternateGroup?: 'legs_hinge'; // Deadlift vs RDL
}

export interface ProgramState extends BaseEntity {
  nextDayIndex: number; // 0 = push, 1 = pull, 2 = legs
  legsUseRdlNext: boolean; // alternates Deadlift / RDL per Legs session
}

export interface DropEntry {
  weightKg: number;
  reps: number;
}

export interface WorkoutSet {
  id: string;
  exerciseId: string;
  exerciseName: string;
  setType: SetType;
  weightKg: number;
  reps: number;
  drops?: DropEntry[];
  completedAt: number;
  e1rm?: number;
  isPR?: boolean;
}

export interface WorkoutSession extends BaseEntity {
  date: string; // YYYY-MM-DD (logical day)
  dayKey: PplDayKey;
  startedAt: number;
  finishedAt: number | null;
  sets: WorkoutSet[];
  usedRdl?: boolean;
  customExerciseIds?: string[]; // exercises added or swapped into this session
  exerciseNotes?: Record<string, string>; // e.g. "kursi lubang 3"
}

export interface SleepLog extends BaseEntity {
  date: string; // YYYY-MM-DD (wake date)
  bedTime: string; // HH:mm
  wakeTime: string; // HH:mm
  durationMin: number;
}

export type CommitmentKey = 'gym' | 'protein' | 'sleep' | 'weigh' | 'meals';

export interface WeeklyCommitment {
  key: CommitmentKey;
  label: string;
  target: number;
  unit: string;
}

export interface WeekRecord extends BaseEntity {
  weekStart: string; // YYYY-MM-DD (Monday)
  commitments: WeeklyCommitment[];
  dailyModes: Record<string, AppMode>;
  upgradePromptDismissed?: boolean;
}

export type XpEventType =
  | 'workout'
  | 'pr'
  | 'meal'
  | 'protein'
  | 'kcal'
  | 'weigh'
  | 'sleep'
  | 'weekly_commitments'
  | 'comeback';

export interface XpEvent extends BaseEntity {
  date: string;
  type: XpEventType;
  amount: number;
  ref: string;
  uniqueKey: string;
}

export interface MetaRecord {
  key: string;
  value: string;
  updatedAt: number;
}

export interface DailyQuest {
  id: string;
  key: 'weigh' | 'protein' | 'meals' | 'sleep' | 'comeback';
  title: string;
  progressText?: string;
  completed: boolean;
  xp: number;
  isComeback?: boolean;
}

export interface LevelProgress {
  level: number;
  totalXp: number;
  xpInLevel: number;
  xpForNext: number;
  percent: number;
}

export interface TrendPoint {
  date: string;
  rawKg: number;
  trendKg: number;
}

export interface StatsSummary {
  strength: {
    scoreKg: number; // sum of latest main lift e1RMs
    mainLiftsCount: number;
    delta14d: number | null;
    lifts: { exerciseId: string; name: string; e1rm: number; prevE1rm: number | null }[];
  };
  vitality: {
    percent: number; // 0..100
    daysHit: number;
    windowDays: number;
    delta14d: number | null;
  };
  recovery: {
    percent: number; // 0..100
    avgDurationMin: number;
    loggedDays: number;
    delta14d: number | null;
  };
  discipline: {
    percent: number; // 0..100
    metCount: number;
    totalCount: number;
    delta14d: number | null;
  };
}

export interface DayConsistency {
  date: string;
  dayLabel: string; // Sen..Min
  completed: number;
  total: number;
  ratio: number; // 0..1
  isFuture: boolean;
  mode: AppMode;
  quests: DailyQuest[];
}

export interface WeeklyConsistencyPoint {
  weekStart: string;
  label: string;
  percent: number;
  workoutsDone: number;
  workoutTarget: number;
}

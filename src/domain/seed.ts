import type {
  Exercise,
  FoodItem,
  MealTemplate,
  Profile,
  ProgramState,
  WeeklyCommitment,
} from '../types/domain';
import { getLogicalDate } from './dates';

export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createDefaultProfile(today: string = getLogicalDate()): Profile {
  return {
    id: 'default-profile',
    heightCm: 165,
    birthYear: 2007,
    startWeightKg: 70,
    targetWeightKg: 60,
    milestones: [67, 64, 60],
    pace: 'steady',
    kcalMin: 1800,
    kcalMax: 2000,
    proteinTargetG: 120,
    sleepStartTime: '03:00',
    wakeStartTime: '09:00',
    sleepTargetTime: '00:00',
    wakeTargetTime: '07:00',
    sleepCampaignStartDate: today,
    mode: 'normal',
    dayBoundaryHour: 4,
    weeklyGymTarget: 3,
    geminiApiKey: '',
    onboardingDone: false,
    updatedAt: Date.now(),
    deletedAt: null,
  };
}

export function createDefaultProgramState(): ProgramState {
  return {
    id: 'default-program',
    nextDayIndex: 0, // Push -> Pull -> Legs
    legsUseRdlNext: false, // First Legs = Deadlift, then alternates RDL
    updatedAt: Date.now(),
    deletedAt: null,
  };
}

/**
 * Revised PPL program from Product Spec v0.1
 */
export function createSeedExercises(): Exercise[] {
  const now = Date.now();
  const list: Omit<Exercise, 'updatedAt' | 'deletedAt'>[] = [
    // PUSH
    {
      id: 'ex-incline-bench',
      name: 'Incline Bench Press',
      muscle: 'Upper Chest',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 3, // top set + 2 back-off
      allowDropSet: false,
      dayKey: 'push',
      sortOrder: 1,
    },
    {
      id: 'ex-shoulder-press',
      name: 'Shoulder Press',
      muscle: 'Front Delt',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 2, // top set + 1 back-off
      allowDropSet: false,
      dayKey: 'push',
      sortOrder: 2,
    },
    {
      id: 'ex-dips',
      name: 'Dips',
      muscle: 'Chest / Triceps',
      kind: 'compound',
      isMainLift: false,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 2,
      allowDropSet: false,
      dayKey: 'push',
      sortOrder: 3,
    },
    {
      id: 'ex-lateral-raise',
      name: 'Lateral Raise',
      muscle: 'Side Delt',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'push',
      sortOrder: 4,
    },
    {
      id: 'ex-chest-fly',
      name: 'Chest Fly',
      muscle: 'Chest',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'push',
      sortOrder: 5,
    },
    {
      id: 'ex-tricep-pushdown',
      name: 'Tricep Pushdown',
      muscle: 'Triceps',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'push',
      sortOrder: 6,
    },

    // PULL
    {
      id: 'ex-pullup',
      name: 'Pull-up',
      muscle: 'Lats / Upper Back',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 3,
      allowDropSet: false,
      dayKey: 'pull',
      sortOrder: 1,
    },
    {
      id: 'ex-barbell-row',
      name: 'Barbell Row',
      muscle: 'Mid Back',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 3,
      allowDropSet: false,
      dayKey: 'pull',
      sortOrder: 2,
    },
    {
      id: 'ex-face-pull',
      name: 'Face Pull',
      muscle: 'Rear Delt',
      kind: 'isolation',
      isMainLift: false,
      repMin: 12,
      repMax: 15,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'pull',
      sortOrder: 3,
    },
    {
      id: 'ex-bicep-curl',
      name: 'Bicep Curl',
      muscle: 'Biceps',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'pull',
      sortOrder: 4,
    },
    {
      id: 'ex-shrug',
      name: 'Shrug',
      muscle: 'Traps',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      optional: true,
      dayKey: 'pull',
      sortOrder: 5,
    },
    {
      id: 'ex-forearm-curl',
      name: 'Forearm Curl',
      muscle: 'Forearms',
      kind: 'isolation',
      isMainLift: false,
      repMin: 8,
      repMax: 12,
      defaultWorkingSets: 2,
      allowDropSet: true,
      optional: true,
      dayKey: 'pull',
      sortOrder: 6,
    },

    // LEGS
    {
      id: 'ex-squat',
      name: 'Squat',
      muscle: 'Quads / Glutes',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 3,
      allowDropSet: false,
      dayKey: 'legs',
      sortOrder: 1,
    },
    {
      id: 'ex-deadlift',
      name: 'Deadlift',
      muscle: 'Posterior Chain',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 2,
      allowDropSet: false,
      dayKey: 'legs',
      sortOrder: 2,
      alternateGroup: 'legs_hinge',
    },
    {
      id: 'ex-rdl',
      name: 'Romanian Deadlift (RDL)',
      muscle: 'Hamstrings / Glutes',
      kind: 'compound',
      isMainLift: true,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 2,
      allowDropSet: false,
      dayKey: 'legs',
      sortOrder: 2,
      alternateGroup: 'legs_hinge',
    },
    {
      id: 'ex-bss',
      name: 'Bulgarian Split Squat',
      muscle: 'Quads / Glutes',
      kind: 'compound',
      isMainLift: false,
      repMin: 6,
      repMax: 8,
      defaultWorkingSets: 2,
      allowDropSet: false,
      dayKey: 'legs',
      sortOrder: 3,
    },
    {
      id: 'ex-leg-press',
      name: 'Leg Press',
      muscle: 'Quads',
      kind: 'isolation',
      isMainLift: false,
      repMin: 10,
      repMax: 15,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'legs',
      sortOrder: 4,
    },
    {
      id: 'ex-calf-raise',
      name: 'Calf Raise',
      muscle: 'Calves',
      kind: 'isolation',
      isMainLift: false,
      repMin: 10,
      repMax: 20,
      defaultWorkingSets: 2,
      allowDropSet: true,
      dayKey: 'legs',
      sortOrder: 5,
    },
  ];

  return list.map((ex) => ({ ...ex, updatedAt: now, deletedAt: null }));
}

/**
 * Starter Indonesian Warteg / Anak Kos food catalog
 */
export function createSeedFoods(): FoodItem[] {
  const now = Date.now();
  const list: Omit<FoodItem, 'updatedAt' | 'deletedAt'>[] = [
    { id: 'food-nasi', name: 'Nasi putih (1 porsi warteg)', place: 'Warteg', kcalMin: 230, kcalMax: 280, proteinG: 5, defaultPortion: 1, source: 'seed', useCount: 5 },
    { id: 'food-dada-bakar', name: 'Ayam dada bakar / panggang', place: 'Warteg', kcalMin: 200, kcalMax: 260, proteinG: 32, defaultPortion: 1, source: 'seed', useCount: 5 },
    { id: 'food-ayam-goreng', name: 'Ayam goreng dada/paha', place: 'Warteg', kcalMin: 260, kcalMax: 340, proteinG: 28, defaultPortion: 1, source: 'seed', useCount: 4 },
    { id: 'food-telur-dadar', name: 'Telur dadar warteg', place: 'Warteg', kcalMin: 140, kcalMax: 190, proteinG: 8, defaultPortion: 1, source: 'seed', useCount: 4 },
    { id: 'food-telur-rebus', name: 'Telur rebus (2 butir)', place: 'Kos', kcalMin: 140, kcalMax: 160, proteinG: 12, defaultPortion: 1, source: 'seed', useCount: 4 },
    { id: 'food-tempe-orek', name: 'Tempe orek (1 sendok sayur)', place: 'Warteg', kcalMin: 130, kcalMax: 180, proteinG: 9, defaultPortion: 1, source: 'seed', useCount: 3 },
    { id: 'food-tahu-bacem', name: 'Tahu goreng / bacem (2 potong)', place: 'Warteg', kcalMin: 110, kcalMax: 160, proteinG: 10, defaultPortion: 1, source: 'seed', useCount: 3 },
    { id: 'food-sayur-sop', name: 'Sayur sop / tumis kangkung', place: 'Warteg', kcalMin: 50, kcalMax: 90, proteinG: 2, defaultPortion: 1, source: 'seed', useCount: 3 },
    { id: 'food-tongkol', name: 'Ikan tongkol balado', place: 'Warteg', kcalMin: 160, kcalMax: 220, proteinG: 24, defaultPortion: 1, source: 'seed', useCount: 2 },
    { id: 'food-whey', name: 'Whey protein (1 scoop)', place: 'Kos', kcalMin: 110, kcalMax: 130, proteinG: 24, defaultPortion: 1, source: 'seed', useCount: 4 },
    { id: 'food-susu-lowfat', name: 'Susu low-fat 250 ml', place: 'Minimarket', kcalMin: 110, kcalMax: 130, proteinG: 9, defaultPortion: 1, source: 'seed', useCount: 2 },
    { id: 'food-indomie', name: 'Indomie goreng + telur', place: 'Kos', kcalMin: 460, kcalMax: 520, proteinG: 15, defaultPortion: 1, source: 'seed', useCount: 1 },
  ];
  return list.map((f) => ({ ...f, updatedAt: now, deletedAt: null }));
}

/**
 * Editable starter warteg meal templates (spec: "Contoh menu warteg yang bisa diedit, bukan layar kosong")
 */
export function createSeedTemplates(): MealTemplate[] {
  const now = Date.now();
  return [
    {
      id: 'tpl-warteg-cutting',
      name: 'Piring Cutting Warteg',
      place: 'Warteg',
      lastUsedAt: now - 3600_000,
      updatedAt: now,
      deletedAt: null,
      items: [
        { foodId: 'food-nasi', name: 'Nasi putih', kcalMin: 230, kcalMax: 280, proteinG: 5, portion: 0.5 },
        { foodId: 'food-dada-bakar', name: 'Ayam dada bakar', kcalMin: 200, kcalMax: 260, proteinG: 32, portion: 1 },
        { foodId: 'food-tempe-orek', name: 'Tempe orek', kcalMin: 130, kcalMax: 180, proteinG: 9, portion: 1 },
        { foodId: 'food-sayur-sop', name: 'Sayur tumis', kcalMin: 50, kcalMax: 90, proteinG: 2, portion: 1 },
      ],
    },
    {
      id: 'tpl-warteg-double-protein',
      name: 'Warteg Double Protein',
      place: 'Warteg',
      lastUsedAt: now - 7200_000,
      updatedAt: now,
      deletedAt: null,
      items: [
        { foodId: 'food-nasi', name: 'Nasi putih', kcalMin: 230, kcalMax: 280, proteinG: 5, portion: 1 },
        { foodId: 'food-ayam-goreng', name: 'Ayam goreng', kcalMin: 260, kcalMax: 340, proteinG: 28, portion: 1 },
        { foodId: 'food-telur-dadar', name: 'Telur dadar', kcalMin: 140, kcalMax: 190, proteinG: 8, portion: 1 },
        { foodId: 'food-tahu-bacem', name: 'Tahu 2 potong', kcalMin: 110, kcalMax: 160, proteinG: 10, portion: 1 },
      ],
    },
    {
      id: 'tpl-sarapan-kos',
      name: 'Sarapan Cepat Kos',
      place: 'Kos',
      lastUsedAt: now - 10800_000,
      updatedAt: now,
      deletedAt: null,
      items: [
        { foodId: 'food-telur-rebus', name: 'Telur rebus (2 butir)', kcalMin: 140, kcalMax: 160, proteinG: 12, portion: 1 },
        { foodId: 'food-whey', name: 'Whey protein (1 scoop)', kcalMin: 110, kcalMax: 130, proteinG: 24, portion: 1 },
      ],
    },
  ];
}

export function getPresetCommitments(gymTarget = 3): WeeklyCommitment[] {
  return [
    { key: 'gym', label: `Gym ${gymTarget}× minggu ini`, target: gymTarget, unit: 'sesi' },
    { key: 'protein', label: 'Protein tercapai 5 hari', target: 5, unit: 'hari' },
    { key: 'sleep', label: 'Tidur di window 5 hari', target: 5, unit: 'hari' },
    { key: 'weigh', label: 'Timbang pagi 5 hari', target: 5, unit: 'hari' },
    { key: 'meals', label: 'Catat semua makan 5 hari', target: 5, unit: 'hari' },
  ];
}

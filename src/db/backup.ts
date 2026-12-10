import { z } from 'zod';
import { CURRENT_SCHEMA_VERSION, RebuildDatabase, db } from './database';

const baseEntitySchema = z.object({
  id: z.string(),
  updatedAt: z.number(),
  deletedAt: z.number().nullable(),
});

const profileSchema = baseEntitySchema.extend({
  heightCm: z.number(),
  birthYear: z.number(),
  startWeightKg: z.number(),
  targetWeightKg: z.number(),
  milestones: z.array(z.number()),
  pace: z.enum(['steady', 'aggressive']),
  kcalMin: z.number(),
  kcalMax: z.number(),
  proteinTargetG: z.number(),
  sleepStartTime: z.string(),
  wakeStartTime: z.string(),
  sleepTargetTime: z.string(),
  wakeTargetTime: z.string(),
  sleepCampaignStartDate: z.string(),
  mode: z.enum(['normal', 'ujian', 'sakit', 'libur']),
  dayBoundaryHour: z.number(),
  weeklyGymTarget: z.number(),
  geminiApiKey: z.string(),
  onboardingDone: z.boolean(),
});

const weightSchema = baseEntitySchema.extend({
  date: z.string(),
  kg: z.number(),
  loggedAt: z.number(),
});

const portionSchema = z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]);

const foodSchema = baseEntitySchema.extend({
  name: z.string(),
  place: z.string(),
  kcalMin: z.number(),
  kcalMax: z.number(),
  proteinG: z.number(),
  defaultPortion: portionSchema,
  source: z.enum(['ai', 'manual', 'seed']),
  useCount: z.number(),
});

const templateItemSchema = z.object({
  foodId: z.string().optional(),
  name: z.string(),
  kcalMin: z.number(),
  kcalMax: z.number(),
  proteinG: z.number(),
  portion: portionSchema,
});

const templateSchema = baseEntitySchema.extend({
  name: z.string(),
  place: z.string(),
  items: z.array(templateItemSchema),
  lastUsedAt: z.number(),
});

const mealItemSchema = z.object({
  name: z.string(),
  kcalMin: z.number(),
  kcalMax: z.number(),
  proteinG: z.number(),
  portion: portionSchema,
  baseKcalMin: z.number(),
  baseKcalMax: z.number(),
  baseProteinG: z.number(),
});

const mealSchema = baseEntitySchema.extend({
  date: z.string(),
  loggedAt: z.number(),
  items: z.array(mealItemSchema),
  rawText: z.string(),
  status: z.enum(['ok', 'pending_ai']),
  source: z.enum(['template', 'ai', 'manual']),
  templateName: z.string().optional(),
});

const exerciseSchema = baseEntitySchema.extend({
  name: z.string(),
  muscle: z.string(),
  kind: z.enum(['compound', 'isolation']),
  isMainLift: z.boolean(),
  repMin: z.number(),
  repMax: z.number(),
  defaultWorkingSets: z.number(),
  allowDropSet: z.boolean(),
  optional: z.boolean().optional(),
  dayKey: z.enum(['push', 'pull', 'legs']),
  sortOrder: z.number(),
  alternateGroup: z.literal('legs_hinge').optional(),
});

const programSchema = baseEntitySchema.extend({
  nextDayIndex: z.number(),
  legsUseRdlNext: z.boolean(),
});

const workoutSetSchema = z.object({
  id: z.string(),
  exerciseId: z.string(),
  exerciseName: z.string(),
  setType: z.enum(['warmup', 'top', 'backoff', 'straight', 'drop']),
  weightKg: z.number(),
  reps: z.number(),
  drops: z.array(z.object({ weightKg: z.number(), reps: z.number() })).optional(),
  completedAt: z.number(),
  e1rm: z.number().optional(),
  isPR: z.boolean().optional(),
});

const sessionSchema = baseEntitySchema.extend({
  date: z.string(),
  dayKey: z.enum(['push', 'pull', 'legs']),
  startedAt: z.number(),
  finishedAt: z.number().nullable(),
  sets: z.array(workoutSetSchema),
  usedRdl: z.boolean().optional(),
  customExerciseIds: z.array(z.string()).optional(),
  exerciseNotes: z.record(z.string(), z.string()).optional(),
});

const activitySchema = baseEntitySchema.extend({
  date: z.string(),
  loggedAt: z.number(),
  category: z.enum(['lari', 'basket', 'futsal', 'badminton', 'sepeda', 'renang', 'jalan', 'custom']),
  name: z.string(),
  durationMin: z.number(),
  distanceKm: z.number().optional(),
  intensity: z.enum(['santai', 'sedang', 'berat']),
  notes: z.string().optional(),
});

const sleepSchema = baseEntitySchema.extend({
  date: z.string(),
  bedTime: z.string(),
  wakeTime: z.string(),
  durationMin: z.number(),
});

const weekSchema = baseEntitySchema.extend({
  weekStart: z.string(),
  commitments: z.array(
    z.object({
      key: z.enum(['gym', 'protein', 'sleep', 'weigh', 'meals']),
      label: z.string(),
      target: z.number(),
      unit: z.string(),
    })
  ),
  dailyModes: z.record(z.string(), z.enum(['normal', 'ujian', 'sakit', 'libur'])),
  upgradePromptDismissed: z.boolean().optional(),
});

const xpEventSchema = baseEntitySchema.extend({
  date: z.string(),
  type: z.enum([
    'workout',
    'pr',
    'meal',
    'protein',
    'kcal',
    'weigh',
    'sleep',
    'weekly_commitments',
    'comeback',
  ]),
  amount: z.number(),
  ref: z.string(),
  uniqueKey: z.string(),
});

const metaSchema = z.object({
  key: z.string(),
  value: z.string(),
  updatedAt: z.number(),
});

export const backupPayloadSchema = z.object({
  app: z.literal('REBUILD'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string(),
  tables: z.object({
    profile: z.array(profileSchema),
    weights: z.array(weightSchema),
    foods: z.array(foodSchema),
    templates: z.array(templateSchema),
    meals: z.array(mealSchema),
    exercises: z.array(exerciseSchema),
    program: z.array(programSchema),
    sessions: z.array(sessionSchema),
    activities: z.array(activitySchema).default([]),
    sleeps: z.array(sleepSchema),
    weeks: z.array(weekSchema),
    xp_events: z.array(xpEventSchema).default([]),
    meta: z.array(metaSchema).default([]),
  }),
});

export type BackupPayload = z.infer<typeof backupPayloadSchema>;

/**
 * Migrate older backup payload versions up to CURRENT_SCHEMA_VERSION.
 */
export function migrateBackupPayload(raw: unknown): BackupPayload {
  const parsed = backupPayloadSchema.parse(raw);
  // Future migrations (v1 -> v2 -> ...) hook cleanly here
  return {
    ...parsed,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export async function exportDatabaseToJson(database: RebuildDatabase = db): Promise<string> {
  const payload: BackupPayload = {
    app: 'REBUILD',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables: {
      profile: await database.profile.toArray(),
      weights: await database.weights.toArray(),
      foods: await database.foods.toArray(),
      templates: await database.templates.toArray(),
      meals: await database.meals.toArray(),
      exercises: await database.exercises.toArray(),
      program: await database.program.toArray(),
      sessions: await database.sessions.toArray(),
      activities: await database.activities.toArray(),
      sleeps: await database.sleeps.toArray(),
      weeks: await database.weeks.toArray(),
      xp_events: await database.xp_events.toArray(),
      meta: await database.meta.toArray(),
    },
  };

  await database.meta.put({
    key: 'lastBackupAt',
    value: String(Date.now()),
    updatedAt: Date.now(),
  });

  return JSON.stringify(payload, null, 2);
}

export interface ImportPreview {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  summary?: {
    weightDays: number;
    mealsCount: number;
    sessionsCount: number;
    sleepsCount: number;
    templatesCount: number;
    exportedAt: string;
    schemaVersion: number;
  };
}

export function previewBackupImport(jsonString: string): ImportPreview {
  try {
    const raw = JSON.parse(jsonString);
    const payload = migrateBackupPayload(raw);
    return {
      valid: true,
      payload,
      summary: {
        weightDays: payload.tables.weights.filter((w) => !w.deletedAt).length,
        mealsCount: payload.tables.meals.filter((m) => !m.deletedAt).length,
        sessionsCount:
          payload.tables.sessions.filter((s) => !s.deletedAt && s.finishedAt).length +
          payload.tables.activities.filter((a) => !a.deletedAt).length,
        sleepsCount: payload.tables.sleeps.filter((s) => !s.deletedAt).length,
        templatesCount: payload.tables.templates.filter((t) => !t.deletedAt).length,
        exportedAt: payload.exportedAt,
        schemaVersion: payload.schemaVersion,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Format JSON tidak valid.',
    };
  }
}

const AUTO_BACKUP_STORAGE_KEY = 'rebuild_pre_import_auto_backup';

export async function applyBackupImport(
  payload: BackupPayload,
  database: RebuildDatabase = db
): Promise<void> {
  // Save automatic safety backup of existing data to localStorage before overwriting
  if (typeof localStorage !== 'undefined') {
    try {
      const currentSnapshot = await exportDatabaseToJson(database);
      localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, currentSnapshot);
    } catch {
      // Ignore quota issues in localStorage
    }
  }

  await database.transaction(
    'rw',
    [
      database.profile,
      database.weights,
      database.foods,
      database.templates,
      database.meals,
      database.exercises,
      database.program,
      database.sessions,
      database.activities,
      database.sleeps,
      database.weeks,
      database.xp_events,
      database.meta,
    ],
    async () => {
      await Promise.all([
        database.profile.clear(),
        database.weights.clear(),
        database.foods.clear(),
        database.templates.clear(),
        database.meals.clear(),
        database.exercises.clear(),
        database.program.clear(),
        database.sessions.clear(),
        database.activities.clear(),
        database.sleeps.clear(),
        database.weeks.clear(),
        database.xp_events.clear(),
        database.meta.clear(),
      ]);

      await Promise.all([
        database.profile.bulkPut(payload.tables.profile),
        database.weights.bulkPut(payload.tables.weights),
        database.foods.bulkPut(payload.tables.foods),
        database.templates.bulkPut(payload.tables.templates),
        database.meals.bulkPut(payload.tables.meals),
        database.exercises.bulkPut(payload.tables.exercises),
        database.program.bulkPut(payload.tables.program),
        database.sessions.bulkPut(payload.tables.sessions),
        database.activities.bulkPut(payload.tables.activities),
        database.sleeps.bulkPut(payload.tables.sleeps),
        database.weeks.bulkPut(payload.tables.weeks),
        database.xp_events.bulkPut(payload.tables.xp_events),
        database.meta.bulkPut(payload.tables.meta),
      ]);

      await database.meta.put({
        key: 'schemaVersion',
        value: String(CURRENT_SCHEMA_VERSION),
        updatedAt: Date.now(),
      });
      await database.meta.put({
        key: 'lastBackupAt',
        value: String(Date.now()),
        updatedAt: Date.now(),
      });
    }
  );
}

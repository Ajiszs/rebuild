import Dexie, { type Table } from 'dexie';
import type {
  ActivityLog,
  Exercise,
  FoodItem,
  MealLog,
  MealTemplate,
  MetaRecord,
  Profile,
  ProgramState,
  SleepLog,
  WeekRecord,
  WeightEntry,
  WorkoutSession,
  XpEvent,
} from '../types/domain';
import {
  createDefaultProfile,
  createDefaultProgramState,
  createSeedExercises,
  createSeedFoods,
  createSeedTemplates,
  getPresetCommitments,
  uuid,
} from '../domain/seed';
import { getLogicalDate, getWeekStartMonday } from '../domain/dates';

export const CURRENT_SCHEMA_VERSION = 2;

export class RebuildDatabase extends Dexie {
  profile!: Table<Profile, string>;
  weights!: Table<WeightEntry, string>;
  foods!: Table<FoodItem, string>;
  templates!: Table<MealTemplate, string>;
  meals!: Table<MealLog, string>;
  exercises!: Table<Exercise, string>;
  program!: Table<ProgramState, string>;
  sessions!: Table<WorkoutSession, string>;
  activities!: Table<ActivityLog, string>;
  sleeps!: Table<SleepLog, string>;
  weeks!: Table<WeekRecord, string>;
  xp_events!: Table<XpEvent, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'rebuild_db') {
    super(name);
    this.version(1).stores({
      profile: 'id, updatedAt',
      weights: 'id, date, updatedAt, deletedAt',
      foods: 'id, name, place, useCount, updatedAt, deletedAt',
      templates: 'id, name, lastUsedAt, updatedAt, deletedAt',
      meals: 'id, date, status, loggedAt, updatedAt, deletedAt',
      exercises: 'id, dayKey, sortOrder, isMainLift, updatedAt, deletedAt',
      program: 'id, updatedAt',
      sessions: 'id, date, dayKey, startedAt, finishedAt, updatedAt, deletedAt',
      sleeps: 'id, date, updatedAt, deletedAt',
      weeks: 'id, weekStart, updatedAt, deletedAt',
      xp_events: 'id, &uniqueKey, date, type, updatedAt',
      meta: 'key',
    });

    // Schema v2: adds `activities` table for any sport (Lari, Basket, Futsal, Custom, etc.)
    this.version(2).stores({
      profile: 'id, updatedAt',
      weights: 'id, date, updatedAt, deletedAt',
      foods: 'id, name, place, useCount, updatedAt, deletedAt',
      templates: 'id, name, lastUsedAt, updatedAt, deletedAt',
      meals: 'id, date, status, loggedAt, updatedAt, deletedAt',
      exercises: 'id, dayKey, sortOrder, isMainLift, updatedAt, deletedAt',
      program: 'id, updatedAt',
      sessions: 'id, date, dayKey, startedAt, finishedAt, updatedAt, deletedAt',
      activities: 'id, date, category, loggedAt, updatedAt, deletedAt',
      sleeps: 'id, date, updatedAt, deletedAt',
      weeks: 'id, weekStart, updatedAt, deletedAt',
      xp_events: 'id, &uniqueKey, date, type, updatedAt',
      meta: 'key',
    });
  }
}

export const db = new RebuildDatabase();

let initPromise: Promise<void> | null = null;

export async function ensureInitialized(database: RebuildDatabase = db): Promise<void> {
  if (database === db && initPromise) {
    return initPromise;
  }
  const run = async () => {
    const today = getLogicalDate();
    const existingProfile = await database.profile.get('default-profile');
    if (!existingProfile) {
      await database.profile.put(createDefaultProfile(today));
    }

    const existingProgram = await database.program.get('default-program');
    if (!existingProgram) {
      await database.program.put(createDefaultProgramState());
    }

    const exCount = await database.exercises.count();
    if (exCount === 0) {
      await database.exercises.bulkPut(createSeedExercises());
    }

    const foodCount = await database.foods.count();
    if (foodCount === 0) {
      await database.foods.bulkPut(createSeedFoods());
    }

    const tplCount = await database.templates.count();
    if (tplCount === 0) {
      await database.templates.bulkPut(createSeedTemplates());
    }

    const weekStart = getWeekStartMonday(today);
    const existingWeek = await database.weeks.where('weekStart').equals(weekStart).first();
    if (!existingWeek) {
      const gymTarget = existingProfile?.weeklyGymTarget ?? 3;
      await database.weeks.put({
        id: uuid(),
        weekStart,
        commitments: getPresetCommitments(gymTarget).slice(0, 3),
        dailyModes: {},
        updatedAt: Date.now(),
        deletedAt: null,
      });
    }

    await database.meta.put({
      key: 'schemaVersion',
      value: String(CURRENT_SCHEMA_VERSION),
      updatedAt: Date.now(),
    });
  };

  if (database === db) {
    initPromise = run();
    return initPromise;
  }
  return run();
}

export function resetInitCacheForTest() {
  initPromise = null;
}

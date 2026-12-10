import type { RebuildDatabase } from './database';
import { db, ensureInitialized } from './database';
import {
  addDaysYMD,
  calculateSleepDurationMin,
  getLogicalDate,
  getWeekStartMonday,
} from '../domain/dates';
import { getPresetCommitments, uuid } from '../domain/seed';
import type {
  MealLog,
  PplDayKey,
  SleepLog,
  WeekRecord,
  WeightEntry,
  WorkoutSession,
  WorkoutSet,
} from '../types/domain';
import { computeE1RM } from '../domain/calculations';

/**
 * Spec Phase 5: "Data dummy 12 minggu dibuat dengan generator, untuk menguji grafik dan report card."
 */
export async function generate12WeekDemoData(database: RebuildDatabase = db): Promise<void> {
  await ensureInitialized(database);
  const today = getLogicalDate();
  const startDate = addDaysYMD(today, -83); // 12 weeks = 84 days
  const now = Date.now();

  const profile = await database.profile.get('default-profile');
  if (profile) {
    await database.profile.put({
      ...profile,
      startWeightKg: 70,
      targetWeightKg: 60,
      sleepCampaignStartDate: addDaysYMD(today, -35), // week 6 of sleep campaign
      onboardingDone: true,
      updatedAt: now,
    });
  }

  const exercises = await database.exercises.toArray();
  const weights: WeightEntry[] = [];
  const meals: MealLog[] = [];
  const sleeps: SleepLog[] = [];
  const sessions: WorkoutSession[] = [];
  const weekMap = new Map<string, WeekRecord>();

  // Deterministic pseudo-random helper
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let curWeight = 70.0;
  let pplIdx = 0;
  let useRdl = false;
  const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
  const baseWeights: Record<string, number> = {
    'ex-incline-bench': 50,
    'ex-shoulder-press': 35,
    'ex-dips': 10,
    'ex-lateral-raise': 8,
    'ex-chest-fly': 30,
    'ex-tricep-pushdown': 25,
    'ex-pullup': 5,
    'ex-barbell-row': 55,
    'ex-face-pull': 20,
    'ex-bicep-curl': 12.5,
    'ex-squat': 70,
    'ex-deadlift': 85,
    'ex-rdl': 65,
    'ex-bss': 15,
    'ex-leg-press': 100,
    'ex-calf-raise': 45,
  };

  for (let i = 0; i < 84; i++) {
    const date = addDaysYMD(startDate, i);
    const wkStart = getWeekStartMonday(date);
    if (!weekMap.has(wkStart)) {
      weekMap.set(wkStart, {
        id: uuid(),
        weekStart: wkStart,
        commitments: getPresetCommitments(3).slice(0, 3),
        dailyModes: {},
        updatedAt: now,
        deletedAt: null,
      });
    }
    const wkRec = weekMap.get(wkStart)!;

    // Simulate 1 exam week at week 6
    if (i >= 35 && i < 42) {
      wkRec.dailyModes[date] = 'ujian';
    }

    // Simulate a 2-day miss around day 45 for realistic Comeback
    if (i === 45 || i === 46) continue;

    // Gradual realistic weight loss ~0.48 kg/week + daily water noise
    curWeight -= 0.068;
    const noisyWeight = Number((curWeight + (rand() - 0.5) * 0.7).toFixed(1));
    if (rand() > 0.12) {
      weights.push({
        id: uuid(),
        date,
        kg: noisyWeight,
        loggedAt: now - (84 - i) * 86400_000,
        updatedAt: now,
        deletedAt: null,
      });
    }

    // Sleep gradually shifting earlier over 12 weeks
    if (rand() > 0.18) {
      const weekNum = Math.floor(i / 7);
      const bedHour = Math.max(0, 3 - Math.floor(weekNum / 2));
      const bedMin = rand() > 0.5 ? '15' : '40';
      const bedTime = `${String(bedHour === 24 ? 0 : bedHour).padStart(2, '0')}:${bedMin}`;
      const wakeHour = Math.max(7, 9 - Math.floor(weekNum / 3));
      const wakeTime = `${String(wakeHour).padStart(2, '0')}:10`;
      sleeps.push({
        id: uuid(),
        date,
        bedTime,
        wakeTime,
        durationMin: calculateSleepDurationMin(bedTime, wakeTime),
        updatedAt: now,
        deletedAt: null,
      });
    }

    // Meals (2-3 meals/day)
    const hitDay = rand() > 0.2;
    const mealCount = hitDay ? 3 : 2;
    for (let m = 0; m < mealCount; m++) {
      const prot = hitDay ? 42 : 34;
      meals.push({
        id: uuid(),
        date,
        loggedAt: now - (84 - i) * 86400_000 + m * 14400_000,
        rawText: m === 0 ? 'Sarapan Cepat Kos' : 'Piring Cutting Warteg',
        templateName: m === 0 ? 'Sarapan Cepat Kos' : 'Piring Cutting Warteg',
        status: 'ok',
        source: 'template',
        items: [
          {
            name: m === 0 ? 'Telur rebus + Whey' : 'Nasi ½ + Ayam dada + Tempe',
            portion: 1,
            baseKcalMin: 560,
            baseKcalMax: 650,
            baseProteinG: prot,
            kcalMin: 560,
            kcalMax: 650,
            proteinG: prot,
          },
        ],
        updatedAt: now,
        deletedAt: null,
      });
    }

    // 3x/week workouts (Mon, Wed, Fri)
    const dow = i % 7;
    if ((dow === 0 || dow === 2 || dow === 4) && date < today) {
      const dayKey = pplOrder[pplIdx % 3];
      const isLegs = dayKey === 'legs';
      const dayExercises = exercises
        .filter((e) => e.dayKey === dayKey && !e.optional)
        .filter((e) => {
          if (!isLegs || e.alternateGroup !== 'legs_hinge') return true;
          return useRdl ? e.id === 'ex-rdl' : e.id === 'ex-deadlift';
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const progBoost = Math.floor(i / 14) * 2.5;
      const sets: WorkoutSet[] = [];
      for (const ex of dayExercises) {
        const w = (baseWeights[ex.id] ?? 20) + (ex.isMainLift ? progBoost : 0);
        const topReps = ex.repMin + (Math.floor(i / 7) % (ex.repMax - ex.repMin + 1));
        sets.push({
          id: uuid(),
          exerciseId: ex.id,
          exerciseName: ex.name,
          setType: ex.kind === 'compound' ? 'top' : 'straight',
          weightKg: w,
          reps: topReps,
          completedAt: now - (84 - i) * 86400_000,
          e1rm: computeE1RM(w, topReps),
        });
        sets.push({
          id: uuid(),
          exerciseId: ex.id,
          exerciseName: ex.name,
          setType: ex.kind === 'compound' ? 'backoff' : 'straight',
          weightKg: Math.max(5, w - 5),
          reps: ex.repMax,
          completedAt: now - (84 - i) * 86400_000 + 120_000,
          e1rm: computeE1RM(Math.max(5, w - 5), ex.repMax),
        });
      }

      sessions.push({
        id: uuid(),
        date,
        dayKey,
        startedAt: now - (84 - i) * 86400_000,
        finishedAt: now - (84 - i) * 86400_000 + 3000_000,
        sets,
        usedRdl: isLegs ? useRdl : undefined,
        updatedAt: now,
        deletedAt: null,
      });

      if (isLegs) useRdl = !useRdl;
      pplIdx += 1;
    }
  }

  await database.transaction(
    'rw',
    [database.weights, database.meals, database.sleeps, database.sessions, database.weeks, database.program],
    async () => {
      await Promise.all([
        database.weights.clear(),
        database.meals.clear(),
        database.sleeps.clear(),
        database.sessions.clear(),
        database.weeks.clear(),
      ]);
      await Promise.all([
        database.weights.bulkPut(weights),
        database.meals.bulkPut(meals),
        database.sleeps.bulkPut(sleeps),
        database.sessions.bulkPut(sessions),
        database.weeks.bulkPut(Array.from(weekMap.values())),
        database.program.put({
          id: 'default-program',
          nextDayIndex: pplIdx % 3,
          legsUseRdlNext: useRdl,
          updatedAt: now,
          deletedAt: null,
        }),
      ]);
    }
  );
}

/**
 * Reset all logged tracking data (demo or real logs) back to a clean slate.
 * Preserves user's Gemini API key, food catalog, and meal templates by default.
 */
export async function resetUserLogs(
  options: { resetOnboarding?: boolean } = {},
  database: RebuildDatabase = db
): Promise<void> {
  const now = Date.now();
  const today = getLogicalDate();
  const weekStart = getWeekStartMonday(today);
  const existingProfile = await database.profile.get('default-profile');

  await database.transaction(
    'rw',
    [
      database.weights,
      database.meals,
      database.sleeps,
      database.sessions,
      database.activities,
      database.weeks,
      database.xp_events,
      database.program,
      database.profile,
      database.meta,
    ],
    async () => {
      await Promise.all([
        database.weights.clear(),
        database.meals.clear(),
        database.sleeps.clear(),
        database.sessions.clear(),
        database.activities.clear(),
        database.weeks.clear(),
        database.xp_events.clear(),
        database.meta.bulkDelete(['restTimerEndAt', 'restTimerTotalSec']),
      ]);

      await database.program.put({
        id: 'default-program',
        nextDayIndex: 0,
        legsUseRdlNext: false,
        updatedAt: now,
        deletedAt: null,
      });

      const gymTarget = existingProfile?.weeklyGymTarget ?? 3;
      await database.weeks.put({
        id: uuid(),
        weekStart,
        commitments: getPresetCommitments(gymTarget).slice(0, 3),
        dailyModes: {},
        updatedAt: now,
        deletedAt: null,
      });

      if (existingProfile) {
        await database.profile.put({
          ...existingProfile,
          mode: 'normal',
          sleepCampaignStartDate: today,
          onboardingDone: options.resetOnboarding ? false : existingProfile.onboardingDone,
          updatedAt: now,
        });
      }
    }
  );
}

import { describe, expect, it } from 'vitest';
import {
  calculateSleepDurationMin,
  getLogicalDate,
} from '../domain/dates';
import {
  computeE1RM,
  computeLevelProgress,
  computeNextLiftTarget,
  computeStats,
  computeWeekConsistency,
  computeWeightTrend,
  deriveXpEvents,
  getModeAdjustedTargets,
  getSleepWindowForDate,
  isDayKcalInRange,
} from '../domain/calculations';
import { createDefaultProfile, createSeedExercises } from '../domain/seed';
import { parseAiFoodJson } from '../services/gemini';
import type { MealLog, SleepLog, WeekRecord, WeightEntry, WorkoutSession } from '../types/domain';

describe('Logical Day Boundary (04:00 Asia/Jakarta)', () => {
  it('assigns 01:30 WIB and 03:59 WIB to previous logical day', () => {
    // 2026-12-08 01:30+07:00 = 2026-12-07T18:30:00Z
    expect(getLogicalDate(new Date('2026-12-07T18:30:00Z'), 4)).toBe('2026-12-07');
    // 2026-12-08 03:59+07:00 = 2026-12-07T20:59:00Z
    expect(getLogicalDate(new Date('2026-12-07T20:59:00Z'), 4)).toBe('2026-12-07');
  });

  it('switches to new logical day at 04:00 WIB', () => {
    // 2026-12-08 04:00+07:00 = 2026-12-07T21:00:00Z
    expect(getLogicalDate(new Date('2026-12-07T21:00:00Z'), 4)).toBe('2026-12-08');
  });
});

describe('Trend Weight (EMA 0.1)', () => {
  it('computes exponential moving average cleanly', () => {
    const entries: WeightEntry[] = [
      { id: '1', date: '2026-12-01', kg: 70.0, loggedAt: 1, updatedAt: 1, deletedAt: null },
      { id: '2', date: '2026-12-02', kg: 69.0, loggedAt: 2, updatedAt: 2, deletedAt: null },
      { id: '3', date: '2026-12-03', kg: 69.0, loggedAt: 3, updatedAt: 3, deletedAt: null },
    ];
    const trend = computeWeightTrend(entries, 0.1);
    expect(trend).toHaveLength(3);
    expect(trend[0].trendKg).toBe(70.0);
    // 0.1 * 69 + 0.9 * 70 = 69.9
    expect(trend[1].trendKg).toBe(69.9);
    // 0.1 * 69 + 0.9 * 69.9 = 69.81
    expect(trend[2].trendKg).toBe(69.81);
  });
});

describe('Level Curve & XP Anti-Farming', () => {
  it('follows 300 + 50 * currentLevel progression', () => {
    expect(computeLevelProgress(0)).toMatchObject({ level: 1, xpInLevel: 0, xpForNext: 350 });
    expect(computeLevelProgress(350)).toMatchObject({ level: 2, xpInLevel: 0, xpForNext: 400 });
    expect(computeLevelProgress(350 + 400 + 100)).toMatchObject({
      level: 3,
      xpInLevel: 100,
      xpForNext: 450,
    });
  });

  it('caps meal XP at 4/day, rewards kcal only inside range, and prevents duplicate XP', () => {
    const profile = createDefaultProfile('2026-12-01');
    const exercises = createSeedExercises();

    // 6 meals logged in one day -> max 4 meal XP events (+20 XP total)
    const meals: MealLog[] = Array.from({ length: 6 }, (_, i) => ({
      id: `m-${i}`,
      date: '2026-12-08',
      loggedAt: 1000 + i * 100,
      rawText: `Meal ${i}`,
      status: 'ok',
      source: 'manual',
      items: [
        {
          name: 'Ayam',
          portion: 1,
          baseKcalMin: 300,
          baseKcalMax: 340,
          baseProteinG: 22,
          kcalMin: 300,
          kcalMax: 340,
          proteinG: 22,
        },
      ],
      updatedAt: 1000,
      deletedAt: null,
    }));

    const events = deriveXpEvents({
      profile,
      weights: [{ id: 'w1', date: '2026-12-08', kg: 69.5, loggedAt: 1, updatedAt: 1, deletedAt: null }],
      meals,
      sleeps: [],
      sessions: [],
      weeks: [],
      exercises,
    });

    const mealEvents = events.filter((e) => e.type === 'meal');
    expect(mealEvents).toHaveLength(4);
    expect(events.some((e) => e.uniqueKey === 'protein:2026-12-08')).toBe(true);
    // 6 * 320 = 1920 kkal -> inside 1800..2000 range!
    expect(events.some((e) => e.uniqueKey === 'kcal:2026-12-08')).toBe(true);

    // Extremely low calories (e.g. 500 kkal) should NOT earn kcal XP
    expect(isDayKcalInRange({ kcalMin: 400, kcalMax: 600, mealCount: 1 }, 1800, 2000)).toBe(false);
  });

  it('awards Comeback XP after missing >= 2 full days', () => {
    const profile = createDefaultProfile('2026-12-01');
    const exercises = createSeedExercises();
    const weights: WeightEntry[] = [
      { id: 'w1', date: '2026-12-01', kg: 70, loggedAt: 1, updatedAt: 1, deletedAt: null },
      // Missed Dec 2 and Dec 3
      { id: 'w2', date: '2026-12-04', kg: 69.8, loggedAt: 2, updatedAt: 2, deletedAt: null },
    ];
    const events = deriveXpEvents({
      profile,
      weights,
      meals: [],
      sleeps: [],
      sessions: [],
      weeks: [],
      exercises,
    });
    expect(events.some((e) => e.uniqueKey === 'comeback:2026-12-04' && e.amount === 30)).toBe(true);
  });
});

describe('Sleep Campaign Progression', () => {
  it('advances bedtime by 30m/week and wake time by 20m/week over 6 weeks', () => {
    const profile = createDefaultProfile('2026-12-01');
    const wk1 = getSleepWindowForDate(profile, '2026-12-01');
    expect(wk1.maxBedTime).toBe('03:00');
    expect(wk1.targetWakeTime).toBe('09:00');

    const wk3 = getSleepWindowForDate(profile, '2026-12-15'); // +14 days (week index 2)
    expect(wk3.maxBedTime).toBe('02:00');
    expect(wk3.targetWakeTime).toBe('08:20');

    const wk7 = getSleepWindowForDate(profile, '2027-01-12'); // +42 days (week index 6)
    expect(wk7.maxBedTime).toBe('00:00');
    expect(wk7.targetWakeTime).toBe('07:00');

    expect(calculateSleepDurationMin('00:00', '07:00')).toBe(420);
    expect(calculateSleepDurationMin('23:30', '06:30')).toBe(420);
  });
});

describe('Double Progression & Strength PR', () => {
  it('suggests +1 rep under repMax, and +2.5 kg at repMin once repMax is hit', () => {
    const exercises = createSeedExercises();
    const bench = exercises.find((e) => e.id === 'ex-incline-bench')!; // repMin 6, repMax 8

    const sess1: WorkoutSession = {
      id: 's1',
      date: '2026-12-01',
      dayKey: 'push',
      startedAt: 1000,
      finishedAt: 2000,
      sets: [
        {
          id: 'st1',
          exerciseId: bench.id,
          exerciseName: bench.name,
          setType: 'top',
          weightKg: 50,
          reps: 7,
          completedAt: 1500,
        },
      ],
      updatedAt: 2000,
      deletedAt: null,
    };

    const next1 = computeNextLiftTarget(bench, [sess1]);
    expect(next1.targetWeightKg).toBe(50);
    expect(next1.targetReps).toBe(8);

    const sess2: WorkoutSession = {
      ...sess1,
      id: 's2',
      date: '2026-12-05',
      startedAt: 3000,
      finishedAt: 4000,
      sets: [
        {
          id: 'st2',
          exerciseId: bench.id,
          exerciseName: bench.name,
          setType: 'top',
          weightKg: 50,
          reps: 8,
          completedAt: 3500,
        },
      ],
    };

    const next2 = computeNextLiftTarget(bench, [sess1, sess2]);
    expect(next2.targetWeightKg).toBe(52.5);
    expect(next2.targetReps).toBe(6);
    expect(computeE1RM(60, 5)).toBe(70);
  });
});

describe('Consistency, Stats & Mode Ujian', () => {
  it('lowers targets in Ujian mode and computes weekly consistency accurately', () => {
    const profile = createDefaultProfile('2026-12-01');
    const ujianTargets = getModeAdjustedTargets(profile, 'ujian');
    expect(ujianTargets.gymTarget).toBe(2);
    expect(ujianTargets.proteinTargetG).toBeLessThan(profile.proteinTargetG);

    const wk: WeekRecord = {
      id: 'wk1',
      weekStart: '2026-12-07',
      commitments: [{ key: 'gym', label: 'Gym 3x', target: 3, unit: 'sesi' }],
      dailyModes: { '2026-12-07': 'ujian' },
      updatedAt: 1,
      deletedAt: null,
    };

    const res = computeWeekConsistency({
      weekStart: '2026-12-07',
      today: '2026-12-08',
      profile,
      weights: [{ id: 'w1', date: '2026-12-07', kg: 69.5, loggedAt: 1, updatedAt: 1, deletedAt: null }],
      meals: [],
      sleeps: [],
      sessions: [],
      weekRecord: wk,
    });

    expect(res.workoutTarget).toBe(2); // Reduced by Mode Ujian
    expect(res.days[0].completed).toBe(1); // Weigh-in done on Mon
    expect(res.days[2].isFuture).toBe(true); // Wed is future relative to Tue Dec 8

    const sleeps: SleepLog[] = [
      { id: 'sl1', date: '2026-12-08', bedTime: '02:30', wakeTime: '08:45', durationMin: 375, updatedAt: 1, deletedAt: null },
    ];
    const stats = computeStats({
      today: '2026-12-08',
      profile,
      weights: [],
      meals: [],
      sleeps,
      sessions: [],
      weeks: [wk],
      exercises: createSeedExercises(),
    });
    expect(stats.recovery.loggedDays).toBe(1);
    expect(stats.recovery.percent).toBeGreaterThan(0);
  });

  it('counts multi-sport activities (>=20m) toward XP and weekly workouts without double-farming', () => {
    const profile = createDefaultProfile('2026-12-01');
    const exercises = createSeedExercises();
    const activities = [
      {
        id: 'act-1',
        date: '2026-12-08',
        loggedAt: 1000,
        category: 'basket' as const,
        name: 'Basket',
        durationMin: 60,
        intensity: 'berat' as const,
        updatedAt: 1000,
        deletedAt: null,
      },
      {
        id: 'act-2',
        date: '2026-12-08',
        loggedAt: 2000,
        category: 'lari' as const,
        name: 'Lari',
        durationMin: 30,
        distanceKm: 5,
        intensity: 'sedang' as const,
        updatedAt: 2000,
        deletedAt: null,
      },
    ];

    const xp = deriveXpEvents({
      profile,
      weights: [],
      meals: [],
      sleeps: [],
      sessions: [],
      activities,
      weeks: [],
      exercises,
    });
    // Shared daily workout cap -> only 1x +50 XP for Dec 8
    expect(xp.filter((e) => e.type === 'workout')).toHaveLength(1);
    expect(xp.find((e) => e.type === 'workout')?.amount).toBe(50);

    const cons = computeWeekConsistency({
      weekStart: '2026-12-07',
      today: '2026-12-08',
      profile,
      weights: [],
      meals: [],
      sleeps: [],
      sessions: [],
      activities,
    });
    expect(cons.workoutsDone).toBe(2);
  });
});

describe('Gemini AI Food JSON Parser', () => {
  it('parses valid, markdown-wrapped, numeric-string, and bare-array JSON', () => {
    const raw = '```json\n{"items":[{"name":"Nasi putih","kcalMin":"240","kcalMax":"280","proteinG":"5","portion":"0.5"},{"name":"Ayam goreng","kcalMin":260,"kcalMax":320,"proteinG":28,"portion":1}]}\n```';
    const parsed = parseAiFoodJson(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].portion).toBe(0.5);
    expect(parsed[0].kcalMin).toBe(120);
    expect(parsed[1].proteinG).toBe(28);

    const bareArray = '[{"name":"Telur rebus","kcalMin":70,"kcalMax":80,"proteinG":6,"portion":2}]';
    const parsedArr = parseAiFoodJson(bareArray);
    expect(parsedArr).toHaveLength(1);
    expect(parsedArr[0].proteinG).toBe(12);
  });

  it('rejects malformed AI responses cleanly', () => {
    expect(() => parseAiFoodJson('Maaf saya tidak mengerti')).toThrow();
    expect(() => parseAiFoodJson('{"items":[]}')).toThrow();
  });
});

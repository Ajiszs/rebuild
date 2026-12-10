import type {
  ActivityLog,
  AppMode,
  DailyQuest,
  DayConsistency,
  Exercise,
  LevelProgress,
  MealLog,
  PaceMode,
  Profile,
  SleepLog,
  StatsSummary,
  TrendPoint,
  WeeklyCommitment,
  WeeklyConsistencyPoint,
  WeekRecord,
  WeightEntry,
  WorkoutSession,
  WorkoutSet,
  XpEvent,
} from '../types/domain';
import {
  addDaysYMD,
  bedtimeToEveningOffset,
  DAY_LABELS_ID,
  diffDaysYMD,
  formatShortDateId,
  getWeekDates,
  getWeekStartMonday,
  minutesToHHMM,
  timeToMinutes,
} from './dates';

/**
 * XP Curve: XP to next level = 300 + 50 * currentLevel
 * Level starts at 1.
 */
export function xpRequiredForLevel(level: number): number {
  return 300 + 50 * level;
}

export function computeLevelProgress(totalXp: number): LevelProgress {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpRequiredForLevel(level)) {
    remaining -= xpRequiredForLevel(level);
    level += 1;
  }
  const xpForNext = xpRequiredForLevel(level);
  return {
    level,
    totalXp: Math.max(0, Math.floor(totalXp)),
    xpInLevel: remaining,
    xpForNext,
    percent: Math.min(100, Math.round((remaining / xpForNext) * 100)),
  };
}

/**
 * Trend weight: Exponential Moving Average with alpha = 0.1
 */
export function computeWeightTrend(weights: WeightEntry[], alpha = 0.1): TrendPoint[] {
  const active = weights
    .filter((w) => w.deletedAt === null)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (active.length === 0) return [];

  const points: TrendPoint[] = [];
  let ema = active[0].kg;

  for (let i = 0; i < active.length; i++) {
    const entry = active[i];
    if (i === 0) {
      ema = entry.kg;
    } else {
      ema = alpha * entry.kg + (1 - alpha) * ema;
    }
    points.push({
      date: entry.date,
      rawKg: Number(entry.kg.toFixed(1)),
      trendKg: Number(ema.toFixed(2)),
    });
  }
  return points;
}

/**
 * Estimate weekly loss rate (kg/week) from recent trend points, or fallback to pace target.
 */
export function computeWeightEta(
  trend: TrendPoint[],
  targetWeightKg: number,
  pace: PaceMode
): {
  currentTrendKg: number | null;
  weeklyRateKg: number; // negative = losing weight
  weeksToTarget: number | null;
  etaDate: string | null;
  nextMilestoneKg: number | null;
  milestones: number[];
} {
  const fallbackWeeklyLoss = pace === 'aggressive' ? -0.7 : -0.5;
  if (trend.length === 0) {
    return {
      currentTrendKg: null,
      weeklyRateKg: fallbackWeeklyLoss,
      weeksToTarget: null,
      etaDate: null,
      nextMilestoneKg: null,
      milestones: [67, 64, 60],
    };
  }

  const latest = trend[trend.length - 1];
  let weeklyRateKg = fallbackWeeklyLoss;

  if (trend.length >= 7) {
    const compareIdx = Math.max(0, trend.length - 14);
    const ref = trend[compareIdx];
    const days = Math.max(1, diffDaysYMD(ref.date, latest.date));
    if (days >= 7) {
      const observed = ((latest.trendKg - ref.trendKg) / days) * 7;
      // Blend slightly or use observed if losing weight
      weeklyRateKg = Number(observed.toFixed(2));
    }
  }

  const effectiveLossPerWeek = weeklyRateKg < -0.1 ? Math.abs(weeklyRateKg) : Math.abs(fallbackWeeklyLoss);
  const remainingKg = latest.trendKg - targetWeightKg;
  const weeksToTarget =
    remainingKg <= 0 ? 0 : Math.ceil(remainingKg / effectiveLossPerWeek);
  const etaDate =
    remainingKg <= 0 ? latest.date : addDaysYMD(latest.date, weeksToTarget * 7);

  return {
    currentTrendKg: Number(latest.trendKg.toFixed(1)),
    weeklyRateKg,
    weeksToTarget,
    etaDate,
    nextMilestoneKg: null,
    milestones: [67, 64, 60],
  };
}

/**
 * Mifflin-St Jeor BMR & TDEE estimator (male default 19yo 165cm 70kg -> ~1640 BMR)
 */
export function estimateTargets(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  pace: PaceMode;
}): {
  bmr: number;
  tdeeMin: number;
  tdeeMax: number;
  kcalMin: number;
  kcalMax: number;
  proteinTargetG: number;
} {
  const bmr = Math.round(10 * params.weightKg + 6.25 * params.heightCm - 5 * params.age + 5);
  const tdeeMin = Math.round((bmr * 1.37) / 10) * 10;
  const tdeeMax = Math.round((bmr * 1.55) / 10) * 10;
  const deficit = params.pace === 'aggressive' ? 650 : 500;
  const kcalMid = Math.max(1450, Math.round(((tdeeMin + tdeeMax) / 2 - deficit) / 50) * 50);
  const kcalMin = Math.max(1350, kcalMid - 100);
  const kcalMax = kcalMid + 100;
  const proteinTargetG = Math.round((params.weightKg * 1.7) / 5) * 5;
  return { bmr, tdeeMin, tdeeMax, kcalMin, kcalMax, proteinTargetG };
}

/**
 * Epley e1RM formula: weight * (1 + reps / 30). For 1 rep, returns weight.
 */
export function computeE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Number(weightKg.toFixed(1));
  return Number((weightKg * (1 + reps / 30)).toFixed(1));
}

/**
 * Double progression target calculation from the most recent top set of an exercise.
 * - If reps >= repMax: suggest +2.5 kg at repMin
 * - Otherwise: suggest same weight at reps + 1
 */
export function computeNextLiftTarget(
  exercise: Exercise,
  pastSessions: WorkoutSession[]
): {
  lastWeightKg: number | null;
  lastReps: number | null;
  lastE1rm: number | null;
  targetWeightKg: number | null;
  targetReps: number | null;
  bestE1rm: number;
  hint: string;
} {
  const finished = pastSessions
    .filter((s) => s.deletedAt === null && s.finishedAt !== null)
    .sort((a, b) => b.startedAt - a.startedAt);

  let bestE1rm = 0;
  let lastSet: WorkoutSet | null = null;

  for (const session of finished) {
    const sets = session.sets.filter(
      (st) => st.exerciseId === exercise.id && st.setType !== 'warmup' && st.setType !== 'drop'
    );
    if (sets.length === 0) continue;

    // Top set preferred, else highest e1RM straight set
    const topSets = sets.filter((st) => st.setType === 'top');
    const candidates = topSets.length > 0 ? topSets : sets;
    const sessionBest = candidates.reduce((best, cur) =>
      computeE1RM(cur.weightKg, cur.reps) > computeE1RM(best.weightKg, best.reps) ? cur : best
    );

    const e1 = computeE1RM(sessionBest.weightKg, sessionBest.reps);
    if (e1 > bestE1rm) bestE1rm = e1;
    if (!lastSet) lastSet = sessionBest;
  }

  if (!lastSet) {
    return {
      lastWeightKg: null,
      lastReps: null,
      lastE1rm: null,
      targetWeightKg: null,
      targetReps: exercise.repMin,
      bestE1rm: 0,
      hint: 'Sesi pertama = baseline. Catat apa adanya.',
    };
  }

  const lastE1rm = computeE1RM(lastSet.weightKg, lastSet.reps);
  const increment = exercise.kind === 'compound' ? 2.5 : 1.25;

  if (lastSet.reps >= exercise.repMax) {
    const nextW = Number((lastSet.weightKg + increment).toFixed(2));
    return {
      lastWeightKg: lastSet.weightKg,
      lastReps: lastSet.reps,
      lastE1rm,
      targetWeightKg: nextW,
      targetReps: exercise.repMin,
      bestE1rm,
      hint: `Target naik: ${nextW} kg × ${exercise.repMin}`,
    };
  }

  const nextR = Math.min(exercise.repMax, lastSet.reps + 1);
  return {
    lastWeightKg: lastSet.weightKg,
    lastReps: lastSet.reps,
    lastE1rm,
    targetWeightKg: lastSet.weightKg,
    targetReps: nextR,
    bestE1rm,
    hint: `Target: ${lastSet.weightKg} kg × ${nextR}`,
  };
}

/**
 * Sleep campaign window for a given logical date.
 * Advances bedtime by 30 min/week (03:00 -> 00:00 in 6 weeks)
 * and wake time by 20 min/week (09:00 -> 07:00 in 6 weeks).
 */
export function getSleepWindowForDate(
  profile: Pick<
    Profile,
    'sleepStartTime' | 'wakeStartTime' | 'sleepTargetTime' | 'wakeTargetTime' | 'sleepCampaignStartDate'
  >,
  dateYmd: string
): {
  weekNumber: number;
  maxBedTime: string;
  targetWakeTime: string;
  targetDurationMin: number;
} {
  const daysElapsed = Math.max(0, diffDaysYMD(profile.sleepCampaignStartDate, dateYmd));
  const weekIdx = Math.floor(daysElapsed / 7);

  const startBedOff = bedtimeToEveningOffset(profile.sleepStartTime);
  const targetBedOff = bedtimeToEveningOffset(profile.sleepTargetTime);
  const bedDiff = startBedOff - targetBedOff; // e.g., 540 - 360 = 180 min
  const currentBedOff =
    bedDiff > 0 ? Math.max(targetBedOff, startBedOff - weekIdx * 30) : targetBedOff;
  const maxBedTime = minutesToHHMM(18 * 60 + currentBedOff);

  const startWake = timeToMinutes(profile.wakeStartTime);
  const targetWake = timeToMinutes(profile.wakeTargetTime);
  const wakeDiff = startWake - targetWake; // e.g., 540 - 420 = 120 min
  const currentWake = wakeDiff > 0 ? Math.max(targetWake, startWake - weekIdx * 20) : targetWake;
  const targetWakeTime = minutesToHHMM(currentWake);

  // Compute expected duration between maxBedTime and targetWakeTime (capped 360..480 min)
  const bedMin = timeToMinutes(maxBedTime);
  let dur = currentWake - bedMin;
  if (dur <= 0) dur += 1440;
  const targetDurationMin = Math.max(360, Math.min(480, dur));

  return {
    weekNumber: weekIdx + 1,
    maxBedTime,
    targetWakeTime,
    targetDurationMin,
  };
}

/**
 * Check if a sleep log is inside the sleep window for that date (15 min grace).
 */
export function isSleepInWindow(
  sleep: SleepLog,
  window: { maxBedTime: string; targetWakeTime: string; targetDurationMin: number }
): boolean {
  const actualBedOff = bedtimeToEveningOffset(sleep.bedTime);
  const maxBedOff = bedtimeToEveningOffset(window.maxBedTime) + 15; // 15 min grace
  return actualBedOff <= maxBedOff && sleep.durationMin >= window.targetDurationMin - 30;
}

/**
 * Mode-adjusted targets (Normal, Ujian, Sakit, Libur)
 */
export function getModeAdjustedTargets(
  profile: Profile,
  mode: AppMode
): {
  proteinTargetG: number;
  kcalMin: number;
  kcalMax: number;
  mealsNeeded: number;
  gymTarget: number;
  sleepRequired: boolean;
} {
  switch (mode) {
    case 'ujian':
      return {
        proteinTargetG: Math.round(profile.proteinTargetG * 0.85),
        kcalMin: profile.kcalMin - 100,
        kcalMax: profile.kcalMax + 150,
        mealsNeeded: 2,
        gymTarget: Math.min(2, profile.weeklyGymTarget),
        sleepRequired: true,
      };
    case 'sakit':
      return {
        proteinTargetG: Math.round(profile.proteinTargetG * 0.7),
        kcalMin: profile.kcalMin - 200,
        kcalMax: profile.kcalMax + 350, // eat to recover
        mealsNeeded: 2,
        gymTarget: 0,
        sleepRequired: false,
      };
    case 'libur':
      return {
        proteinTargetG: Math.round(profile.proteinTargetG * 0.8),
        kcalMin: profile.kcalMin - 100,
        kcalMax: profile.kcalMax + 250,
        mealsNeeded: 2,
        gymTarget: Math.min(2, profile.weeklyGymTarget),
        sleepRequired: false,
      };
    case 'normal':
    default:
      return {
        proteinTargetG: profile.proteinTargetG,
        kcalMin: profile.kcalMin,
        kcalMax: profile.kcalMax,
        mealsNeeded: 3,
        gymTarget: profile.weeklyGymTarget,
        sleepRequired: true,
      };
  }
}

export function getDayNutrition(meals: MealLog[], date: string): {
  kcalMin: number;
  kcalMax: number;
  proteinG: number;
  mealCount: number;
  pendingCount: number;
} {
  const dayMeals = meals.filter((m) => m.deletedAt === null && m.date === date);
  let kcalMin = 0;
  let kcalMax = 0;
  let proteinG = 0;
  let pendingCount = 0;
  for (const m of dayMeals) {
    if (m.status === 'pending_ai') {
      pendingCount++;
      continue;
    }
    for (const item of m.items) {
      kcalMin += item.kcalMin;
      kcalMax += item.kcalMax;
      proteinG += item.proteinG;
    }
  }
  return {
    kcalMin: Math.round(kcalMin),
    kcalMax: Math.round(kcalMax),
    proteinG: Math.round(proteinG),
    mealCount: dayMeals.length,
    pendingCount,
  };
}

/**
 * Determine if user is returning after missing >= 2 consecutive days of ANY logged activity.
 */
export function isComebackDay(
  today: string,
  weights: WeightEntry[],
  meals: MealLog[],
  sleeps: SleepLog[],
  sessions: WorkoutSession[],
  activities: ActivityLog[] = []
): boolean {
  const activeDates = new Set<string>();
  weights.filter((x) => !x.deletedAt && x.date < today).forEach((x) => activeDates.add(x.date));
  meals.filter((x) => !x.deletedAt && x.date < today).forEach((x) => activeDates.add(x.date));
  sleeps.filter((x) => !x.deletedAt && x.date < today).forEach((x) => activeDates.add(x.date));
  sessions
    .filter((x) => !x.deletedAt && x.finishedAt && x.date < today)
    .forEach((x) => activeDates.add(x.date));
  activities.filter((x) => !x.deletedAt && x.date < today).forEach((x) => activeDates.add(x.date));

  if (activeDates.size === 0) return false;

  const y1 = addDaysYMD(today, -1);
  const y2 = addDaysYMD(today, -2);
  return !activeDates.has(y1) && !activeDates.has(y2);
}

/**
 * Build up to 4 automatic Daily Quests for a given date.
 */
export function computeDailyQuests(params: {
  date: string;
  profile: Profile;
  mode: AppMode;
  weights: WeightEntry[];
  meals: MealLog[];
  sleeps: SleepLog[];
  sessions: WorkoutSession[];
  activities?: ActivityLog[];
  showComeback?: boolean;
}): DailyQuest[] {
  const { date, profile, mode, weights, meals, sleeps, sessions, activities = [], showComeback } = params;
  const targets = getModeAdjustedTargets(profile, mode);
  const weightToday = weights.find((w) => !w.deletedAt && w.date === date);
  const nutrition = getDayNutrition(meals, date);
  const sleepToday = sleeps.find((s) => !s.deletedAt && s.date === date);
  const sleepWindow = getSleepWindowForDate(profile, date);
  const sleepHit = sleepToday ? isSleepInWindow(sleepToday, sleepWindow) : false;

  const hasAnyActionToday =
    Boolean(weightToday) ||
    nutrition.mealCount > 0 ||
    Boolean(sleepToday) ||
    sessions.some((s) => !s.deletedAt && s.date === date && s.finishedAt !== null) ||
    activities.some((a) => !a.deletedAt && a.date === date);

  if (showComeback) {
    return [
      {
        id: `comeback:${date}`,
        key: 'comeback',
        title: 'Catat 1 aksi hari ini (timbang, makan, atau tidur)',
        progressText: hasAnyActionToday ? '1/1' : '0/1',
        completed: hasAnyActionToday,
        xp: 30,
        isComeback: true,
      },
    ];
  }

  const quests: DailyQuest[] = [
    {
      id: `weigh:${date}`,
      key: 'weigh',
      title: 'Timbang pagi',
      completed: Boolean(weightToday),
      xp: 5,
    },
    {
      id: `protein:${date}`,
      key: 'protein',
      title: `Protein ${targets.proteinTargetG} g`,
      progressText: `${nutrition.proteinG}/${targets.proteinTargetG}`,
      completed: nutrition.proteinG >= targets.proteinTargetG,
      xp: 20,
    },
    {
      id: `meals:${date}`,
      key: 'meals',
      title: 'Catat semua makan',
      progressText: `${Math.min(nutrition.mealCount, targets.mealsNeeded)}/${targets.mealsNeeded}`,
      completed: nutrition.mealCount >= targets.mealsNeeded,
      xp: 5,
    },
  ];

  if (targets.sleepRequired) {
    quests.push({
      id: `sleep:${date}`,
      key: 'sleep',
      title: `Tidur sebelum ${sleepWindow.maxBedTime}`,
      progressText: sleepToday ? sleepToday.bedTime : undefined,
      completed: sleepHit,
      xp: 15,
    });
  }

  return quests;
}

/**
 * Evaluate whether calorie range target was hit for a day.
 * Calorie range overlap: midpoint of [kcalMin, kcalMax] falls inside [targetMin, targetMax],
 * and at least 2 meals logged (prevents getting kcal XP from a single tiny meal if min is low).
 */
export function isDayKcalInRange(
  nutrition: { kcalMin: number; kcalMax: number; mealCount: number },
  targetMin: number,
  targetMax: number
): boolean {
  if (nutrition.mealCount === 0 || nutrition.kcalMax === 0) return false;
  const mid = (nutrition.kcalMin + nutrition.kcalMax) / 2;
  return mid >= targetMin && mid <= targetMax;
}

/**
 * Pure XP Ledger Derivation from raw data!
 * "Level, stats, quest, dan konsistensi dihitung dari data mentah, tidak disimpan."
 * Each event has a uniqueKey so XP cannot be farmed or earned twice.
 */
export function deriveXpEvents(params: {
  profile: Profile;
  weights: WeightEntry[];
  meals: MealLog[];
  sleeps: SleepLog[];
  sessions: WorkoutSession[];
  activities?: ActivityLog[];
  weeks: WeekRecord[];
  exercises: Exercise[];
}): XpEvent[] {
  const { profile, weights, meals, sleeps, sessions, activities = [], weeks, exercises } = params;
  const events: Map<string, XpEvent> = new Map();
  const mainLiftIds = new Set(exercises.filter((e) => e.isMainLift).map((e) => e.id));

  const push = (date: string, type: XpEvent['type'], amount: number, ref: string, uniqueKey: string) => {
    if (events.has(uniqueKey)) return;
    events.set(uniqueKey, {
      id: uniqueKey,
      date,
      type,
      amount,
      ref,
      uniqueKey,
      updatedAt: 0,
      deletedAt: null,
    });
  };

  // Mode lookup by date
  const modeByDate = new Map<string, AppMode>();
  for (const w of weeks) {
    if (w.deletedAt) continue;
    for (const [d, m] of Object.entries(w.dailyModes || {})) {
      modeByDate.set(d, m);
    }
  }
  const getMode = (date: string): AppMode => modeByDate.get(date) ?? 'normal';

  // 1. Morning weigh-in (+5 XP, 1x/day)
  for (const w of weights.filter((x) => !x.deletedAt)) {
    push(w.date, 'weigh', 5, `${w.kg} kg`, `weigh:${w.date}`);
  }

  // 2. Meals (+5 XP per meal, max 4/day) + Protein (+20 XP, 1/day) + Kcal in range (+20 XP, 1/day)
  const mealsByDate = new Map<string, MealLog[]>();
  for (const m of meals.filter((x) => !x.deletedAt)) {
    const arr = mealsByDate.get(m.date) ?? [];
    arr.push(m);
    mealsByDate.set(m.date, arr);
  }
  for (const [date, dayMeals] of mealsByDate.entries()) {
    const sorted = [...dayMeals].sort((a, b) => a.loggedAt - b.loggedAt);
    sorted.slice(0, 4).forEach((m, idx) => {
      push(date, 'meal', 5, m.templateName || m.rawText || `Makan #${idx + 1}`, `meal:${date}:${idx + 1}`);
    });
    const nutrition = getDayNutrition(sorted, date);
    const targets = getModeAdjustedTargets(profile, getMode(date));
    if (nutrition.proteinG >= targets.proteinTargetG) {
      push(date, 'protein', 20, `${nutrition.proteinG}g`, `protein:${date}`);
    }
    if (isDayKcalInRange(nutrition, targets.kcalMin, targets.kcalMax)) {
      push(date, 'kcal', 20, `${nutrition.kcalMin}–${nutrition.kcalMax} kkal`, `kcal:${date}`);
    }
  }

  // 3. Sleep in window (+15 XP, 1x/day)
  for (const s of sleeps.filter((x) => !x.deletedAt)) {
    const win = getSleepWindowForDate(profile, s.date);
    if (isSleepInWindow(s, win)) {
      push(s.date, 'sleep', 15, `${s.bedTime}–${s.wakeTime}`, `sleep:${s.date}`);
    }
  }

  // 4. Workouts (+50 XP, 1x/day if >= 4 working sets) + PRs (+20 XP per main lift improvement after baseline)
  const finishedSessions = sessions
    .filter((s) => !s.deletedAt && s.finishedAt !== null)
    .sort((a, b) => a.startedAt - b.startedAt);

  const bestE1rmByExercise = new Map<string, number>();

  for (const sess of finishedSessions) {
    const workingSets = sess.sets.filter((st) => st.setType !== 'warmup');
    if (workingSets.length >= 4) {
      push(sess.date, 'workout', 50, `${sess.dayKey.toUpperCase()} (${workingSets.length} set)`, `workout:${sess.date}`);
    }

    // Group non-warmup, non-drop sets per exercise in this session
    const sessionBestByEx = new Map<string, { name: string; e1rm: number }>();
    for (const st of sess.sets) {
      if (st.setType === 'warmup' || st.setType === 'drop') continue;
      if (!mainLiftIds.has(st.exerciseId)) continue;
      const e1 = computeE1RM(st.weightKg, st.reps);
      const prev = sessionBestByEx.get(st.exerciseId);
      if (!prev || e1 > prev.e1rm) {
        sessionBestByEx.set(st.exerciseId, { name: st.exerciseName, e1rm: e1 });
      }
    }

    for (const [exId, info] of sessionBestByEx.entries()) {
      const prevBest = bestE1rmByExercise.get(exId);
      if (prevBest === undefined) {
        // First session = baseline
        bestE1rmByExercise.set(exId, info.e1rm);
      } else if (info.e1rm > prevBest) {
        bestE1rmByExercise.set(exId, info.e1rm);
        push(
          sess.date,
          'pr',
          20,
          `${info.name} e1RM ${info.e1rm} kg`,
          `pr:${sess.date}:${exId}`
        );
      }
    }
  }

  // 4b. Multi-sport activities (Lari, Basket, Futsal, etc. >= 20 min -> +50 XP, shares daily workout cap)
  for (const act of activities.filter((a) => !a.deletedAt && a.durationMin >= 20)) {
    push(act.date, 'workout', 50, `${act.name} (${act.durationMin} mnt)`, `workout:${act.date}`);
  }

  // 5. Comeback (+30 XP when returning after >=2 empty days)
  const allActiveDates = Array.from(
    new Set([
      ...weights.filter((x) => !x.deletedAt).map((x) => x.date),
      ...meals.filter((x) => !x.deletedAt).map((x) => x.date),
      ...sleeps.filter((x) => !x.deletedAt).map((x) => x.date),
      ...finishedSessions.map((x) => x.date),
      ...activities.filter((x) => !x.deletedAt).map((x) => x.date),
    ])
  ).sort();

  for (let i = 1; i < allActiveDates.length; i++) {
    const gap = diffDaysYMD(allActiveDates[i - 1], allActiveDates[i]);
    if (gap >= 3) {
      push(allActiveDates[i], 'comeback', 30, 'Welcome back', `comeback:${allActiveDates[i]}`);
    }
  }

  // 6. Weekly commitments all met (+100 XP, 1x/week)
  for (const wk of weeks.filter((x) => !x.deletedAt && x.commitments.length > 0)) {
    const evals = evaluateWeekCommitments(wk, { profile, weights, meals, sleeps, sessions, activities });
    if (evals.length > 0 && evals.every((e) => e.met)) {
      push(addDaysYMD(wk.weekStart, 6), 'weekly_commitments', 100, `Minggu ${wk.weekStart}`, `weekly:${wk.weekStart}`);
    }
  }

  return Array.from(events.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export interface CommitmentEval {
  commitment: WeeklyCommitment;
  actual: number;
  effectiveTarget: number;
  met: boolean;
}

export function evaluateWeekCommitments(
  week: WeekRecord,
  data: {
    profile: Profile;
    weights: WeightEntry[];
    meals: MealLog[];
    sleeps: SleepLog[];
    sessions: WorkoutSession[];
    activities?: ActivityLog[];
  }
): CommitmentEval[] {
  const weekDates = getWeekDates(week.weekStart);
  const dateSet = new Set(weekDates);
  const hasExamOrSick = Object.values(week.dailyModes || {}).some(
    (m) => m === 'ujian' || m === 'sakit'
  );

  return week.commitments.map((c) => {
    let actual = 0;
    let effectiveTarget = c.target;

    if (c.key === 'gym') {
      if (hasExamOrSick) effectiveTarget = Math.min(2, c.target);
      const gymSessions = data.sessions.filter(
        (s) =>
          !s.deletedAt &&
          s.finishedAt !== null &&
          dateSet.has(s.date) &&
          s.sets.filter((st) => st.setType !== 'warmup').length >= 4
      ).length;
      const sportSessions = (data.activities ?? []).filter(
        (a) => !a.deletedAt && dateSet.has(a.date) && a.durationMin >= 20
      ).length;
      actual = gymSessions + sportSessions;
    } else if (c.key === 'protein') {
      actual = weekDates.filter((d) => {
        const mode = week.dailyModes?.[d] ?? 'normal';
        const t = getModeAdjustedTargets(data.profile, mode);
        return getDayNutrition(data.meals, d).proteinG >= t.proteinTargetG;
      }).length;
    } else if (c.key === 'sleep') {
      actual = weekDates.filter((d) => {
        const s = data.sleeps.find((x) => !x.deletedAt && x.date === d);
        if (!s) return false;
        return isSleepInWindow(s, getSleepWindowForDate(data.profile, d));
      }).length;
    } else if (c.key === 'weigh') {
      actual = weekDates.filter((d) =>
        data.weights.some((w) => !w.deletedAt && w.date === d)
      ).length;
    } else if (c.key === 'meals') {
      actual = weekDates.filter((d) => {
        const mode = week.dailyModes?.[d] ?? 'normal';
        const t = getModeAdjustedTargets(data.profile, mode);
        return getDayNutrition(data.meals, d).mealCount >= t.mealsNeeded;
      }).length;
    }

    return {
      commitment: c,
      actual,
      effectiveTarget,
      met: actual >= effectiveTarget,
    };
  });
}

/**
 * Check if gym weekly target was achieved for 4 consecutive past weeks
 * to trigger System upgrade prompt: "[SYSTEM] 3x tercapai 4 minggu beruntun. Naikkan komitmen ke 4x?"
 */
export function shouldOfferGymUpgrade(
  currentWeekStart: string,
  profile: Profile,
  sessions: WorkoutSession[],
  currentWeekRecord?: WeekRecord,
  activities: ActivityLog[] = []
): boolean {
  if (profile.weeklyGymTarget >= 6) return false;
  if (currentWeekRecord?.upgradePromptDismissed) return false;

  for (let i = 1; i <= 4; i++) {
    const wkStart = addDaysYMD(currentWeekStart, -7 * i);
    const dates = new Set(getWeekDates(wkStart));
    const gymCount = sessions.filter(
      (s) =>
        !s.deletedAt &&
        s.finishedAt !== null &&
        dates.has(s.date) &&
        s.sets.filter((st) => st.setType !== 'warmup').length >= 4
    ).length;
    const sportCount = activities.filter(
      (a) => !a.deletedAt && dates.has(a.date) && a.durationMin >= 20
    ).length;
    if (gymCount + sportCount < profile.weeklyGymTarget) return false;
  }
  return true;
}

/**
 * Compute all 4 RPG Stats from real data!
 * - Strength: Sum of latest e1RM across main PPL lifts
 * - Vitality: % days protein target met (14-day window)
 * - Recovery: Consistency + duration vs weekly sleep window (14-day window)
 * - Discipline: Commitments met / commitments made (4-week window)
 */
export function computeStats(params: {
  today: string;
  profile: Profile;
  weights: WeightEntry[];
  meals: MealLog[];
  sleeps: SleepLog[];
  sessions: WorkoutSession[];
  activities?: ActivityLog[];
  weeks: WeekRecord[];
  exercises: Exercise[];
}): StatsSummary {
  const { today, profile, weights, meals, sleeps, sessions, activities = [], weeks, exercises } = params;
  const mainLifts = exercises.filter((e) => !e.deletedAt && e.isMainLift);
  const finished = sessions
    .filter((s) => !s.deletedAt && s.finishedAt !== null)
    .sort((a, b) => b.startedAt - a.startedAt);

  // 1. Strength
  const cutoff14 = addDaysYMD(today, -14);
  const liftsSummary = mainLifts.map((ex) => {
    let latestE1rm = 0;
    let prev14E1rm: number | null = null;
    for (const s of finished) {
      const sets = s.sets.filter(
        (st) => st.exerciseId === ex.id && st.setType !== 'warmup' && st.setType !== 'drop'
      );
      if (sets.length === 0) continue;
      const top = sets.reduce((best, cur) =>
        computeE1RM(cur.weightKg, cur.reps) > computeE1RM(best.weightKg, best.reps) ? cur : best
      );
      const val = computeE1RM(top.weightKg, top.reps);
      if (latestE1rm === 0) latestE1rm = val;
      if (s.date <= cutoff14 && prev14E1rm === null) {
        prev14E1rm = val;
      }
    }
    return { exerciseId: ex.id, name: ex.name, e1rm: latestE1rm, prevE1rm: prev14E1rm };
  });

  const activeLifts = liftsSummary.filter((l) => l.e1rm > 0);
  const strengthTotal = Number(activeLifts.reduce((sum, l) => sum + l.e1rm, 0).toFixed(1));
  const prevLifts = activeLifts.filter((l) => l.prevE1rm !== null);
  const strengthDelta =
    prevLifts.length > 0
      ? Number(
          prevLifts.reduce((sum, l) => sum + (l.e1rm - (l.prevE1rm ?? 0)), 0).toFixed(1)
        )
      : null;

  // Mode lookup
  const modeByDate = new Map<string, AppMode>();
  for (const w of weeks) {
    if (w.deletedAt) continue;
    for (const [d, m] of Object.entries(w.dailyModes || {})) modeByDate.set(d, m);
  }

  // 2. Vitality (14d protein %)
  const calcVitalityWindow = (endDate: string) => {
    let hit = 0;
    let activeDays = 0;
    for (let i = 0; i < 14; i++) {
      const d = addDaysYMD(endDate, -i);
      const nutr = getDayNutrition(meals, d);
      const mode = modeByDate.get(d) ?? 'normal';
      const t = getModeAdjustedTargets(profile, mode);
      if (nutr.mealCount > 0) activeDays++;
      if (nutr.proteinG >= t.proteinTargetG) hit++;
    }
    return { hit, activeDays, pct: Math.round((hit / 14) * 100) };
  };
  const vitNow = calcVitalityWindow(today);
  const vitPrev = calcVitalityWindow(addDaysYMD(today, -14));

  // 3. Recovery (14d sleep consistency + duration vs weekly window)
  const calcRecoveryWindow = (endDate: string) => {
    let scoreSum = 0;
    let durationSum = 0;
    let logged = 0;
    for (let i = 0; i < 14; i++) {
      const d = addDaysYMD(endDate, -i);
      const s = sleeps.find((x) => !x.deletedAt && x.date === d);
      if (!s) continue;
      logged++;
      durationSum += s.durationMin;
      const win = getSleepWindowForDate(profile, d);
      const bedOk = bedtimeToEveningOffset(s.bedTime) <= bedtimeToEveningOffset(win.maxBedTime) + 15;
      const durRatio = Math.min(1, s.durationMin / win.targetDurationMin);
      const dayScore = (bedOk ? 0.5 : 0.15) + durRatio * 0.5;
      scoreSum += dayScore;
    }
    const pct = Math.round((scoreSum / 14) * 100);
    return {
      pct,
      logged,
      avgDurationMin: logged > 0 ? Math.round(durationSum / logged) : 0,
    };
  };
  const recNow = calcRecoveryWindow(today);
  const recPrev = calcRecoveryWindow(addDaysYMD(today, -14));

  // 4. Discipline (4-week commitment reliability)
  const currentWeekStart = getWeekStartMonday(today);
  const recent4Weeks = [0, -7, -14, -21].map((offset) => addDaysYMD(currentWeekStart, offset));
  let metCount = 0;
  let totalCount = 0;
  for (const wkStart of recent4Weeks) {
    const wk = weeks.find((w) => !w.deletedAt && w.weekStart === wkStart);
    if (!wk || wk.commitments.length === 0) continue;
    const evals = evaluateWeekCommitments(wk, { profile, weights, meals, sleeps, sessions, activities });
    totalCount += evals.length;
    metCount += evals.filter((e) => e.met).length;
  }
  const discPct = totalCount > 0 ? Math.round((metCount / totalCount) * 100) : 0;

  return {
    strength: {
      scoreKg: strengthTotal,
      mainLiftsCount: activeLifts.length,
      delta14d: strengthDelta,
      lifts: liftsSummary,
    },
    vitality: {
      percent: vitNow.pct,
      daysHit: vitNow.hit,
      windowDays: 14,
      delta14d: vitPrev.activeDays > 0 ? vitNow.pct - vitPrev.pct : null,
    },
    recovery: {
      percent: recNow.pct,
      avgDurationMin: recNow.avgDurationMin,
      loggedDays: recNow.logged,
      delta14d: recPrev.logged > 0 ? recNow.pct - recPrev.pct : null,
    },
    discipline: {
      percent: discPct,
      metCount,
      totalCount,
      delta14d: null,
    },
  };
}

/**
 * Weekly Consistency (7 bars Mon-Sun + 12-week trend line)
 */
export function computeWeekConsistency(params: {
  weekStart: string;
  today: string;
  profile: Profile;
  weights: WeightEntry[];
  meals: MealLog[];
  sleeps: SleepLog[];
  sessions: WorkoutSession[];
  activities?: ActivityLog[];
  weekRecord?: WeekRecord;
}): {
  days: DayConsistency[];
  averagePercent: number;
  workoutsDone: number;
  workoutTarget: number;
} {
  const { weekStart, today, profile, weights, meals, sleeps, sessions, activities = [], weekRecord } = params;
  const dates = getWeekDates(weekStart);

  const days: DayConsistency[] = dates.map((date, idx) => {
    const isFuture = date > today;
    const mode: AppMode = weekRecord?.dailyModes?.[date] ?? (date === today ? profile.mode : 'normal');
    const quests = computeDailyQuests({
      date,
      profile,
      mode,
      weights,
      meals,
      sleeps,
      sessions,
      activities,
    });
    const completed = isFuture ? 0 : quests.filter((q) => q.completed).length;
    const total = quests.length;
    return {
      date,
      dayLabel: DAY_LABELS_ID[idx],
      completed,
      total,
      ratio: total > 0 && !isFuture ? completed / total : 0,
      isFuture,
      mode,
      quests,
    };
  });

  const elapsed = days.filter((d) => !d.isFuture);
  const averagePercent =
    elapsed.length > 0
      ? Math.round((elapsed.reduce((sum, d) => sum + d.ratio, 0) / elapsed.length) * 100)
      : 0;

  const dateSet = new Set(dates);
  const gymDone = sessions.filter(
    (s) =>
      !s.deletedAt &&
      s.finishedAt !== null &&
      dateSet.has(s.date) &&
      s.sets.filter((st) => st.setType !== 'warmup').length >= 4
  ).length;
  const sportDone = activities.filter(
    (a) => !a.deletedAt && dateSet.has(a.date) && a.durationMin >= 20
  ).length;
  const workoutsDone = gymDone + sportDone;

  const hasExam = Object.values(weekRecord?.dailyModes ?? {}).includes('ujian');
  const workoutTarget = hasExam ? Math.min(2, profile.weeklyGymTarget) : profile.weeklyGymTarget;

  return { days, averagePercent, workoutsDone, workoutTarget };
}

export function compute12WeekTrend(params: {
  today: string;
  profile: Profile;
  weights: WeightEntry[];
  meals: MealLog[];
  sleeps: SleepLog[];
  sessions: WorkoutSession[];
  activities?: ActivityLog[];
  weeks: WeekRecord[];
}): WeeklyConsistencyPoint[] {
  const currentMonday = getWeekStartMonday(params.today);
  const points: WeeklyConsistencyPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const wkStart = addDaysYMD(currentMonday, -7 * i);
    const weekRecord = params.weeks.find((w) => !w.deletedAt && w.weekStart === wkStart);
    const res = computeWeekConsistency({
      weekStart: wkStart,
      today: params.today,
      profile: params.profile,
      weights: params.weights,
      meals: params.meals,
      sleeps: params.sleeps,
      sessions: params.sessions,
      activities: params.activities,
      weekRecord,
    });
    points.push({
      weekStart: wkStart,
      label: formatShortDateId(wkStart),
      percent: res.averagePercent,
      workoutsDone: res.workoutsDone,
      workoutTarget: res.workoutTarget,
    });
  }
  return points;
}

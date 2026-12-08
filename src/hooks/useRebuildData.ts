import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureInitialized } from '../db/database';
import {
  compute12WeekTrend,
  computeDailyQuests,
  computeLevelProgress,
  computeStats,
  computeWeekConsistency,
  computeWeightEta,
  computeWeightTrend,
  deriveXpEvents,
  evaluateWeekCommitments,
  getDayNutrition,
  getModeAdjustedTargets,
  getSleepWindowForDate,
  isComebackDay,
  shouldOfferGymUpgrade,
} from '../domain/calculations';
import {
  calculateSleepDurationMin,
  getLogicalDate,
  getWeekStartMonday,
} from '../domain/dates';
import { getPresetCommitments, uuid } from '../domain/seed';
import { estimateMealWithGemini } from '../services/gemini';
import type {
  AppMode,
  MealLog,
  MealLogItem,
  PplDayKey,
  Profile,
  WeeklyCommitment,
  WorkoutSession,
} from '../types/domain';

export interface ToastMessage {
  id: string;
  tag: string;
  text: string;
  undo?: () => Promise<void>;
  durationMs: number;
}

export function useRebuildData() {
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [levelUpBanner, setLevelUpBanner] = useState<{ level: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevLevelRef = useRef<number | null>(null);

  useEffect(() => {
    ensureInitialized().then(() => setReady(true));
  }, []);

  const showToast = (tag: string, text: string, undo?: () => Promise<void>) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const durationMs = undo ? 5000 : 2500;
    const id = uuid();
    setToast({ id, tag, text, undo, durationMs });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, durationMs);
  };

  const dismissToast = () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  };

  const profile = useLiveQuery(() => db.profile.get('default-profile'), []);
  const program = useLiveQuery(() => db.program.get('default-program'), []);
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const foods = useLiveQuery(() => db.foods.toArray(), []) ?? [];
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  const meals = useLiveQuery(() => db.meals.toArray(), []) ?? [];
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const sleeps = useLiveQuery(() => db.sleeps.toArray(), []) ?? [];
  const weeks = useLiveQuery(() => db.weeks.toArray(), []) ?? [];
  const metaList = useLiveQuery(() => db.meta.toArray(), []) ?? [];

  const today = useMemo(
    () => getLogicalDate(new Date(), profile?.dayBoundaryHour ?? 4),
    [profile?.dayBoundaryHour]
  );
  const currentWeekStart = useMemo(() => getWeekStartMonday(today), [today]);

  const activeWeights = useMemo(
    () => weights.filter((w) => w.deletedAt === null).sort((a, b) => a.date.localeCompare(b.date)),
    [weights]
  );
  const activeMeals = useMemo(
    () => meals.filter((m) => m.deletedAt === null).sort((a, b) => b.loggedAt - a.loggedAt),
    [meals]
  );
  const activeFoods = useMemo(
    () => foods.filter((f) => f.deletedAt === null).sort((a, b) => b.useCount - a.useCount),
    [foods]
  );
  const activeTemplates = useMemo(
    () => templates.filter((t) => t.deletedAt === null).sort((a, b) => b.lastUsedAt - a.lastUsedAt),
    [templates]
  );
  const activeExercises = useMemo(
    () => exercises.filter((e) => e.deletedAt === null).sort((a, b) => a.sortOrder - b.sortOrder),
    [exercises]
  );
  const activeSessions = useMemo(
    () => sessions.filter((s) => s.deletedAt === null).sort((a, b) => b.startedAt - a.startedAt),
    [sessions]
  );
  const activeSleeps = useMemo(
    () => sleeps.filter((s) => s.deletedAt === null).sort((a, b) => b.date.localeCompare(a.date)),
    [sleeps]
  );
  const activeWeeks = useMemo(
    () => weeks.filter((w) => w.deletedAt === null).sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [weeks]
  );

  const activeWorkoutSession = useMemo(
    () => activeSessions.find((s) => s.finishedAt === null) ?? null,
    [activeSessions]
  );

  const currentWeekRecord = useMemo(
    () => activeWeeks.find((w) => w.weekStart === currentWeekStart),
    [activeWeeks, currentWeekStart]
  );

  const todayMode: AppMode =
    currentWeekRecord?.dailyModes?.[today] ?? profile?.mode ?? 'normal';

  const trend = useMemo(() => computeWeightTrend(activeWeights), [activeWeights]);
  const weightEta = useMemo(
    () =>
      computeWeightEta(
        trend,
        profile?.targetWeightKg ?? 60,
        profile?.pace ?? 'steady'
      ),
    [trend, profile?.targetWeightKg, profile?.pace]
  );

  const todayNutrition = useMemo(() => getDayNutrition(activeMeals, today), [activeMeals, today]);
  const todayWeight = useMemo(
    () => activeWeights.find((w) => w.date === today) ?? null,
    [activeWeights, today]
  );
  const latestWeight = activeWeights.length > 0 ? activeWeights[activeWeights.length - 1] : null;
  const todaySleep = useMemo(
    () => activeSleeps.find((s) => s.date === today) ?? null,
    [activeSleeps, today]
  );
  const latestSleep = activeSleeps.length > 0 ? activeSleeps[0] : null;

  const sleepWindow = useMemo(
    () => (profile ? getSleepWindowForDate(profile, today) : null),
    [profile, today]
  );

  const comeback = useMemo(
    () => isComebackDay(today, activeWeights, activeMeals, activeSleeps, activeSessions),
    [today, activeWeights, activeMeals, activeSleeps, activeSessions]
  );

  const todayQuests = useMemo(() => {
    if (!profile) return [];
    return computeDailyQuests({
      date: today,
      profile,
      mode: todayMode,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
      showComeback: comeback,
    });
  }, [profile, today, todayMode, activeWeights, activeMeals, activeSleeps, activeSessions, comeback]);

  const xpEvents = useMemo(() => {
    if (!profile) return [];
    return deriveXpEvents({
      profile,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
      weeks: activeWeeks,
      exercises: activeExercises,
    });
  }, [profile, activeWeights, activeMeals, activeSleeps, activeSessions, activeWeeks, activeExercises]);

  const totalXp = useMemo(
    () => xpEvents.reduce((sum, ev) => sum + ev.amount, 0),
    [xpEvents]
  );
  const levelProgress = useMemo(() => computeLevelProgress(totalXp), [totalXp]);

  // Trigger Level-Up Overlay when level increases during active session
  useEffect(() => {
    if (!ready || !profile?.onboardingDone) return;
    if (prevLevelRef.current !== null && levelProgress.level > prevLevelRef.current) {
      setLevelUpBanner({ level: levelProgress.level });
      const t = window.setTimeout(() => setLevelUpBanner(null), 1500);
      prevLevelRef.current = levelProgress.level;
      return () => window.clearTimeout(t);
    }
    prevLevelRef.current = levelProgress.level;
  }, [levelProgress.level, ready, profile?.onboardingDone]);

  const stats = useMemo(() => {
    if (!profile) return null;
    return computeStats({
      today,
      profile,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
      weeks: activeWeeks,
      exercises: activeExercises,
    });
  }, [profile, today, activeWeights, activeMeals, activeSleeps, activeSessions, activeWeeks, activeExercises]);

  const weekConsistency = useMemo(() => {
    if (!profile) return null;
    return computeWeekConsistency({
      weekStart: currentWeekStart,
      today,
      profile,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
      weekRecord: currentWeekRecord,
    });
  }, [profile, currentWeekStart, today, activeWeights, activeMeals, activeSleeps, activeSessions, currentWeekRecord]);

  const trend12Weeks = useMemo(() => {
    if (!profile) return [];
    return compute12WeekTrend({
      today,
      profile,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
      weeks: activeWeeks,
    });
  }, [profile, today, activeWeights, activeMeals, activeSleeps, activeSessions, activeWeeks]);

  const commitmentEvals = useMemo(() => {
    if (!profile || !currentWeekRecord) return [];
    return evaluateWeekCommitments(currentWeekRecord, {
      profile,
      weights: activeWeights,
      meals: activeMeals,
      sleeps: activeSleeps,
      sessions: activeSessions,
    });
  }, [profile, currentWeekRecord, activeWeights, activeMeals, activeSleeps, activeSessions]);

  const offerGymUpgrade = useMemo(() => {
    if (!profile) return false;
    return shouldOfferGymUpgrade(currentWeekStart, profile, activeSessions, currentWeekRecord);
  }, [profile, currentWeekStart, activeSessions, currentWeekRecord]);

  const adjustedTargets = useMemo(
    () => (profile ? getModeAdjustedTargets(profile, todayMode) : null),
    [profile, todayMode]
  );

  const metaMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of metaList) map[m.key] = m.value;
    return map;
  }, [metaList]);

  const lastBackupAt = metaMap.lastBackupAt ? Number(metaMap.lastBackupAt) : null;
  const needsBackupReminder =
    lastBackupAt === null
      ? activeWeights.length + activeMeals.length + activeSessions.length >= 5
      : Date.now() - lastBackupAt > 7 * 24 * 60 * 60 * 1000;

  // Auto-process offline pending_ai meals when online & API key is present
  const processingPendingRef = useRef(false);
  useEffect(() => {
    const processPending = async () => {
      if (processingPendingRef.current) return;
      if (!profile?.geminiApiKey?.trim()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const pending = activeMeals.filter((m) => m.status === 'pending_ai');
      if (pending.length === 0) return;

      processingPendingRef.current = true;
      let resolvedCount = 0;
      for (const meal of pending) {
        try {
          const items = await estimateMealWithGemini(meal.rawText, profile.geminiApiKey);
          await db.meals.update(meal.id, {
            items,
            status: 'ok',
            updatedAt: Date.now(),
          });
          resolvedCount++;
        } catch {
          // Keep queued if still failing
        }
      }
      processingPendingRef.current = false;
      if (resolvedCount > 0) {
        showToast('SYSTEM', `${resolvedCount} catatan makan offline selesai diestimasi.`);
      }
    };

    processPending();
    window.addEventListener('online', processPending);
    return () => window.removeEventListener('online', processPending);
  }, [activeMeals, profile?.geminiApiKey]);

  // --- ACTIONS ---

  const updateProfile = async (patch: Partial<Profile>) => {
    const cur = await db.profile.get('default-profile');
    if (!cur) return;
    await db.profile.put({ ...cur, ...patch, updatedAt: Date.now() });
  };

  const logWeight = async (kg: number, date: string = today) => {
    const cleanKg = Number(kg.toFixed(1));
    const existing = await db.weights.where('date').equals(date).filter((w) => !w.deletedAt).first();
    const isFirstToday = !existing;
    const now = Date.now();
    if (existing) {
      await db.weights.update(existing.id, { kg: cleanKg, loggedAt: now, updatedAt: now });
    } else {
      await db.weights.put({
        id: uuid(),
        date,
        kg: cleanKg,
        loggedAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }
    showToast(
      isFirstToday ? 'QUEST COMPLETE' : 'UPDATED',
      isFirstToday ? `Timbang pagi ${cleanKg.toFixed(1)} kg · +5 XP` : `Berat diperbarui: ${cleanKg.toFixed(1)} kg`
    );
  };

  const logSleep = async (bedTime: string, wakeTime: string, date: string = today) => {
    const durationMin = calculateSleepDurationMin(bedTime, wakeTime);
    const existing = await db.sleeps.where('date').equals(date).filter((s) => !s.deletedAt).first();
    const now = Date.now();
    if (existing) {
      await db.sleeps.update(existing.id, { bedTime, wakeTime, durationMin, updatedAt: now });
    } else {
      await db.sleeps.put({
        id: uuid(),
        date,
        bedTime,
        wakeTime,
        durationMin,
        updatedAt: now,
        deletedAt: null,
      });
    }
    const hrs = (durationMin / 60).toFixed(1);
    showToast('SLEEP LOGGED', `${bedTime} → ${wakeTime} (${hrs} jam)`);
  };

  const logMeal = async (params: {
    items: MealLogItem[];
    rawText: string;
    source: MealLog['source'];
    status?: MealLog['status'];
    templateName?: string;
    date?: string;
  }) => {
    const date = params.date ?? today;
    const now = Date.now();
    const prevNutrition = getDayNutrition(activeMeals, date);
    const meal: MealLog = {
      id: uuid(),
      date,
      loggedAt: now,
      items: params.items,
      rawText: params.rawText,
      status: params.status ?? 'ok',
      source: params.source,
      templateName: params.templateName,
      updatedAt: now,
      deletedAt: null,
    };
    await db.meals.put(meal);

    if (meal.status === 'pending_ai') {
      showToast('QUEUED', 'Diestimasi otomatis saat online.');
      return meal;
    }

    const addedProt = Math.round(params.items.reduce((s, i) => s + i.proteinG, 0));
    const newProt = prevNutrition.proteinG + addedProt;
    const protTarget = adjustedTargets?.proteinTargetG ?? 120;

    if (prevNutrition.proteinG < protTarget && newProt >= protTarget) {
      showToast('QUEST COMPLETE', `Protein ${newProt}g · +20 XP`);
    } else {
      const mealNum = prevNutrition.mealCount + 1;
      const xpNote = mealNum <= 4 ? ' · +5 XP' : '';
      showToast('FUEL LOGGED', `+${addedProt}g protein${xpNote}`);
    }
    return meal;
  };

  const softDeleteMeal = async (mealId: string) => {
    await db.meals.update(mealId, { deletedAt: Date.now(), updatedAt: Date.now() });
    showToast('DELETED', 'Catatan makan dihapus.', async () => {
      await db.meals.update(mealId, { deletedAt: null, updatedAt: Date.now() });
      showToast('SYSTEM', 'Catatan makan dikembalikan.');
    });
  };

  const setAppMode = async (mode: AppMode) => {
    await updateProfile({ mode });
    const existingWeek = await db.weeks.where('weekStart').equals(currentWeekStart).first();
    const now = Date.now();
    if (existingWeek) {
      await db.weeks.update(existingWeek.id, {
        dailyModes: { ...existingWeek.dailyModes, [today]: mode },
        updatedAt: now,
      });
    } else {
      await db.weeks.put({
        id: uuid(),
        weekStart: currentWeekStart,
        commitments: getPresetCommitments(profile?.weeklyGymTarget ?? 3).slice(0, 3),
        dailyModes: { [today]: mode },
        updatedAt: now,
        deletedAt: null,
      });
    }
    const modeMsg: Record<AppMode, string> = {
      normal: 'Mode Normal aktif. Target standar.',
      ujian: 'Mode Ujian aktif. Target gym turun ke 2×, beban disesuaikan.',
      sakit: 'Mode Sakit aktif. Fokus pulih, tidak dihitung gagal.',
      libur: 'Mode Libur aktif. Target lebih fleksibel.',
    };
    showToast('MODE', modeMsg[mode]);
  };

  const saveWeeklyCommitments = async (commitments: WeeklyCommitment[]) => {
    const trimmed = commitments.slice(0, 3);
    const existingWeek = await db.weeks.where('weekStart').equals(currentWeekStart).first();
    const now = Date.now();
    if (existingWeek) {
      await db.weeks.update(existingWeek.id, { commitments: trimmed, updatedAt: now });
    } else {
      await db.weeks.put({
        id: uuid(),
        weekStart: currentWeekStart,
        commitments: trimmed,
        dailyModes: {},
        updatedAt: now,
        deletedAt: null,
      });
    }
    showToast('COMMITMENTS', `${trimmed.length} komitmen minggu ini dikunci.`);
  };

  const respondGymUpgrade = async (accept: boolean) => {
    if (accept && profile) {
      const nextTarget = Math.min(6, profile.weeklyGymTarget + 1);
      await updateProfile({ weeklyGymTarget: nextTarget });
      if (currentWeekRecord) {
        const updated = currentWeekRecord.commitments.map((c) =>
          c.key === 'gym'
            ? { ...c, target: nextTarget, label: `Gym ${nextTarget}× minggu ini` }
            : c
        );
        await db.weeks.update(currentWeekRecord.id, {
          commitments: updated,
          upgradePromptDismissed: true,
          updatedAt: Date.now(),
        });
      }
      showToast('SYSTEM', `Target gym naik ke ${nextTarget}×/minggu.`);
    } else if (currentWeekRecord) {
      await db.weeks.update(currentWeekRecord.id, {
        upgradePromptDismissed: true,
        updatedAt: Date.now(),
      });
      showToast('SYSTEM', 'Target gym tetap dipertahankan.');
    }
  };

  const startWorkoutSession = async (overrideDayKey?: PplDayKey): Promise<WorkoutSession> => {
    if (activeWorkoutSession) return activeWorkoutSession;
    const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
    const dayKey = overrideDayKey ?? pplOrder[(program?.nextDayIndex ?? 0) % 3];
    const now = Date.now();
    const session: WorkoutSession = {
      id: uuid(),
      date: today,
      dayKey,
      startedAt: now,
      finishedAt: null,
      sets: [],
      usedRdl: dayKey === 'legs' ? Boolean(program?.legsUseRdlNext) : undefined,
      updatedAt: now,
      deletedAt: null,
    };
    await db.sessions.put(session);
    return session;
  };

  const finishWorkoutSession = async (sessionId: string) => {
    const sess = await db.sessions.get(sessionId);
    if (!sess) return;
    const now = Date.now();
    await db.sessions.update(sessionId, { finishedAt: now, updatedAt: now });

    // Clear rest timer
    await db.meta.delete('restTimerEndAt');

    // Advance rolling PPL queue
    const curProg = await db.program.get('default-program');
    if (curProg) {
      const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
      const finishedIdx = pplOrder.indexOf(sess.dayKey);
      const nextIdx = (finishedIdx + 1) % 3;
      const nextRdl = sess.dayKey === 'legs' ? !curProg.legsUseRdlNext : curProg.legsUseRdlNext;
      await db.program.put({
        ...curProg,
        nextDayIndex: nextIdx,
        legsUseRdlNext: nextRdl,
        updatedAt: now,
      });
    }

    const workingSets = sess.sets.filter((s) => s.setType !== 'warmup').length;
    if (workingSets >= 4) {
      showToast('WORKOUT COMPLETE', `${sess.dayKey.toUpperCase()} (${workingSets} set) · +50 XP`);
    } else {
      showToast('WORKOUT SAVED', `${sess.dayKey.toUpperCase()} tersimpan (${workingSets} set).`);
    }
  };

  const discardWorkoutSession = async (sessionId: string) => {
    await db.sessions.update(sessionId, { deletedAt: Date.now(), updatedAt: Date.now() });
    await db.meta.delete('restTimerEndAt');
    showToast('CANCELLED', 'Sesi workout dibatalkan.', async () => {
      await db.sessions.update(sessionId, { deletedAt: null, updatedAt: Date.now() });
      showToast('SYSTEM', 'Sesi workout dipulihkan.');
    });
  };

  return {
    ready,
    today,
    currentWeekStart,
    profile,
    program,
    weights: activeWeights,
    foods: activeFoods,
    templates: activeTemplates,
    meals: activeMeals,
    exercises: activeExercises,
    sessions: activeSessions,
    sleeps: activeSleeps,
    weeks: activeWeeks,
    activeWorkoutSession,
    currentWeekRecord,
    todayMode,
    trend,
    weightEta,
    todayNutrition,
    todayWeight,
    latestWeight,
    todaySleep,
    latestSleep,
    sleepWindow,
    comeback,
    todayQuests,
    xpEvents,
    levelProgress,
    stats,
    weekConsistency,
    trend12Weeks,
    commitmentEvals,
    offerGymUpgrade,
    adjustedTargets,
    metaMap,
    lastBackupAt,
    needsBackupReminder,
    toast,
    levelUpBanner,
    dismissLevelUp: () => setLevelUpBanner(null),
    showToast,
    dismissToast,
    updateProfile,
    logWeight,
    logSleep,
    logMeal,
    softDeleteMeal,
    setAppMode,
    saveWeeklyCommitments,
    respondGymUpgrade,
    startWorkoutSession,
    finishWorkoutSession,
    discardWorkoutSession,
  };
}

export type RebuildStore = ReturnType<typeof useRebuildData>;

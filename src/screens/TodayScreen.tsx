import React, { useState } from 'react';
import { Check, ChevronRight, Dumbbell, Moon, Scale, Utensils } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import { formatShortDateId, getJakartaParts, getJakartaTimeHHMM } from '../domain/dates';
import type { PplDayKey } from '../types/domain';
import type { QuickLogView } from '../components/QuickLogSheet';

const DAY_NAMES: Record<PplDayKey, string> = {
  push: 'Push Day',
  pull: 'Pull Day',
  legs: 'Legs Day',
};

const WEEKDAY_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const TodayScreen: React.FC<{
  store: RebuildStore;
  onOpenQuickLog: (view: QuickLogView) => void;
  onGoFuel: () => void;
  onGoTrain: () => void;
  onGoStatus: () => void;
}> = ({ store, onOpenQuickLog, onGoFuel, onGoTrain, onGoStatus }) => {
  const { hour, weekday } = getJakartaParts();
  const contextPhase: 'morning' | 'fuel' | 'train' | 'night' =
    hour >= 4 && hour < 12
      ? 'morning'
      : hour >= 12 && hour < 16
        ? 'fuel'
        : hour >= 16 && hour < 21
          ? 'train'
          : 'night';

  const defaultKg =
    store.todayWeight?.kg ?? store.latestWeight?.kg ?? store.profile?.startWeightKg ?? 70;
  const [quickKg, setQuickKg] = useState<number>(defaultKg);
  const [quickWake, setQuickWake] = useState<string>(
    store.todaySleep?.wakeTime ?? getJakartaTimeHHMM()
  );

  const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
  const nextDayKey =
    store.activeWorkoutSession?.dayKey ?? pplOrder[(store.program?.nextDayIndex ?? 0) % 3];
  const nextExercisesCount = store.exercises.filter((e) => {
    if (e.dayKey !== nextDayKey || e.optional) return false;
    if (nextDayKey === 'legs' && e.alternateGroup === 'legs_hinge') {
      return store.program?.legsUseRdlNext ? e.id === 'ex-rdl' : e.id === 'ex-deadlift';
    }
    return true;
  }).length;

  const targets = store.adjustedTargets;
  const nutrition = store.todayNutrition;
  const protTarget = targets?.proteinTargetG ?? 120;
  const protPct = Math.min(100, Math.round((nutrition.proteinG / Math.max(1, protTarget)) * 100));
  const questsDone = store.todayQuests.filter((q) => q.completed).length;
  const questsTotal = store.todayQuests.length;

  const handleQuestTap = (key: string) => {
    if (key === 'weigh') onOpenQuickLog('weight');
    else if (key === 'sleep') onOpenQuickLog('sleep');
    else if (key === 'protein' || key === 'meals') onGoFuel();
    else onOpenQuickLog('menu');
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Subtle Top Date & Day Progress Micro-header */}
      <div className="flex items-end justify-between px-0.5 pt-0.5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B6B6B]">
            {WEEKDAY_FULL_ID[weekday]} · {formatShortDateId(store.today)}
          </div>
          <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight text-[#EDEDED]">
            Today
          </h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-[8px] border border-[#262626] bg-[#121212] px-2.5 py-1.5">
          <span className="font-mono text-[10px] text-[#A1A1A1]">QUEST</span>
          <span className="font-mono-num text-[12px] font-semibold text-[#5A88B8]">
            {questsDone}/{questsTotal}
          </span>
        </div>
      </div>

      {/* Comeback Banner */}
      {store.comeback && (
        <div className="rounded-[10px] border border-[#5A88B8]/55 bg-[#223E5B]/40 p-4">
          <div className="font-mono text-[11px] tracking-wider text-[#5A88B8]">
            [SYSTEM] Welcome back.
          </div>
          <p className="mt-1 text-[13px] text-[#EDEDED] leading-relaxed">
            Tidak ada streak yang putus. Selesaikan satu aksi kecil hari ini dan hari ini dihitung
            menang.
          </p>
        </div>
      )}

      {/* Weight Trend Empty State (< 3 weigh-ins) */}
      {store.weights.length < 3 && (
        <button
          type="button"
          onClick={() => onOpenQuickLog('weight')}
          className="pressable flex w-full items-center justify-between card-surface px-3.5 py-3 text-left"
        >
          <span className="font-mono text-[11px] text-[#A1A1A1]">
            <span className="text-[#5A88B8]">[SYSTEM]</span> Trend muncul setelah 3 kali timbang.
          </span>
          <span className="font-mono-num text-[11px] font-medium text-[#EDEDED] shrink-0 ml-2 rounded bg-[#1A1A1A] px-2 py-0.5">
            {store.weights.length}/3
          </span>
        </button>
      )}

      {/* Contextual Hero Action Card */}
      <section className="card-surface p-4">
        {contextPhase === 'morning' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium tracking-widest text-[#5A88B8]">
                [MORNING]
              </span>
              <span className="font-mono text-[10px] text-[#6B6B6B]">≤ 10 DETIK</span>
            </div>

            {/* Inline 1-tap Weigh-in */}
            <div className="flex items-center justify-between gap-2 card-inset px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#161618] border border-[#242428] shrink-0">
                  <Scale className="h-4 w-4 text-[#A1A1A1]" />
                </div>
                <span className="text-[14px] font-medium text-[#EDEDED]">Timbang</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuickKg((v) => Number((v - 0.1).toFixed(1)))}
                  className="btn-secondary h-9 w-8 flex items-center justify-center font-mono text-[14px] text-[#A1A1A1]"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuickLog('weight')}
                  className="min-w-[74px] rounded-[7px] border border-[#262626] bg-[#121212] px-2 py-1.5 text-center font-mono-num text-[14px] font-semibold text-[#EDEDED]"
                >
                  {(store.todayWeight?.kg ?? quickKg).toFixed(1)}
                  <span className="text-[11px] font-normal text-[#6B6B6B]"> kg</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickKg((v) => Number((v + 0.1).toFixed(1)))}
                  className="btn-secondary h-9 w-8 flex items-center justify-center font-mono text-[14px] text-[#A1A1A1]"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => store.logWeight(quickKg)}
                  aria-label="Simpan berat"
                  className={`pressable flex h-9 w-9 items-center justify-center rounded-[7px] border ${
                    store.todayWeight
                      ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                      : 'border-[#5A88B8]/40 bg-[#1A1A1A] text-[#5A88B8]'
                  }`}
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Inline 1-tap Wake-up */}
            <div className="flex items-center justify-between gap-2 card-inset px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-[7px] bg-[#161618] border border-[#242428] shrink-0">
                  <Moon className="h-4 w-4 text-[#A1A1A1]" />
                </div>
                <span className="text-[14px] font-medium text-[#EDEDED]">Bangun</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={store.todaySleep?.wakeTime ?? quickWake}
                  onChange={(e) => setQuickWake(e.target.value)}
                  className="rounded-[7px] border border-[#262626] bg-[#121212] px-2.5 py-1 font-mono-num text-[16px] text-[#EDEDED] outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    store.logSleep(
                      store.todaySleep?.bedTime ?? store.latestSleep?.bedTime ?? '01:00',
                      quickWake
                    )
                  }
                  aria-label="Simpan jam bangun"
                  className={`pressable flex h-9 w-9 items-center justify-center rounded-[7px] border ${
                    store.todaySleep
                      ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                      : 'border-[#5A88B8]/40 bg-[#1A1A1A] text-[#5A88B8]'
                  }`}
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {contextPhase === 'fuel' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium tracking-widest text-[#5A88B8]">
                [FUEL CHECK]
              </span>
              <span className="font-mono-num text-[11px] text-[#A1A1A1]">
                {nutrition.proteinG}/{protTarget} g protein
              </span>
            </div>
            <div className="h-[6px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5A88B8] transition-system"
                style={{ width: `${protPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="text-[13px] text-[#A1A1A1]">
                Kalori{' '}
                <span className="font-mono-num font-medium text-[#EDEDED]">
                  {nutrition.kcalMin}–{nutrition.kcalMax}
                </span>
                <span className="text-[#6B6B6B]"> / {targets?.kcalMin}–{targets?.kcalMax}</span>
              </div>
              <button
                type="button"
                onClick={onGoFuel}
                className="btn-primary flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] font-medium"
              >
                <Utensils className="h-3.5 w-3.5" />
                CATAT
              </button>
            </div>
          </div>
        )}

        {contextPhase === 'train' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium tracking-widest text-[#5A88B8]">
                [TRAIN WINDOW]
              </span>
              <span className="font-mono-num text-[11px] text-[#A1A1A1]">
                {store.weekConsistency?.workoutsDone ?? 0}/
                {store.weekConsistency?.workoutTarget ?? 3} minggu ini
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[18px] font-semibold tracking-tight text-[#EDEDED]">
                  {DAY_NAMES[nextDayKey]}
                </div>
                <div className="mt-0.5 text-[12.5px] text-[#A1A1A1]">
                  {nextExercisesCount} latihan inti · Antrean PPL
                </div>
              </div>
              <button
                type="button"
                onClick={onGoTrain}
                className="btn-primary flex items-center gap-1.5 px-4 py-2.5 font-mono text-[12px] font-medium"
              >
                <Dumbbell className="h-4 w-4" />
                {store.activeWorkoutSession ? 'LANJUT' : 'MULAI'}
              </button>
            </div>
          </div>
        )}

        {contextPhase === 'night' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium tracking-widest text-[#5A88B8]">
                [NIGHT · SLEEP CAMPAIGN]
              </span>
              <span className="font-mono-num text-[11px] text-[#6B6B6B]">
                Minggu #{store.sleepWindow?.weekNumber ?? 1}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[16px] font-semibold text-[#EDEDED]">
                  Tidur sebelum{' '}
                  <span className="font-mono-num text-[#5A88B8]">
                    {store.sleepWindow?.maxBedTime ?? '03:00'}
                  </span>
                </div>
                <div className="mt-0.5 text-[12px] text-[#A1A1A1]">
                  Bangun ~{store.sleepWindow?.targetWakeTime ?? '09:00'} · +15 XP di window
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenQuickLog('sleep')}
                className="btn-primary px-4 py-2.5 font-mono text-[12px] font-medium"
              >
                CATAT
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Daily Quests Card */}
      <section className="card-surface p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="font-mono text-[11px] tracking-[0.14em] text-[#A1A1A1]">
            {store.comeback ? 'COMEBACK QUEST' : 'DAILY QUESTS'}
          </h2>
          <span className="font-mono-num text-[11px] text-[#6B6B6B]">
            {Math.round((questsDone / Math.max(1, questsTotal)) * 100)}%
          </span>
        </div>

        {/* Thin Quest Progress Line */}
        <div className="mb-3 h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#5A88B8] transition-system"
            style={{ width: `${Math.round((questsDone / Math.max(1, questsTotal)) * 100)}%` }}
          />
        </div>

        <div className="divide-y divide-[#222225]">
          {store.todayQuests.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => handleQuestTap(q.key)}
              className="pressable flex w-full items-center justify-between gap-3 py-3 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`font-mono text-[13px] shrink-0 transition-system ${
                    q.completed ? 'text-[#5A88B8] font-semibold' : 'text-[#6B6B6B]'
                  }`}
                >
                  {q.completed ? '[✓]' : '[ ]'}
                </span>
                <span
                  className={`text-[14.5px] truncate transition-system ${
                    q.completed ? 'text-[#6B6B6B] line-through' : 'text-[#EDEDED]'
                  }`}
                >
                  {q.title}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {q.progressText && (
                  <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono-num text-[11px] text-[#A1A1A1]">
                    {q.progressText}
                  </span>
                )}
                <span
                  className={`font-mono-num text-[11px] font-medium ${
                    q.completed ? 'text-[#5A88B8]' : 'text-[#6B6B6B]'
                  }`}
                >
                  +{q.xp} XP
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Today Snapshot Strip (Fuel + Sleep) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onGoFuel}
          className="pressable card-surface p-3.5 text-left space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-wider text-[#A1A1A1]">PROTEIN</span>
            <span className="font-mono-num text-[10px] text-[#5A88B8]">{protPct}%</span>
          </div>
          <div className="font-mono-num text-[24px] font-semibold leading-none tracking-tight text-[#EDEDED]">
            {nutrition.proteinG}
            <span className="text-[12px] font-normal text-[#6B6B6B]">/{protTarget}g</span>
          </div>
          <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5A88B8] transition-system"
              style={{ width: `${protPct}%` }}
            />
          </div>
          <div className="font-mono-num text-[11px] text-[#6B6B6B]">
            {nutrition.kcalMin}–{nutrition.kcalMax} kkal
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenQuickLog('sleep')}
          className="pressable card-surface p-3.5 text-left space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-wider text-[#A1A1A1]">SLEEP</span>
            <span className="font-mono text-[10px] text-[#6B6B6B]">
              W{store.sleepWindow?.weekNumber ?? 1}
            </span>
          </div>
          <div className="font-mono-num text-[24px] font-semibold leading-none tracking-tight text-[#EDEDED]">
            ≤{store.sleepWindow?.maxBedTime ?? '03:00'}
          </div>
          <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5A88B8] transition-system"
              style={{ width: store.todaySleep ? '100%' : '0%' }}
            />
          </div>
          <div className="font-mono-num text-[11px] text-[#6B6B6B] truncate">
            {store.todaySleep
              ? `${store.todaySleep.bedTime} → ${store.todaySleep.wakeTime}`
              : `Target bangun ${store.sleepWindow?.targetWakeTime ?? '09:00'}`}
          </div>
        </button>
      </div>

      {/* NEXT Workout Card with Visual PPL Queue Strip */}
      <button
        type="button"
        onClick={onGoTrain}
        className="pressable flex w-full items-center justify-between card-surface px-4 py-3.5 text-left"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-widest text-[#5A88B8]">
              {store.activeWorkoutSession ? 'ACTIVE WORKOUT' : 'NEXT SESSION'}
            </span>
            <div className="flex items-center gap-1">
              {pplOrder.map((dk) => (
                <span
                  key={dk}
                  className={`rounded px-1.5 py-[1px] font-mono text-[9px] uppercase ${
                    dk === nextDayKey
                      ? 'bg-[#223E5B] text-[#EDEDED]'
                      : 'bg-[#18181B] text-[#6B6B6B]'
                  }`}
                >
                  {dk[0]}
                </span>
              ))}
            </div>
          </div>
          <div className="text-[15px] font-semibold text-[#EDEDED]">
            {DAY_NAMES[nextDayKey]}{' '}
            <span className="font-normal text-[#A1A1A1]">· {nextExercisesCount} latihan</span>
            {nextDayKey === 'legs' && (
              <span className="font-mono text-[11px] text-[#5A88B8] ml-1.5">
                ({store.program?.legsUseRdlNext ? 'RDL' : 'DL'})
              </span>
            )}
          </div>
        </div>
        <ChevronRight className="h-5 w-5 text-[#6B6B6B] shrink-0" />
      </button>

      {/* Weekly Upgrade Offer (4 consecutive weeks achieved) */}
      {store.offerGymUpgrade && store.profile && (
        <div className="rounded-[10px] border border-[#5A88B8]/60 bg-[#223E5B]/45 p-4 space-y-3">
          <div className="font-mono text-[12px] text-[#EDEDED] leading-relaxed">
            <span className="text-[#5A88B8]">[SYSTEM]</span> {store.profile.weeklyGymTarget}×
            tercapai 4 minggu beruntun. Naikkan komitmen ke {store.profile.weeklyGymTarget + 1}×?
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => store.respondGymUpgrade(true)}
              className="btn-primary flex-1 py-2.5 font-mono text-[12px]"
            >
              Naikkan ke {store.profile.weeklyGymTarget + 1}×
            </button>
            <button
              type="button"
              onClick={() => store.respondGymUpgrade(false)}
              className="btn-secondary flex-1 py-2.5 font-mono text-[12px] text-[#A1A1A1]"
            >
              Tetap {store.profile.weeklyGymTarget}×
            </button>
          </div>
        </div>
      )}

      {/* Subtle Backup Reminder (7 days) */}
      {store.needsBackupReminder && (
        <button
          type="button"
          onClick={onGoStatus}
          className="pressable flex w-full items-center justify-between card-surface px-3.5 py-3 text-left"
        >
          <span className="text-[12px] text-[#A1A1A1]">
            <span className="font-mono text-[11px] text-[#5A88B8]">[BACKUP]</span> Belum buat
            cadangan 7 hari terakhir.
          </span>
          <span className="font-mono text-[11px] font-medium text-[#EDEDED] shrink-0 ml-2">
            EXPORT →
          </span>
        </button>
      )}
    </div>
  );
};

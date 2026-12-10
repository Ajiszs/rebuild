import React from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  Scale,
  Sparkles,
  TrendingDown,
  Utensils,
} from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import { formatShortDateId, getJakartaParts } from '../domain/dates';
import type { AppMode, PplDayKey } from '../types/domain';
import type { QuickLogView } from '../components/QuickLogSheet';
import { AnimatedNumber, ProgressRing } from '../components/MotionPrimitives';

const DAY_NAMES: Record<PplDayKey, string> = {
  push: 'Push Day',
  pull: 'Pull Day',
  legs: 'Legs Day',
};

const MODE_LABELS: Record<AppMode, string> = {
  normal: 'Normal',
  ujian: 'Ujian',
  sakit: 'Sakit',
  libur: 'Libur',
};

const WEEKDAY_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const TodayScreen: React.FC<{
  store: RebuildStore;
  onOpenQuickLog: (view: QuickLogView) => void;
  onGoFuel: () => void;
  onGoTrain: () => void;
  onGoStatus: () => void;
  onOpenSport: () => void;
  onOpenModePicker: () => void;
}> = ({
  store,
  onOpenQuickLog,
  onGoFuel,
  onGoTrain,
  onGoStatus,
  onOpenSport,
  onOpenModePicker,
}) => {
  const { hour, weekday } = getJakartaParts();
  const greeting =
    hour >= 4 && hour < 11
      ? 'Selamat Pagi'
      : hour >= 11 && hour < 15
        ? 'Selamat Siang'
        : hour >= 15 && hour < 19
          ? 'Selamat Sore'
          : 'Selamat Malam';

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
  const kcalMinT = targets?.kcalMin ?? 1800;
  const kcalMaxT = targets?.kcalMax ?? 2000;
  const protPct = Math.min(100, Math.round((nutrition.proteinG / Math.max(1, protTarget)) * 100));
  const kcalMid = (nutrition.kcalMin + nutrition.kcalMax) / 2;
  const kcalPct = Math.min(100, Math.round((kcalMid / Math.max(1, kcalMaxT)) * 100));
  const inKcalRange = kcalMid >= kcalMinT && kcalMid <= kcalMaxT && nutrition.mealCount > 0;

  const questsDone = store.todayQuests.filter((q) => q.completed).length;
  const questsTotal = store.todayQuests.length;
  const todayActivities = store.activities.filter((a) => a.date === store.today);
  const todayGymDone = store.sessions.some((s) => s.date === store.today && s.finishedAt !== null);

  const handleQuestTap = (key: string) => {
    if (key === 'weigh') onOpenQuickLog('weight');
    else if (key === 'sleep') onOpenQuickLog('sleep');
    else if (key === 'protein' || key === 'meals') onGoFuel();
    else onOpenQuickLog('menu');
  };

  const questVisual = (key: string) => {
    switch (key) {
      case 'weigh':
        return { Icon: Scale, bg: '#2563EB' };
      case 'protein':
        return { Icon: Flame, bg: '#F96706' };
      case 'meals':
        return { Icon: Utensils, bg: '#10B981' };
      case 'sleep':
        return { Icon: Moon, bg: '#8B5CF6' };
      default:
        return { Icon: Sparkles, bg: '#F96706' };
    }
  };

  return (
    <div className="pb-6">
      {/* CURVED ATHLETIC HEADER (persis gaya Hello, Eren di referensi) */}
      <header
        className="ath-header px-5 pb-5"
        style={{ paddingTop: 'calc(16px + var(--safe-top))' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-[18px] font-extrabold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Lv{store.levelProgress.level}
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-white/65">
                {WEEKDAY_FULL_ID[weekday]}, {formatShortDateId(store.today)}
              </div>
              <h1 className="text-[20px] font-extrabold tracking-tight text-white truncate">
                {greeting}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenModePicker}
            className="pressable shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-bold text-white"
            style={{
              backgroundColor:
                store.todayMode === 'normal' ? 'rgba(255,255,255,0.12)' : 'var(--accent)',
            }}
          >
            {MODE_LABELS[store.todayMode]}
          </button>
        </div>

        {/* XP Bar + Weight Trend Strip inside Curved Header */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[16px] bg-white/[0.07] px-3.5 py-2.5">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-semibold text-white/75 tabular">
              <span>XP Level {store.levelProgress.level}</span>
              <span>
                {store.levelProgress.xpInLevel}/{store.levelProgress.xpForNext}
              </span>
            </div>
            <div className="mt-1.5 h-[6px] w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-system"
                style={{
                  width: `${store.levelProgress.percent}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenQuickLog('weight')}
            className="pressable shrink-0 flex items-center gap-1.5 rounded-[12px] bg-white/12 px-3 py-2 text-white"
          >
            <TrendingDown className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span className="text-[13px] font-extrabold tabular">
              {store.weights.length >= 3 && store.weightEta.currentTrendKg !== null
                ? `${store.weightEta.currentTrendKg.toFixed(1)} kg`
                : store.todayWeight
                  ? `${store.todayWeight.kg.toFixed(1)} kg`
                  : 'Timbang'}
            </span>
          </button>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* Comeback Friendly Banner */}
        {store.comeback && (
          <div className="ath-card p-4 flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[14px] font-bold text-[var(--text-1)]">
                Selamat datang kembali!
              </div>
              <div className="text-[12.5px] text-[var(--text-2)]">
                Catat 1 aksi kecil hari ini (+30 XP), tidak ada streak yang hangus.
              </div>
            </div>
          </div>
        )}

        {/* SIGNATURE ACCENT CALORIE & PROTEIN HERO CARD (persis kartu 2500 Kilo calories di referensi!) */}
        <section
          className="rounded-[26px] p-5 text-white shadow-lg"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12px] font-bold uppercase tracking-wider text-white/80">
                Target Cutting Hari Ini
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-[32px] font-extrabold tracking-tight leading-none tabular">
                  <AnimatedNumber value={nutrition.kcalMin} />–
                  <AnimatedNumber value={nutrition.kcalMax} />
                </span>
                <span className="text-[13px] font-bold text-white/85">kkal</span>
              </div>
              <div className="mt-1 text-[12px] font-semibold text-white/85 tabular">
                {inKcalRange
                  ? 'Masuk zona target (+20 XP)'
                  : `Target ${kcalMinT}–${kcalMaxT} kkal`}
              </div>
            </div>

            <button type="button" onClick={onGoFuel} className="pressable shrink-0">
              <ProgressRing
                percent={protPct}
                size={76}
                strokeWidth={7}
                label={`${nutrition.proteinG}g`}
                sublabel="PRO"
                accent="#FFFFFF"
                trackColor="rgba(255,255,255,0.24)"
                textColor="#FFFFFF"
                subTextColor="rgba(255,255,255,0.8)"
              />
            </button>
          </div>

          {/* Chunky Pill Progress Slider Track */}
          <div className="mt-4 h-3.5 w-full rounded-full bg-white/25 p-0.5 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-system"
              style={{ width: `${Math.max(6, kcalPct)}%` }}
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="text-[12.5px] font-bold text-white/90 tabular">
              Protein: {nutrition.proteinG}/{protTarget}g
            </div>
            <button
              type="button"
              onClick={onGoFuel}
              className="pressable flex items-center gap-1.5 rounded-[12px] bg-white px-3.5 py-2 text-[12.5px] font-extrabold shadow-sm"
              style={{ color: '#141519' }}
            >
              <Camera className="h-3.5 w-3.5" />
              Scan / Catat Makan
            </button>
          </div>
        </section>

        {/* LATIHAN & OLAHRAGA SECTION */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[16px] font-extrabold tracking-tight text-[var(--text-1)]">
              Latihan &amp; Olahraga
            </h2>
            <span className="text-[12px] font-bold text-[var(--text-2)] tabular">
              {store.weekConsistency?.workoutsDone ?? 0}/
              {store.weekConsistency?.workoutTarget ?? 3} minggu ini
            </span>
          </div>

          {(todayGymDone || todayActivities.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {todayGymDone && (
                <span className="rounded-full bg-[#10B981]/15 px-3 py-1 text-[12px] font-bold text-[#10B981]">
                  ✓ Gym selesai hari ini
                </span>
              )}
              {todayActivities.map((a) => (
                <span
                  key={a.id}
                  className="rounded-full bg-[#10B981]/15 px-3 py-1 text-[12px] font-bold text-[#10B981]"
                >
                  ✓ {a.name} · {a.durationMin}m{a.distanceKm ? ` (${a.distanceKm} km)` : ''}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onGoTrain}
              className="pressable ath-card flex flex-col justify-between p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#10B981] text-white">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <div className="flex gap-1">
                  {pplOrder.map((dk) => (
                    <span
                      key={dk}
                      className="rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase"
                      style={{
                        backgroundColor:
                          dk === nextDayKey ? 'var(--accent)' : 'var(--surface-2)',
                        color: dk === nextDayKey ? '#FFFFFF' : 'var(--text-3)',
                      }}
                    >
                      {dk[0]}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[15px] font-extrabold text-[var(--text-1)]">
                  {store.activeWorkoutSession ? 'Lanjut Gym' : DAY_NAMES[nextDayKey]}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--text-2)]">
                  {nextExercisesCount} gerakan
                  {nextDayKey === 'legs'
                    ? store.program?.legsUseRdlNext
                      ? ' · RDL'
                      : ' · Deadlift'
                    : ''}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenSport}
              className="pressable ath-card flex flex-col justify-between p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#8B5CF6] text-white">
                  <Footprints className="h-5 w-5" />
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--text-3)]" />
              </div>
              <div className="mt-3">
                <div className="text-[15px] font-extrabold text-[var(--text-1)]">Olahraga Lain</div>
                <div className="mt-0.5 text-[12px] text-[var(--text-2)]">
                  Lari, basket, futsal…
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* DAILY QUESTS (Squircle Icon Rows persis Notifications screen di referensi!) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[16px] font-extrabold tracking-tight text-[var(--text-1)]">
              {store.comeback ? 'Misi Comeback' : 'Target Harian'}
            </h2>
            <span
              className="rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {questsDone}/{questsTotal} selesai
            </span>
          </div>

          <div className="space-y-2.5">
            {store.todayQuests.map((q) => {
              const { Icon, bg } = questVisual(q.key);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => handleQuestTap(q.key)}
                  className="pressable ath-card flex w-full items-center justify-between gap-3 p-3.5 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
                      style={{ backgroundColor: bg, opacity: q.completed ? 0.55 : 1 }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-[14.5px] font-bold truncate ${
                          q.completed
                            ? 'text-[var(--text-3)] line-through'
                            : 'text-[var(--text-1)]'
                        }`}
                      >
                        {q.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[var(--text-2)] tabular">
                        {q.progressText && <span>{q.progressText}</span>}
                        <span style={{ color: 'var(--accent)' }} className="font-bold">
                          +{q.xp} XP
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] transition-system"
                    style={{
                      backgroundColor: q.completed ? 'var(--accent)' : 'var(--surface-2)',
                      color: q.completed ? '#FFFFFF' : 'var(--text-3)',
                    }}
                  >
                    {q.completed && <Check className="h-4 w-4" strokeWidth={3} />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Weekly Upgrade Offer */}
        {store.offerGymUpgrade && store.profile && (
          <div className="ath-card p-4 space-y-3">
            <div className="text-[14px] font-bold text-[var(--text-1)]">
              Target {store.profile.weeklyGymTarget}× tercapai 4 minggu beruntun! Naikkan ke{' '}
              {store.profile.weeklyGymTarget + 1}×?
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => store.respondGymUpgrade(true)}
                className="ath-btn-accent flex-1 py-2.5 text-[13px]"
              >
                Naikkan ke {store.profile.weeklyGymTarget + 1}×
              </button>
              <button
                type="button"
                onClick={() => store.respondGymUpgrade(false)}
                className="ath-btn-soft flex-1 py-2.5 text-[13px]"
              >
                Tetap {store.profile.weeklyGymTarget}×
              </button>
            </div>
          </div>
        )}

        {/* Backup Reminder */}
        {store.needsBackupReminder && (
          <button
            type="button"
            onClick={onGoStatus}
            className="pressable ath-card flex w-full items-center justify-between px-4 py-3.5 text-left"
          >
            <div className="text-[13px] font-semibold text-[var(--text-2)]">
              Belum buat backup 7 hari terakhir — simpan ke Files/iCloud
            </div>
            <span className="text-[12px] font-extrabold shrink-0 ml-2" style={{ color: 'var(--accent)' }}>
              Export →
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Dumbbell, Footprints, Play, Plus, Trash2, Trophy } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { PplDayKey } from '../types/domain';
import { computeNextLiftTarget } from '../domain/calculations';
import { formatShortDateId } from '../domain/dates';
import { SpringSheet } from '../components/MotionPrimitives';

const DAY_META: Record<PplDayKey, { title: string; subtitle: string }> = {
  push: { title: 'Push Day', subtitle: 'Chest · Shoulders · Triceps' },
  pull: { title: 'Pull Day', subtitle: 'Back · Rear Delt · Biceps' },
  legs: { title: 'Legs Day', subtitle: 'Quads · Posterior Chain · Calves' },
};

export const TrainScreen: React.FC<{
  store: RebuildStore;
  onEnterActiveWorkout: () => void;
  onOpenSport: () => void;
}> = ({ store, onEnterActiveWorkout, onOpenSport }) => {
  const [subTab, setSubTab] = useState<'next' | 'prs' | 'history'>('next');
  const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
  const queuedDay = pplOrder[(store.program?.nextDayIndex ?? 0) % 3];
  const [selectedDay, setSelectedDay] = useState<PplDayKey>(queuedDay);

  // Add custom exercise sheet
  const [showAddEx, setShowAddEx] = useState(false);
  const [exName, setExName] = useState('');
  const [exMuscle, setExMuscle] = useState('');
  const [exKind, setExKind] = useState<'compound' | 'isolation'>('isolation');

  React.useEffect(() => {
    setSelectedDay(queuedDay);
  }, [queuedDay]);

  const activeSession = store.activeWorkoutSession;
  const finishedSessions = store.sessions.filter((s) => s.finishedAt !== null);

  const previewExercises = store.exercises
    .filter((e) => e.dayKey === selectedDay && !e.optional)
    .filter((e) => {
      if (selectedDay === 'legs' && e.alternateGroup === 'legs_hinge') {
        return store.program?.legsUseRdlNext ? e.id === 'ex-rdl' : e.id === 'ex-deadlift';
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  // Combined chronological history: Gym PPL + Multi-Sport Activities!
  const combinedHistory = React.useMemo(() => {
    const gymItems = finishedSessions.map((s) => ({
      kind: 'gym' as const,
      id: s.id,
      timestamp: s.startedAt,
      date: s.date,
      session: s,
    }));
    const sportItems = store.activities.map((a) => ({
      kind: 'sport' as const,
      id: a.id,
      timestamp: a.loggedAt,
      date: a.date,
      activity: a,
    }));
    return [...gymItems, ...sportItems].sort((a, b) => b.timestamp - a.timestamp);
  }, [finishedSessions, store.activities]);

  const handleStart = async () => {
    if (!activeSession) {
      await store.startWorkoutSession(selectedDay);
    }
    onEnterActiveWorkout();
  };

  const handleAddCustomExercise = async () => {
    if (!exName.trim()) return;
    await store.addCustomExercise({
      name: exName,
      muscle: exMuscle || DAY_META[selectedDay].subtitle.split(' · ')[0],
      kind: exKind,
      dayKey: selectedDay,
    });
    setExName('');
    setExMuscle('');
    setShowAddEx(false);
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header */}
      <div className="flex items-end justify-between px-0.5 pt-0.5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A88B8]">
            [TRAIN · PPL &amp; OLAHRAGA]
          </div>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-tight text-[#EDEDED]">Train</h1>
        </div>
        <button
          type="button"
          onClick={onOpenSport}
          className="btn-secondary flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] text-[#EDEDED]"
        >
          <Footprints className="h-3.5 w-3.5 text-[#5A88B8]" />
          + OLAHRAGA
        </button>
      </div>

      {/* Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-[#262626] bg-[#121212] p-1">
        {(
          [
            { id: 'next', label: 'Latihan' },
            { id: 'prs', label: 'PR & Lift' },
            { id: 'history', label: `Riwayat (${combinedHistory.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-[7px] py-2 text-[13px] font-medium transition-system ${
              subTab === t.id ? 'bg-[#223E5B] text-[#EDEDED]' : 'text-[#A1A1A1]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ROLLING PPL QUEUE + ANY SPORT CARD */}
      {subTab === 'next' && (
        <div className="space-y-3.5">
          {activeSession && (
            <button
              type="button"
              onClick={onEnterActiveWorkout}
              className="btn-primary flex w-full items-center justify-between p-4 text-left"
            >
              <div>
                <div className="font-mono text-[10.5px] tracking-widest text-[#EDEDED]/80">
                  [SESI AKTIF]
                </div>
                <div className="mt-0.5 text-[18px] font-semibold text-[#EDEDED]">
                  Lanjut {DAY_META[activeSession.dayKey].title}
                </div>
                <div className="font-mono-num text-[12px] text-[#EDEDED]/80">
                  {activeSession.sets.length} set tercatat
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A]/30">
                <Play className="h-5 w-5 text-[#EDEDED]" />
              </div>
            </button>
          )}

          {/* Quick Any-Sport Banner */}
          <button
            type="button"
            onClick={onOpenSport}
            className="pressable flex w-full items-center justify-between card-surface px-4 py-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#262626] bg-[#18181B] shrink-0">
                <Footprints className="h-4 w-4 text-[#5A88B8]" />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#EDEDED]">
                  Lagi lari, basket, atau olahraga lain?
                </div>
                <div className="text-[12px] text-[#A1A1A1] truncate">
                  Catat durasi &amp; jarak · +50 XP tanpa geser antrean PPL
                </div>
              </div>
            </div>
            <span className="font-mono text-[11px] text-[#5A88B8] shrink-0 ml-2">CATAT →</span>
          </button>

          {/* PPL Queue Selector */}
          <div className="grid grid-cols-3 gap-2">
            {pplOrder.map((dk) => {
              const isQueued = dk === queuedDay;
              const isSelected = dk === selectedDay;
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDay(dk)}
                  className={`pressable rounded-[10px] border p-3 text-left ${
                    isSelected
                      ? 'border-[#5A88B8] bg-[#223E5B]'
                      : 'border-[#262626] bg-[#121212]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] font-semibold uppercase text-[#EDEDED]">
                      {dk}
                    </span>
                    {isQueued && (
                      <span className="rounded bg-[#0A0A0A]/45 px-1.5 py-[1px] font-mono text-[9px] text-[#5A88B8]">
                        NEXT
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-[11px] text-[#A1A1A1] truncate">
                    {dk === 'legs'
                      ? store.program?.legsUseRdlNext
                        ? 'RDL week'
                        : 'Deadlift'
                      : DAY_META[dk].subtitle.split(' · ')[0]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Day Preview */}
          <section className="card-surface p-4 space-y-3.5">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[10.5px] tracking-widest text-[#5A88B8]">
                  {selectedDay === queuedDay ? '[ANTRIAN BERIKUTNYA]' : '[PILIH MANUAL]'}
                </div>
                <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-[#EDEDED]">
                  {DAY_META[selectedDay].title}
                </h2>
                <p className="text-[12.5px] text-[#A1A1A1]">{DAY_META[selectedDay].subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEx(true)}
                className="btn-secondary flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10.5px] text-[#A1A1A1]"
              >
                <Plus className="h-3.5 w-3.5" /> Gerakan
              </button>
            </div>

            <div className="divide-y divide-[#222225]">
              {previewExercises.map((ex) => {
                const target = computeNextLiftTarget(ex, finishedSessions);
                return (
                  <div key={ex.id} className="flex items-center justify-between py-3 gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14.5px] font-medium text-[#EDEDED]">{ex.name}</span>
                        {ex.isMainLift && (
                          <span className="rounded bg-[#223E5B]/80 px-1.5 py-[1px] font-mono text-[9px] text-[#EDEDED]">
                            MAIN
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6B6B6B]">
                        {ex.defaultWorkingSets} set · {ex.repMin}–{ex.repMax} rep
                        {ex.allowDropSet ? ' · +drop' : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono-num text-[12px]">
                      {target.targetWeightKg ? (
                        <span className="rounded bg-[#18181B] px-2 py-1 text-[#EDEDED]">
                          {target.targetWeightKg} kg × {target.targetReps}
                        </span>
                      ) : (
                        <span className="text-[#6B6B6B]">Baseline</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleStart}
              className="btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-medium"
            >
              <Dumbbell className="h-4 w-4" />
              {activeSession ? 'Buka Sesi Aktif' : `Mulai ${DAY_META[selectedDay].title}`}
            </button>
          </section>
        </div>
      )}

      {/* TAB 2: PR & MAIN LIFTS */}
      {subTab === 'prs' && (
        <div className="space-y-3">
          <div className="card-surface p-4">
            <div className="font-mono text-[10.5px] tracking-widest text-[#A1A1A1]">
              STRENGTH INDEX (TOTAL MAIN e1RM)
            </div>
            <div className="mt-1 font-mono-num text-[34px] font-semibold tracking-tight leading-none text-[#EDEDED]">
              {store.stats?.strength.scoreKg ?? 0}
              <span className="text-[14px] font-normal text-[#6B6B6B]"> kg</span>
            </div>
            <div className="mt-2 text-[12px] text-[#A1A1A1]">
              Dihitung otomatis dari estimasi 1RM top set lift utama PPL (drop set tidak dihitung).
            </div>
          </div>

          <div className="space-y-2">
            {(store.stats?.strength.lifts ?? []).map((lift) => (
              <div
                key={lift.exerciseId}
                className="flex items-center justify-between card-surface px-4 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-[7px] border ${
                      lift.e1rm > 0
                        ? 'border-[#5A88B8]/40 bg-[#223E5B]/45'
                        : 'border-[#262626] bg-[#18181B]'
                    }`}
                  >
                    <Trophy
                      className={`h-4 w-4 ${lift.e1rm > 0 ? 'text-[#5A88B8]' : 'text-[#6B6B6B]'}`}
                    />
                  </div>
                  <div>
                    <div className="text-[14.5px] font-medium text-[#EDEDED]">{lift.name}</div>
                    {lift.prevE1rm !== null && (
                      <div className="font-mono-num text-[11px] text-[#6B6B6B]">
                        14h lalu: {lift.prevE1rm} kg
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  {lift.e1rm > 0 ? (
                    <div className="font-mono-num text-[17px] font-semibold text-[#EDEDED]">
                      {lift.e1rm}{' '}
                      <span className="text-[11px] font-normal text-[#A1A1A1]">kg</span>
                    </div>
                  ) : (
                    <div className="font-mono text-[11px] text-[#6B6B6B]">Baseline</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COMBINED HISTORY (GYM PPL + ANY SPORT) */}
      {subTab === 'history' && (
        <div className="space-y-2">
          {combinedHistory.length === 0 ? (
            <div className="card-surface p-4 font-mono text-[12px] text-[#A1A1A1]">
              <span className="text-[#5A88B8]">[SYSTEM]</span> Belum ada riwayat latihan atau
              olahraga. Mulai sesi PPL atau catat lari/basket pertamamu.
            </div>
          ) : (
            combinedHistory.slice(0, 30).map((item) => {
              if (item.kind === 'gym') {
                const sess = item.session;
                const working = sess.sets.filter((s) => s.setType !== 'warmup');
                const prs = sess.sets.filter((s) => s.isPR).length;
                const durMin = sess.finishedAt
                  ? Math.max(1, Math.round((sess.finishedAt - sess.startedAt) / 60_000))
                  : 0;
                return (
                  <div key={sess.id} className="card-surface p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#223E5B] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-[#EDEDED]">
                          {sess.dayKey}
                        </span>
                        <span className="text-[13px] font-medium text-[#A1A1A1]">
                          {formatShortDateId(sess.date)}
                        </span>
                      </div>
                      <div className="font-mono-num text-[12px] text-[#A1A1A1]">
                        {working.length} set · {durMin} mnt
                        {prs > 0 && (
                          <span className="ml-1.5 text-[#5A88B8] font-semibold">· {prs} PR</span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 text-[12px] text-[#6B6B6B] truncate">
                      {Array.from(new Set(sess.sets.map((s) => s.exerciseName))).join(' · ')}
                    </div>
                  </div>
                );
              }

              const act = item.activity;
              return (
                <div key={act.id} className="flex items-start justify-between gap-2 card-surface p-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#5A88B8]/50 bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#5A88B8]">
                        {act.name}
                      </span>
                      <span className="text-[13px] text-[#A1A1A1]">
                        {formatShortDateId(act.date)}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono-num text-[12.5px] text-[#EDEDED]">
                      {act.durationMin} menit
                      {act.distanceKm ? ` · ${act.distanceKm} km` : ''} ·{' '}
                      <span className="text-[#A1A1A1] capitalize">{act.intensity}</span>
                    </div>
                    {act.notes && (
                      <div className="mt-1 text-[12px] text-[#6B6B6B] truncate">{act.notes}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => store.softDeleteActivity(act.id)}
                    aria-label="Hapus aktivitas"
                    className="p-1.5 text-[#6B6B6B] active:text-[#EDEDED]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add Custom Exercise Sheet */}
      <SpringSheet
        open={showAddEx}
        onClose={() => setShowAddEx(false)}
        title={`[TAMBAH GERAKAN · ${selectedDay.toUpperCase()}]`}
      >
        <div className="space-y-3">
          <input
            type="text"
            value={exName}
            onChange={(e) => setExName(e.target.value)}
            placeholder="Nama gerakan (mis. Cable Row, Dumbbell Bench)"
            className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
          />
          <input
            type="text"
            value={exMuscle}
            onChange={(e) => setExMuscle(e.target.value)}
            placeholder="Target otot opsional (mis. Chest, Lats, Quads)"
            className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
          />
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'compound', label: 'Compound (6–10 rep)' },
                { id: 'isolation', label: 'Isolasi (8–12 + drop)' },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setExKind(k.id)}
                className={`pressable rounded-[8px] border py-2.5 text-[12px] font-medium ${
                  exKind === k.id
                    ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                    : 'border-[#262626] bg-[#18181B] text-[#A1A1A1]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!exName.trim()}
            onClick={handleAddCustomExercise}
            className="btn-primary w-full py-3 text-[15px] font-medium disabled:opacity-40"
          >
            Simpan ke {DAY_META[selectedDay].title}
          </button>
        </div>
      </SpringSheet>
    </div>
  );
};

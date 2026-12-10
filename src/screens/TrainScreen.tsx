import React, { useState } from 'react';
import { Dumbbell, Footprints, Play, Plus, Trash2, Trophy } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { PplDayKey } from '../types/domain';
import { computeNextLiftTarget } from '../domain/calculations';
import { formatShortDateId } from '../domain/dates';
import { SpringSheet } from '../components/MotionPrimitives';

const DAY_META: Record<PplDayKey, { title: string; subtitle: string; color: string }> = {
  push: { title: 'Push Day', subtitle: 'Chest · Shoulders · Triceps', color: '#F96706' },
  pull: { title: 'Pull Day', subtitle: 'Back · Rear Delt · Biceps', color: '#2563EB' },
  legs: { title: 'Legs Day', subtitle: 'Quads · Posterior Chain · Calves', color: '#10B981' },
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
    <div className="pb-6">
      {/* Curved Header */}
      <header
        className="ath-header px-5 pb-5"
        style={{ paddingTop: 'calc(16px + var(--safe-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12px] font-semibold text-white/65">PPL &amp; Olahraga Bebas</div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-white">Train</h1>
          </div>
          <button
            type="button"
            onClick={onOpenSport}
            className="pressable flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-extrabold text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Footprints className="h-3.5 w-3.5" />+ Olahraga Lain
          </button>
        </div>

        {/* Segmented Control */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-[14px] bg-white/10 p-1">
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
              className="rounded-[11px] py-2 text-[12.5px] font-bold transition-system"
              style={{
                backgroundColor: subTab === t.id ? '#FFFFFF' : 'transparent',
                color: subTab === t.id ? '#141519' : 'rgba(255,255,255,0.75)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* TAB 1: PPL + SPORT */}
        {subTab === 'next' && (
          <div className="space-y-4">
            {activeSession && (
              <button
                type="button"
                onClick={onEnterActiveWorkout}
                className="pressable flex w-full items-center justify-between rounded-[22px] p-4 text-left text-white shadow-lg"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                    Sesi Sedang Berjalan
                  </div>
                  <div className="mt-0.5 text-[20px] font-extrabold">
                    Lanjut {DAY_META[activeSession.dayKey].title}
                  </div>
                  <div className="text-[13px] font-semibold text-white/85 tabular">
                    {activeSession.sets.length} set tercatat
                  </div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20">
                  <Play className="h-5 w-5 text-white" />
                </div>
              </button>
            )}

            {/* Quick Sport Banner */}
            <button
              type="button"
              onClick={onOpenSport}
              className="pressable ath-card flex w-full items-center justify-between p-4 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#8B5CF6] text-white">
                  <Footprints className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-bold text-[var(--text-1)]">
                    Lari, Basket, Futsal, atau lainnya?
                  </div>
                  <div className="text-[12px] text-[var(--text-2)] truncate">
                    +50 XP · Tidak menggeser antrean PPL
                  </div>
                </div>
              </div>
              <span
                className="shrink-0 ml-2 text-[12px] font-extrabold"
                style={{ color: 'var(--accent)' }}
              >
                Catat →
              </span>
            </button>

            {/* PPL Queue Selector */}
            <div className="grid grid-cols-3 gap-2.5">
              {pplOrder.map((dk) => {
                const isQueued = dk === queuedDay;
                const isSelected = dk === selectedDay;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedDay(dk)}
                    className="pressable rounded-[18px] p-3.5 text-left transition-system"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface)',
                      color: isSelected ? '#FFFFFF' : 'var(--text-1)',
                      border: isSelected ? '1px solid transparent' : '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-extrabold uppercase">{dk}</span>
                      {isQueued && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase"
                          style={{
                            backgroundColor: isSelected
                              ? 'rgba(255,255,255,0.22)'
                              : 'var(--accent-soft)',
                            color: isSelected ? '#FFFFFF' : 'var(--accent)',
                          }}
                        >
                          Next
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-1.5 text-[11px] font-medium truncate"
                      style={{ color: isSelected ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }}
                    >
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

            {/* Selected Day Preview Card */}
            <section className="ath-card p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {selectedDay === queuedDay ? 'Jadwal Berikutnya' : 'Pilih Manual'}
                  </span>
                  <h2 className="mt-1.5 text-[21px] font-extrabold tracking-tight text-[var(--text-1)]">
                    {DAY_META[selectedDay].title}
                  </h2>
                  <p className="text-[12.5px] text-[var(--text-2)]">
                    {DAY_META[selectedDay].subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddEx(true)}
                  className="ath-btn-soft flex items-center gap-1 px-3 py-2 text-[12px]"
                >
                  <Plus className="h-3.5 w-3.5" /> Gerakan
                </button>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {previewExercises.map((ex) => {
                  const target = computeNextLiftTarget(ex, finishedSessions);
                  return (
                    <div key={ex.id} className="flex items-center justify-between py-3 gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14.5px] font-bold text-[var(--text-1)]">
                            {ex.name}
                          </span>
                          {ex.isMainLift && (
                            <span
                              className="rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              MAIN
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[var(--text-2)] tabular">
                          {ex.defaultWorkingSets} set · {ex.repMin}–{ex.repMax} rep
                          {ex.allowDropSet ? ' · drop set' : ''}
                        </div>
                      </div>
                      <div className="shrink-0 text-right text-[12.5px] font-bold tabular">
                        {target.targetWeightKg ? (
                          <span className="rounded-[10px] bg-[var(--surface-2)] px-2.5 py-1 text-[var(--text-1)]">
                            {target.targetWeightKg} kg × {target.targetReps}
                          </span>
                        ) : (
                          <span className="text-[var(--text-3)]">Baseline</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleStart}
                className="ath-btn-accent flex w-full items-center justify-center gap-2 py-4 text-[15px]"
              >
                <Dumbbell className="h-5 w-5" />
                {activeSession ? 'Buka Sesi Aktif' : `Mulai ${DAY_META[selectedDay].title}`}
              </button>
            </section>
          </div>
        )}

        {/* TAB 2: PR & MAIN LIFTS */}
        {subTab === 'prs' && (
          <div className="space-y-3">
            <div
              className="rounded-[24px] p-5 text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <div className="text-[12px] font-bold uppercase tracking-wider text-white/80">
                Strength Index (Total Main e1RM)
              </div>
              <div className="mt-1 text-[38px] font-extrabold tracking-tight leading-none tabular">
                {store.stats?.strength.scoreKg ?? 0}
                <span className="text-[16px] font-bold text-white/80"> kg</span>
              </div>
              <div className="mt-2 text-[12.5px] font-medium text-white/85">
                Otomatis dihitung dari top set lift utama PPL (drop set tidak dihitung).
              </div>
            </div>

            <div className="space-y-2.5">
              {(store.stats?.strength.lifts ?? []).map((lift) => (
                <div
                  key={lift.exerciseId}
                  className="ath-card flex items-center justify-between px-4 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-[13px] text-white"
                      style={{
                        backgroundColor: lift.e1rm > 0 ? 'var(--accent)' : 'var(--surface-2)',
                        color: lift.e1rm > 0 ? '#FFFFFF' : 'var(--text-3)',
                      }}
                    >
                      <Trophy className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[14.5px] font-bold text-[var(--text-1)]">{lift.name}</div>
                      {lift.prevE1rm !== null && (
                        <div className="text-[11.5px] text-[var(--text-2)] tabular">
                          14h lalu: {lift.prevE1rm} kg
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right tabular">
                    {lift.e1rm > 0 ? (
                      <div className="text-[18px] font-extrabold text-[var(--text-1)]">
                        {lift.e1rm} <span className="text-[12px] text-[var(--text-2)]">kg</span>
                      </div>
                    ) : (
                      <div className="text-[12px] font-semibold text-[var(--text-3)]">Baseline</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: COMBINED HISTORY */}
        {subTab === 'history' && (
          <div className="space-y-2.5">
            {combinedHistory.length === 0 ? (
              <div className="ath-card p-5 text-[13.5px] text-[var(--text-2)]">
                Belum ada riwayat latihan atau olahraga. Mulai sesi PPL atau catat lari/basket
                pertamamu!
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
                    <div key={sess.id} className="ath-card p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white"
                            style={{ backgroundColor: DAY_META[sess.dayKey].color }}
                          >
                            {sess.dayKey}
                          </span>
                          <span className="text-[13px] font-semibold text-[var(--text-2)]">
                            {formatShortDateId(sess.date)}
                          </span>
                        </div>
                        <div className="text-[12.5px] font-bold text-[var(--text-1)] tabular">
                          {working.length} set · {durMin} mnt
                          {prs > 0 && (
                            <span className="ml-1.5" style={{ color: 'var(--accent)' }}>
                              · {prs} PR
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 text-[12px] text-[var(--text-3)] truncate">
                        {Array.from(new Set(sess.sets.map((s) => s.exerciseName))).join(' · ')}
                      </div>
                    </div>
                  );
                }

                const act = item.activity;
                return (
                  <div
                    key={act.id}
                    className="ath-card flex items-start justify-between gap-2 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#8B5CF6] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                          {act.name}
                        </span>
                        <span className="text-[13px] font-semibold text-[var(--text-2)]">
                          {formatShortDateId(act.date)}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[14px] font-bold text-[var(--text-1)] tabular">
                        {act.durationMin} menit
                        {act.distanceKm ? ` · ${act.distanceKm} km` : ''} ·{' '}
                        <span className="text-[var(--text-2)] capitalize">{act.intensity}</span>
                      </div>
                      {act.notes && (
                        <div className="mt-1 text-[12px] text-[var(--text-3)] truncate">
                          {act.notes}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => store.softDeleteActivity(act.id)}
                      aria-label="Hapus aktivitas"
                      className="p-2 text-[var(--text-3)] active:text-[#F43F5E]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Add Custom Exercise Sheet */}
      <SpringSheet
        open={showAddEx}
        onClose={() => setShowAddEx(false)}
        title={`Tambah Gerakan · ${selectedDay.toUpperCase()}`}
      >
        <div className="space-y-3.5">
          <input
            type="text"
            value={exName}
            onChange={(e) => setExName(e.target.value)}
            placeholder="Nama gerakan (mis. Cable Row, Dumbbell Bench)"
            className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
          />
          <input
            type="text"
            value={exMuscle}
            onChange={(e) => setExMuscle(e.target.value)}
            placeholder="Target otot opsional (mis. Chest, Lats, Quads)"
            className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
          />
          <div className="grid grid-cols-2 gap-2.5">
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
                className="pressable rounded-[14px] py-3 text-[12.5px] font-bold"
                style={{
                  backgroundColor: exKind === k.id ? 'var(--accent)' : 'var(--surface-2)',
                  color: exKind === k.id ? '#FFFFFF' : 'var(--text-2)',
                }}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!exName.trim()}
            onClick={handleAddCustomExercise}
            className="ath-btn-accent w-full py-3.5 text-[15px] disabled:opacity-40"
          >
            Simpan ke {DAY_META[selectedDay].title}
          </button>
        </div>
      </SpringSheet>
    </div>
  );
};

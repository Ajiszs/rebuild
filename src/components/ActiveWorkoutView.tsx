import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Timer, Trash2, Trophy, X } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { DropEntry, Exercise, SetType, WorkoutSession, WorkoutSet } from '../types/domain';
import { computeE1RM, computeNextLiftTarget } from '../domain/calculations';
import { db } from '../db/database';
import { uuid } from '../domain/seed';

const SET_TYPE_LABELS: Record<SetType, string> = {
  warmup: 'WARM',
  top: 'TOP',
  backoff: 'BACK',
  straight: 'SET',
  drop: 'DROP',
};

export const ActiveWorkoutView: React.FC<{
  session: WorkoutSession;
  store: RebuildStore;
  onMinimize: () => void;
  onFinished: () => void;
}> = ({ session, store, onMinimize, onFinished }) => {
  const [selectedExId, setSelectedExId] = useState<string | null>(null);
  const [setType, setSetType] = useState<SetType>('top');
  const [weightKg, setWeightKg] = useState<number>(40);
  const [reps, setReps] = useState<number>(8);
  const [dropEntries, setDropEntries] = useState<DropEntry[]>([
    { weightKg: 40, reps: 10 },
    { weightKg: 30, reps: 10 },
    { weightKg: 20, reps: 12 },
  ]);
  const [showOptional, setShowOptional] = useState(false);
  const [showQuickAddEx, setShowQuickAddEx] = useState(false);
  const [quickExName, setQuickExName] = useState('');

  const restEndAt = store.metaMap.restTimerEndAt ? Number(store.metaMap.restTimerEndAt) : null;
  const restTotalSec = store.metaMap.restTimerTotalSec ? Number(store.metaMap.restTimerTotalSec) : 120;
  const [nowTs, setNowTs] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const restRemainingSec = restEndAt ? Math.max(0, Math.ceil((restEndAt - nowTs) / 1000)) : 0;
  const restPct =
    restRemainingSec > 0 ? Math.min(100, Math.round((restRemainingSec / Math.max(1, restTotalSec)) * 100)) : 0;

  const setRestTimer = async (seconds: number) => {
    const endAt = Date.now() + seconds * 1000;
    await db.meta.bulkPut([
      { key: 'restTimerEndAt', value: String(endAt), updatedAt: Date.now() },
      { key: 'restTimerTotalSec', value: String(seconds), updatedAt: Date.now() },
    ]);
    setNowTs(Date.now());
  };

  const addRestSeconds = async (extra: number) => {
    const base = restEndAt && restEndAt > Date.now() ? restEndAt : Date.now();
    const nextEnd = base + extra * 1000;
    const nextRem = Math.ceil((nextEnd - Date.now()) / 1000);
    await db.meta.bulkPut([
      { key: 'restTimerEndAt', value: String(nextEnd), updatedAt: Date.now() },
      { key: 'restTimerTotalSec', value: String(Math.max(restTotalSec, nextRem)), updatedAt: Date.now() },
    ]);
    setNowTs(Date.now());
  };

  const clearRestTimer = async () => {
    await db.meta.bulkDelete(['restTimerEndAt', 'restTimerTotalSec']);
  };

  const dayExercises = useMemo(() => {
    const customIds = new Set(session.customExerciseIds ?? []);
    return store.exercises
      .filter((e) => e.dayKey === session.dayKey || customIds.has(e.id))
      .filter((e) => {
        if (session.dayKey === 'legs' && e.alternateGroup === 'legs_hinge' && !customIds.has(e.id)) {
          return session.usedRdl ? e.id === 'ex-rdl' : e.id === 'ex-deadlift';
        }
        return true;
      })
      .filter((e) => showOptional || !e.optional || customIds.has(e.id))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [store.exercises, session.dayKey, session.usedRdl, session.customExerciseIds, showOptional]);

  const handleQuickAddExerciseInSession = async () => {
    if (!quickExName.trim()) return;
    const ex = await store.addCustomExercise({
      name: quickExName.trim(),
      muscle: 'Custom',
      kind: 'isolation',
      dayKey: session.dayKey,
    });
    const nextIds = Array.from(new Set([...(session.customExerciseIds ?? []), ex.id]));
    await db.sessions.update(session.id, {
      customExerciseIds: nextIds,
      updatedAt: Date.now(),
    });
    setQuickExName('');
    setShowQuickAddEx(false);
    setSelectedExId(ex.id);
  };

  const optionalCount = useMemo(
    () => store.exercises.filter((e) => e.dayKey === session.dayKey && e.optional).length,
    [store.exercises, session.dayKey]
  );

  const pastSessions = useMemo(
    () => store.sessions.filter((s) => s.id !== session.id && s.finishedAt !== null),
    [store.sessions, session.id]
  );

  const openExerciseLogger = (ex: Exercise) => {
    setSelectedExId(ex.id);
    const exSetsToday = session.sets.filter((s) => s.exerciseId === ex.id);
    const target = computeNextLiftTarget(ex, pastSessions);

    if (exSetsToday.length > 0) {
      const last = exSetsToday[exSetsToday.length - 1];
      setWeightKg(last.weightKg);
      setReps(last.reps);
      setSetType(ex.kind === 'compound' ? 'backoff' : 'straight');
    } else {
      const w = target.targetWeightKg ?? target.lastWeightKg ?? (ex.kind === 'compound' ? 40 : 15);
      setWeightKg(w);
      setReps(target.targetReps ?? ex.repMin);
      setSetType(ex.kind === 'compound' ? 'top' : 'straight');
    }

    if (ex.allowDropSet) {
      const topW = target.lastWeightKg ?? 30;
      setDropEntries([
        { weightKg: topW, reps: ex.repMin },
        { weightKg: Math.max(5, topW - 10), reps: ex.repMin },
        { weightKg: Math.max(5, topW - 20), reps: ex.repMax },
      ]);
    }
  };

  const selectedExercise = dayExercises.find((e) => e.id === selectedExId) ?? null;
  const selectedTarget = useMemo(
    () => (selectedExercise ? computeNextLiftTarget(selectedExercise, pastSessions) : null),
    [selectedExercise, pastSessions]
  );

  const handleLogSet = async () => {
    if (!selectedExercise) return;

    const isDrop = setType === 'drop';
    const e1rm = setType === 'warmup' || isDrop ? undefined : computeE1RM(weightKg, reps);

    let isPR = false;
    if (
      selectedExercise.isMainLift &&
      e1rm &&
      selectedTarget &&
      selectedTarget.bestE1rm > 0 &&
      e1rm > selectedTarget.bestE1rm
    ) {
      const alreadyPrInSession = session.sets.some(
        (s) => s.exerciseId === selectedExercise.id && (s.e1rm ?? 0) >= e1rm
      );
      if (!alreadyPrInSession) isPR = true;
    }

    const newSet: WorkoutSet = {
      id: uuid(),
      exerciseId: selectedExercise.id,
      exerciseName: selectedExercise.name,
      setType,
      weightKg: isDrop ? dropEntries[0]?.weightKg ?? weightKg : weightKg,
      reps: isDrop ? dropEntries[0]?.reps ?? reps : reps,
      drops: isDrop ? dropEntries.filter((d) => d.weightKg > 0 && d.reps > 0) : undefined,
      completedAt: Date.now(),
      e1rm,
      isPR,
    };

    const updatedSets = [...session.sets, newSet];
    await db.sessions.update(session.id, {
      sets: updatedSets,
      updatedAt: Date.now(),
    });

    await setRestTimer(selectedExercise.kind === 'compound' ? 120 : 75);

    if (isPR) {
      store.showToast('NEW RECORD', `${selectedExercise.name} e1RM ${e1rm} kg · +20 XP`);
    } else if (setType === 'top' && selectedExercise.kind === 'compound') {
      setSetType('backoff');
      setWeightKg((w) => Math.max(5, Number((w * 0.9).toFixed(1))));
    }
  };

  const handleDeleteSet = async (setId: string) => {
    const removed = session.sets.find((s) => s.id === setId);
    const updatedSets = session.sets.filter((s) => s.id !== setId);
    await db.sessions.update(session.id, { sets: updatedSets, updatedAt: Date.now() });
    if (removed) {
      store.showToast('DELETED', 'Set dihapus.', async () => {
        const cur = await db.sessions.get(session.id);
        if (!cur) return;
        await db.sessions.update(session.id, {
          sets: [...cur.sets, removed],
          updatedAt: Date.now(),
        });
      });
    }
  };

  const workingSetCount = session.sets.filter((s) => s.setType !== 'warmup').length;
  const elapsedMin = Math.max(1, Math.floor((nowTs - session.startedAt) / 60_000));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0A] text-[#EDEDED]"
      style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
    >
      {/* Top Bar with Explicit Back Button (iOS standalone PWA requirement) */}
      <header className="flex items-center justify-between border-b border-[#222225] bg-[#0A0A0A]/90 backdrop-blur-xl px-4 py-3">
        <button
          type="button"
          onClick={onMinimize}
          className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali</span>
        </button>

        <div className="text-center">
          <div className="font-mono text-[12px] font-semibold tracking-[0.14em] text-[#5A88B8]">
            {session.dayKey.toUpperCase()} DAY
          </div>
          <div className="font-mono-num text-[11px] text-[#A1A1A1]">
            {workingSetCount} working set · {elapsedMin} mnt
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await store.finishWorkoutSession(session.id);
            onFinished();
          }}
          className="btn-primary px-3.5 py-1.5 font-mono text-[12px] font-medium"
        >
          SELESAI
        </button>
      </header>

      {/* Scrollable Exercise List */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 pb-32 mx-auto w-full max-w-md">
        {dayExercises.map((ex) => {
          const exSets = session.sets.filter((s) => s.exerciseId === ex.id);
          const doneWorking = exSets.filter((s) => s.setType !== 'warmup').length;
          const target = computeNextLiftTarget(ex, pastSessions);
          const isOpen = selectedExId === ex.id;

          return (
            <div
              key={ex.id}
              className={`rounded-[10px] border transition-system ${
                isOpen ? 'border-[#5A88B8]/70 bg-[#121212]' : 'border-[#262626] bg-[#121212]'
              }`}
            >
              {/* Exercise Header */}
              <button
                type="button"
                onClick={() => (isOpen ? setSelectedExId(null) : openExerciseLogger(ex))}
                className="flex w-full items-center justify-between gap-2 p-3.5 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#EDEDED]">{ex.name}</span>
                    {ex.isMainLift && (
                      <span className="rounded bg-[#223E5B] px-1.5 py-[1px] font-mono text-[9.5px] text-[#EDEDED]">
                        MAIN
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#A1A1A1]">
                    {ex.repMin}–{ex.repMax} rep · {target.hint}
                  </div>
                </div>

                {/* Visual Set Dots */}
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.max(ex.defaultWorkingSets, doneWorking) }).map(
                      (_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 w-2 rounded-full transition-system ${
                            idx < doneWorking ? 'bg-[#5A88B8]' : 'bg-[#262626]'
                          }`}
                        />
                      )
                    )}
                  </div>
                  <span className="font-mono-num text-[10px] text-[#6B6B6B]">
                    {doneWorking}/{ex.defaultWorkingSets}
                  </span>
                </div>
              </button>

              {/* Logged Sets */}
              {exSets.length > 0 && (
                <div className="border-t border-[#222225] divide-y divide-[#222225] px-3.5">
                  {exSets.map((st, idx) => (
                    <div key={st.id} className="flex items-center justify-between py-2.5 text-[13px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-[#6B6B6B] w-4">#{idx + 1}</span>
                        <span className="rounded border border-[#262626] bg-[#18181B] px-1.5 py-0.5 font-mono text-[9.5px] text-[#A1A1A1]">
                          {SET_TYPE_LABELS[st.setType]}
                        </span>
                        {st.setType === 'drop' && st.drops ? (
                          <span className="font-mono-num text-[#EDEDED] truncate">
                            {st.drops.map((d) => `${d.weightKg}×${d.reps}`).join(' → ')}
                          </span>
                        ) : (
                          <span className="font-mono-num font-medium text-[#EDEDED]">
                            {st.weightKg} kg × {st.reps}
                          </span>
                        )}
                        {st.isPR && (
                          <span className="flex items-center gap-0.5 rounded bg-[#223E5B] px-1.5 py-0.5 font-mono text-[9.5px] text-[#EDEDED]">
                            <Trophy className="h-2.5 w-2.5 text-[#5A88B8]" /> PR
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSet(st.id)}
                        className="p-1 text-[#6B6B6B] active:text-[#EDEDED]"
                        aria-label="Hapus set"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Expanded Set Logger */}
              {isOpen && (
                <div className="border-t border-[#222225] bg-[#0A0A0A] p-3.5 space-y-3 rounded-b-[10px]">
                  {target.lastWeightKg === null && (
                    <div className="font-mono text-[11px] text-[#A1A1A1]">
                      <span className="text-[#5A88B8]">[SYSTEM]</span> Sesi pertama = baseline.
                      Catat apa adanya.
                    </div>
                  )}

                  {/* Set Type Selector */}
                  <div className="flex gap-1.5 flex-wrap">
                    {(
                      ex.kind === 'compound'
                        ? (['warmup', 'top', 'backoff', 'straight'] as SetType[])
                        : (['warmup', 'straight', 'drop'] as SetType[])
                    ).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSetType(t)}
                        className={`pressable flex-1 rounded-[7px] border py-1.5 font-mono text-[11px] ${
                          setType === t
                            ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                            : 'border-[#262626] bg-[#18181B] text-[#A1A1A1]'
                        }`}
                      >
                        {SET_TYPE_LABELS[t]}
                      </button>
                    ))}
                  </div>

                  {setType === 'drop' ? (
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] text-[#A1A1A1]">
                        DROP SET · BEBAN TURUN DALAM 1 BARIS
                      </div>
                      {dropEntries.map((d, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-[#6B6B6B] w-6">#{i + 1}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="2.5"
                            value={d.weightKg}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setDropEntries((prev) =>
                                prev.map((x, idx) => (idx === i ? { ...x, weightKg: val } : x))
                              );
                            }}
                            className="w-20 rounded-[7px] border border-[#262626] bg-[#121212] px-2 py-1.5 text-center font-mono-num text-[#EDEDED]"
                          />
                          <span className="text-[#6B6B6B] font-mono text-[12px]">kg ×</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={d.reps}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10) || 0;
                              setDropEntries((prev) =>
                                prev.map((x, idx) => (idx === i ? { ...x, reps: val } : x))
                              );
                            }}
                            className="w-16 rounded-[7px] border border-[#262626] bg-[#121212] px-2 py-1.5 text-center font-mono-num text-[#EDEDED]"
                          />
                          <span className="text-[#6B6B6B] font-mono text-[12px]">rep</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="card-surface p-2.5">
                        <div className="font-mono text-[10px] text-[#A1A1A1]">BEBAN (KG)</div>
                        <div className="mt-1.5 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setWeightKg((v) => Math.max(0, Number((v - 2.5).toFixed(2))))
                            }
                            className="btn-secondary h-9 w-9 flex items-center justify-center font-mono text-[11px]"
                          >
                            -2.5
                          </button>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.5"
                            value={weightKg}
                            onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0)}
                            className="w-16 bg-transparent text-center font-mono-num text-[21px] font-semibold text-[#EDEDED] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setWeightKg((v) => Number((v + 2.5).toFixed(2)))
                            }
                            className="btn-secondary h-9 w-9 flex items-center justify-center font-mono text-[11px]"
                          >
                            +2.5
                          </button>
                        </div>
                      </div>

                      <div className="card-surface p-2.5">
                        <div className="font-mono text-[10px] text-[#A1A1A1]">REPS</div>
                        <div className="mt-1.5 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => setReps((v) => Math.max(1, v - 1))}
                            className="btn-secondary h-9 w-9 flex items-center justify-center font-mono text-[13px]"
                          >
                            -1
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={reps}
                            onChange={(e) => setReps(parseInt(e.target.value, 10) || 1)}
                            className="w-14 bg-transparent text-center font-mono-num text-[21px] font-semibold text-[#EDEDED] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setReps((v) => v + 1)}
                            className="btn-secondary h-9 w-9 flex items-center justify-center font-mono text-[13px]"
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleLogSet}
                    className="btn-primary flex w-full items-center justify-center gap-1.5 py-3 font-mono text-[12.5px] font-medium"
                  >
                    <Check className="h-4 w-4" />
                    CATAT SET{' '}
                    {setType !== 'warmup' && setType !== 'drop'
                      ? `· e1RM ${computeE1RM(weightKg, reps)} kg`
                      : ''}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {optionalCount > 0 && (
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="pressable flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#2A2A30] py-3 text-[13px] text-[#A1A1A1]"
          >
            <Plus className="h-4 w-4" />
            {showOptional
              ? 'Sembunyikan latihan opsional'
              : `Tampilkan ${optionalCount} latihan opsional`}
          </button>
        )}

        {/* Quick add / swap alternative movement mid-session if machine is taken */}
        {!showQuickAddEx ? (
          <button
            type="button"
            onClick={() => setShowQuickAddEx(true)}
            className="pressable flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#262626] bg-[#121212] py-3 text-[13px] text-[#EDEDED]"
          >
            <Plus className="h-4 w-4 text-[#5A88B8]" />
            Tambah / Ganti Gerakan di Sesi Ini
          </button>
        ) : (
          <div className="card-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] text-[#5A88B8]">[GERAKAN TAMBAHAN]</span>
              <button
                type="button"
                onClick={() => setShowQuickAddEx(false)}
                className="text-[#6B6B6B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={quickExName}
                onChange={(e) => setQuickExName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleQuickAddExerciseInSession()}
                placeholder="mis. Machine Chest Press, Lat Pulldown"
                className="flex-1 rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
              />
              <button
                type="button"
                disabled={!quickExName.trim()}
                onClick={handleQuickAddExerciseInSession}
                className="btn-primary px-3.5 py-2 font-mono text-[12px] disabled:opacity-40"
              >
                TAMBAH
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={async () => {
            await store.discardWorkoutSession(session.id);
            onFinished();
          }}
          className="w-full py-2.5 font-mono text-[11px] text-[#6B6B6B]"
        >
          Batalkan sesi ini
        </button>
      </div>

      {/* Floating Rest Timer Pill with Live Shrinking Bar */}
      <div
        className="fixed left-4 right-4 z-50 mx-auto max-w-md flex justify-center pointer-events-none"
        style={{ bottom: 'calc(18px + var(--safe-bottom))' }}
      >
        <div className="pointer-events-auto overflow-hidden rounded-[12px] border border-[#5A88B8]/65 bg-[#121212]/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            <Timer className="h-4 w-4 text-[#5A88B8]" />
            {restRemainingSec > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => addRestSeconds(30)}
                  className="font-mono-num text-[15px] font-semibold text-[#EDEDED]"
                >
                  {formatTimer(restRemainingSec)}{' '}
                  <span className="ml-1 rounded bg-[#223E5B] px-1.5 py-0.5 text-[10.5px] font-medium text-[#EDEDED]">
                    +30d
                  </span>
                </button>
                <button
                  type="button"
                  onClick={clearRestTimer}
                  className="ml-1 text-[#6B6B6B] active:text-[#EDEDED]"
                  aria-label="Hentikan timer"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setRestTimer(90)}
                className="font-mono text-[12px] text-[#A1A1A1]"
              >
                REST TIMER · 1:30
              </button>
            )}
          </div>
          {restRemainingSec > 0 && (
            <div className="h-[3px] w-full bg-[#1E1E22]">
              <div
                className="h-full bg-[#5A88B8] transition-all duration-500 ease-linear"
                style={{ width: `${restPct}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

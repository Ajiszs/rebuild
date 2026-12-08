import React, { useState } from 'react';
import { Dumbbell, Play, Trophy } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { PplDayKey } from '../types/domain';
import { computeNextLiftTarget } from '../domain/calculations';
import { formatShortDateId } from '../domain/dates';

const DAY_META: Record<PplDayKey, { title: string; subtitle: string }> = {
  push: { title: 'Push Day', subtitle: 'Chest · Shoulders · Triceps' },
  pull: { title: 'Pull Day', subtitle: 'Back · Rear Delt · Biceps' },
  legs: { title: 'Legs Day', subtitle: 'Quads · Posterior Chain · Calves' },
};

export const TrainScreen: React.FC<{
  store: RebuildStore;
  onEnterActiveWorkout: () => void;
}> = ({ store, onEnterActiveWorkout }) => {
  const [subTab, setSubTab] = useState<'next' | 'prs' | 'history'>('next');
  const pplOrder: PplDayKey[] = ['push', 'pull', 'legs'];
  const queuedDay = pplOrder[(store.program?.nextDayIndex ?? 0) % 3];
  const [selectedDay, setSelectedDay] = useState<PplDayKey>(queuedDay);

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

  const handleStart = async () => {
    if (!activeSession) {
      await store.startWorkoutSession(selectedDay);
    }
    onEnterActiveWorkout();
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-[#262626] bg-[#121212] p-1">
        {(
          [
            { id: 'next', label: 'Latihan' },
            { id: 'prs', label: 'PR & Lift' },
            { id: 'history', label: `Riwayat (${finishedSessions.length})` },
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

      {/* TAB 1: ROLLING PPL QUEUE */}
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
              <span className="rounded-[6px] border border-[#262626] bg-[#18181B] px-2 py-1 font-mono-num text-[11px] text-[#A1A1A1]">
                ~{previewExercises.reduce((s, e) => s + e.defaultWorkingSets, 0)} set
              </span>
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
                      {lift.e1rm} <span className="text-[11px] font-normal text-[#A1A1A1]">kg</span>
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

      {/* TAB 3: WORKOUT HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-2">
          {finishedSessions.length === 0 ? (
            <div className="card-surface p-4 font-mono text-[12px] text-[#A1A1A1]">
              <span className="text-[#5A88B8]">[SYSTEM]</span> Belum ada riwayat sesi selesai. Mulai
              sesi pertamamu untuk membentuk baseline.
            </div>
          ) : (
            finishedSessions.slice(0, 20).map((sess) => {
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
                      {prs > 0 && <span className="ml-1.5 text-[#5A88B8] font-semibold">· {prs} PR</span>}
                    </div>
                  </div>
                  <div className="mt-2 text-[12px] text-[#6B6B6B] truncate">
                    {Array.from(new Set(sess.sets.map((s) => s.exerciseName))).join(' · ')}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

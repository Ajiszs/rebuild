import React, { useEffect, useState } from 'react';
import { Check, Dumbbell, Flame, Moon, Scale, X } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import {
  bedtimeToEveningOffset,
  calculateSleepDurationMin,
  getJakartaTimeHHMM,
} from '../domain/dates';

export type QuickLogView = 'menu' | 'weight' | 'sleep';

export const QuickLogSheet: React.FC<{
  open: boolean;
  initialView?: QuickLogView;
  store: RebuildStore;
  onClose: () => void;
  onGoFuelAi: () => void;
  onStartWorkout: () => void;
}> = ({ open, initialView = 'menu', store, onClose, onGoFuelAi, onStartWorkout }) => {
  const [view, setView] = useState<QuickLogView>(initialView);
  const defaultKg =
    store.todayWeight?.kg ?? store.latestWeight?.kg ?? store.profile?.startWeightKg ?? 70;
  const [kg, setKg] = useState<number>(defaultKg);
  const [bedTime, setBedTime] = useState<string>(
    store.todaySleep?.bedTime ?? store.latestSleep?.bedTime ?? '01:00'
  );
  const [wakeTime, setWakeTime] = useState<string>(
    store.todaySleep?.wakeTime ?? getJakartaTimeHHMM()
  );

  useEffect(() => {
    if (open) {
      setView(initialView);
      setKg(store.todayWeight?.kg ?? store.latestWeight?.kg ?? store.profile?.startWeightKg ?? 70);
      setBedTime(store.todaySleep?.bedTime ?? store.latestSleep?.bedTime ?? '01:00');
      setWakeTime(store.todaySleep?.wakeTime ?? getJakartaTimeHHMM());
    }
  }, [
    open,
    initialView,
    store.todayWeight,
    store.latestWeight,
    store.profile,
    store.todaySleep,
    store.latestSleep,
  ]);

  if (!open) return null;

  const sleepDurMin = calculateSleepDurationMin(bedTime, wakeTime);
  const sleepDurLabel = `${Math.floor(sleepDurMin / 60)}j ${sleepDurMin % 60}m`;
  const inSleepWindow = store.sleepWindow
    ? bedtimeToEveningOffset(bedTime) <= bedtimeToEveningOffset(store.sleepWindow.maxBedTime) + 15 &&
      sleepDurMin >= store.sleepWindow.targetDurationMin - 30
    : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/75 backdrop-blur-[2px] animate-fade"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-[16px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5 animate-sheet"
        style={{ paddingBottom: 'calc(22px + var(--safe-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Native iOS Sheet Grabber */}
        <div className="mx-auto mb-3 h-[4px] w-9 rounded-full bg-[#333338]" />

        <div className="mb-4 flex items-center justify-between">
          <div className="font-mono text-[11px] uppercase tracking-widest text-[#5A88B8]">
            {view === 'menu'
              ? '[QUICK LOG]'
              : view === 'weight'
                ? '[TIMBANG PAGI]'
                : '[CATAT TIDUR]'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1A1A1A] text-[#A1A1A1] active:text-[#EDEDED]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {view === 'menu' && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoFuelAi();
              }}
              className="pressable flex flex-col items-start gap-3 rounded-[10px] border border-[#262626] bg-[#18181A] p-4 text-left"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#262626] bg-[#121212]">
                <Flame className="h-4 w-4 text-[#5A88B8]" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-[#EDEDED]">Makan</div>
                <div className="mt-0.5 text-[12px] text-[#A1A1A1]">Template &amp; AI teks</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('weight')}
              className="pressable flex flex-col items-start gap-3 rounded-[10px] border border-[#262626] bg-[#18181A] p-4 text-left"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#262626] bg-[#121212]">
                <Scale className="h-4 w-4 text-[#5A88B8]" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-[#EDEDED]">Berat</div>
                <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                  Terakhir {defaultKg.toFixed(1)} kg
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('sleep')}
              className="pressable flex flex-col items-start gap-3 rounded-[10px] border border-[#262626] bg-[#18181A] p-4 text-left"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#262626] bg-[#121212]">
                <Moon className="h-4 w-4 text-[#5A88B8]" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-[#EDEDED]">Tidur</div>
                <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                  Window ≤ {store.sleepWindow?.maxBedTime ?? '03:00'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartWorkout();
              }}
              className="pressable flex flex-col items-start gap-3 rounded-[10px] border border-[#262626] bg-[#18181A] p-4 text-left"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#262626] bg-[#121212]">
                <Dumbbell className="h-4 w-4 text-[#5A88B8]" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-[#EDEDED]">Workout</div>
                <div className="mt-0.5 text-[12px] text-[#A1A1A1]">
                  {store.activeWorkoutSession
                    ? `Lanjut ${store.activeWorkoutSession.dayKey.toUpperCase()}`
                    : 'Antrean PPL berikutnya'}
                </div>
              </div>
            </button>
          </div>
        )}

        {view === 'weight' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 card-inset px-3 py-4">
              <button
                type="button"
                onClick={() => setKg((v) => Math.max(30, Number((v - 0.1).toFixed(1))))}
                className="btn-secondary flex h-12 w-14 items-center justify-center font-mono text-[15px]"
              >
                -0.1
              </button>
              <div className="flex items-baseline justify-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={kg}
                  onChange={(e) => {
                    const n = parseFloat(e.target.value);
                    if (!Number.isNaN(n)) setKg(n);
                  }}
                  className="w-28 bg-transparent text-center font-mono-num text-[38px] font-semibold tracking-tight text-[#EDEDED] outline-none"
                />
                <span className="font-mono text-[14px] text-[#A1A1A1]">kg</span>
              </div>
              <button
                type="button"
                onClick={() => setKg((v) => Math.min(200, Number((v + 0.1).toFixed(1))))}
                className="btn-secondary flex h-12 w-14 items-center justify-center font-mono text-[15px]"
              >
                +0.1
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[-0.5, -0.2, +0.2, +0.5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setKg((v) => Number((v + delta).toFixed(1)))}
                  className="btn-secondary py-2 font-mono-num text-[12px] text-[#A1A1A1]"
                >
                  {delta > 0 ? `+${delta}` : delta}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                await store.logWeight(kg);
                onClose();
              }}
              className="btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-medium"
            >
              <Check className="h-4 w-4" />
              Simpan Berat ({kg.toFixed(1)} kg)
            </button>
          </div>
        )}

        {view === 'sleep' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="card-inset block p-3.5">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  JAM TIDUR
                </span>
                <input
                  type="time"
                  value={bedTime}
                  onChange={(e) => setBedTime(e.target.value)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>
              <label className="card-inset block p-3.5">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  JAM BANGUN
                </span>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-between rounded-[8px] border border-[#262626] bg-[#18181A] px-3.5 py-2.5 text-[13px]">
              <span className="text-[#A1A1A1]">
                Durasi <span className="font-mono-num text-[#EDEDED] ml-1">{sleepDurLabel}</span>
              </span>
              {store.sleepWindow && (
                <span
                  className={`font-mono text-[11px] ${
                    inSleepWindow ? 'text-[#5A88B8]' : 'text-[#A1A1A1]'
                  }`}
                >
                  {inSleepWindow ? '[✓] MASUK WINDOW (+15 XP)' : `TARGET ≤ ${store.sleepWindow.maxBedTime}`}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={async () => {
                await store.logSleep(bedTime, wakeTime);
                onClose();
              }}
              className="btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-medium"
            >
              <Check className="h-4 w-4" />
              Simpan Tidur ({sleepDurLabel})
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

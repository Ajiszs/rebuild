import React, { useEffect, useState } from 'react';
import { Check, Dumbbell, Flame, Footprints, Moon, Scale } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import {
  bedtimeToEveningOffset,
  calculateSleepDurationMin,
  getJakartaTimeHHMM,
} from '../domain/dates';
import { SpringSheet } from './MotionPrimitives';
import { WeightRulerPicker } from './WeightRulerPicker';

export type QuickLogView = 'menu' | 'weight' | 'sleep';

export const QuickLogSheet: React.FC<{
  open: boolean;
  initialView?: QuickLogView;
  store: RebuildStore;
  onClose: () => void;
  onGoFuelAi: () => void;
  onStartWorkout: () => void;
  onOpenSport: () => void;
}> = ({ open, initialView = 'menu', store, onClose, onGoFuelAi, onStartWorkout, onOpenSport }) => {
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

  const sleepDurMin = calculateSleepDurationMin(bedTime, wakeTime);
  const sleepDurLabel = `${Math.floor(sleepDurMin / 60)}j ${sleepDurMin % 60}m`;
  const inSleepWindow = store.sleepWindow
    ? bedtimeToEveningOffset(bedTime) <= bedtimeToEveningOffset(store.sleepWindow.maxBedTime) + 15 &&
      sleepDurMin >= store.sleepWindow.targetDurationMin - 30
    : false;

  const title =
    view === 'menu' ? 'Catat Cepat' : view === 'weight' ? 'Timbang Pagi' : 'Catat Tidur';

  return (
    <SpringSheet open={open} onClose={onClose} title={title}>
      {view === 'menu' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoFuelAi();
              }}
              className="pressable ath-inset flex flex-col items-start gap-3 p-4 text-left"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#F96706] text-white">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-bold text-[var(--text-1)]">Makan</div>
                <div className="text-[12px] text-[var(--text-2)]">Scan foto AI &amp; warteg</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('weight')}
              className="pressable ath-inset flex flex-col items-start gap-3 p-4 text-left"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#2563EB] text-white">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-bold text-[var(--text-1)]">Timbang</div>
                <div className="text-[12px] text-[var(--text-2)] tabular">
                  Terakhir {defaultKg.toFixed(1)} kg
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartWorkout();
              }}
              className="pressable ath-inset flex flex-col items-start gap-3 p-4 text-left"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#10B981] text-white">
                <Dumbbell className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-bold text-[var(--text-1)]">Gym PPL</div>
                <div className="text-[12px] text-[var(--text-2)]">
                  {store.activeWorkoutSession
                    ? `Lanjut ${store.activeWorkoutSession.dayKey.toUpperCase()}`
                    : 'Antrean berikutnya'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSport();
              }}
              className="pressable ath-inset flex flex-col items-start gap-3 p-4 text-left"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#8B5CF6] text-white">
                <Footprints className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-bold text-[var(--text-1)]">Olahraga Lain</div>
                <div className="text-[12px] text-[var(--text-2)]">Lari, basket, futsal</div>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setView('sleep')}
            className="pressable ath-inset flex w-full items-center justify-between p-3.5 text-left"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#6366F1] text-white">
                <Moon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-bold text-[var(--text-1)]">Catat Tidur</div>
                <div className="text-[12px] text-[var(--text-2)] tabular">
                  Target tidur ≤ {store.sleepWindow?.maxBedTime ?? '03:00'}
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              +15 XP
            </span>
          </button>
        </div>
      )}

      {view === 'weight' && (
        <div className="space-y-4">
          <WeightRulerPicker value={kg} onChange={setKg} />
          <button
            type="button"
            onClick={async () => {
              await store.logWeight(kg);
              onClose();
            }}
            className="ath-btn-dark flex w-full items-center justify-center gap-2 py-4 text-[15px]"
          >
            <Check className="h-5 w-5" />
            Simpan {kg.toFixed(1)} kg (+5 XP)
          </button>
        </div>
      )}

      {view === 'sleep' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="ath-inset block p-4">
              <span className="block text-[11px] font-bold text-[var(--text-3)]">JAM TIDUR</span>
              <input
                type="time"
                value={bedTime}
                onChange={(e) => setBedTime(e.target.value)}
                className="mt-1.5 w-full bg-transparent text-[26px] font-extrabold text-[var(--text-1)] outline-none tabular"
              />
            </label>
            <label className="ath-inset block p-4">
              <span className="block text-[11px] font-bold text-[var(--text-3)]">JAM BANGUN</span>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="mt-1.5 w-full bg-transparent text-[26px] font-extrabold text-[var(--text-1)] outline-none tabular"
              />
            </label>
          </div>

          <div className="ath-inset flex items-center justify-between px-4 py-3 text-[13px]">
            <span className="font-semibold text-[var(--text-2)]">
              Durasi <strong className="text-[var(--text-1)] ml-1 tabular">{sleepDurLabel}</strong>
            </span>
            {store.sleepWindow && (
              <span
                className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: inSleepWindow ? 'rgba(16,185,129,0.16)' : 'var(--surface-2)',
                  color: inSleepWindow ? '#10B981' : 'var(--text-2)',
                }}
              >
                {inSleepWindow ? 'Masuk Window (+15 XP)' : `Target ≤ ${store.sleepWindow.maxBedTime}`}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={async () => {
              await store.logSleep(bedTime, wakeTime);
              onClose();
            }}
            className="ath-btn-accent flex w-full items-center justify-center gap-2 py-4 text-[15px]"
          >
            <Check className="h-5 w-5" />
            Simpan Tidur ({sleepDurLabel})
          </button>
        </div>
      )}
    </SpringSheet>
  );
};

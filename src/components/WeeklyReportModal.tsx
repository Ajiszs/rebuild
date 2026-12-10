import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { WeeklyCommitment } from '../types/domain';
import { getPresetCommitments } from '../domain/seed';
import { formatShortDateId } from '../domain/dates';
import { SpringSheet } from './MotionPrimitives';

export const WeeklyReportModal: React.FC<{
  open: boolean;
  store: RebuildStore;
  onClose: () => void;
}> = ({ open, store, onClose }) => {
  const presets = getPresetCommitments(store.profile?.weeklyGymTarget ?? 3);
  const initialKeys = new Set(
    (store.currentWeekRecord?.commitments ?? presets.slice(0, 3)).map((c) => c.key)
  );
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(initialKeys);

  React.useEffect(() => {
    if (open) {
      setSelectedKeys(
        new Set((store.currentWeekRecord?.commitments ?? presets.slice(0, 3)).map((c) => c.key))
      );
    }
  }, [open, store.currentWeekRecord]);

  if (!store.weekConsistency) return null;

  const toggleKey = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else if (next.size < 3) {
      next.add(key);
    }
    setSelectedKeys(next);
  };

  const handleSave = async () => {
    const chosen: WeeklyCommitment[] = presets.filter((p) => selectedKeys.has(p.key));
    await store.saveWeeklyCommitments(chosen);
    onClose();
  };

  const { averagePercent, workoutsDone, workoutTarget, days } = store.weekConsistency;

  return (
    <SpringSheet
      open={open}
      onClose={onClose}
      title={`Laporan Minggu ${formatShortDateId(store.currentWeekStart)}`}
    >
      <div className="space-y-4">
        {/* Key Numbers */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="ath-inset p-3 text-center">
            <div className="text-[10.5px] font-bold text-[var(--text-3)]">KONSISTENSI</div>
            <div className="mt-1 text-[22px] font-extrabold text-[var(--text-1)] tabular">
              {averagePercent}%
            </div>
          </div>
          <div className="ath-inset p-3 text-center">
            <div className="text-[10.5px] font-bold text-[var(--text-3)]">LATIHAN</div>
            <div
              className="mt-1 text-[22px] font-extrabold tabular"
              style={{ color: 'var(--accent)' }}
            >
              {workoutsDone}/{workoutTarget}
            </div>
          </div>
          <div className="ath-inset p-3 text-center">
            <div className="text-[10.5px] font-bold text-[var(--text-3)]">TREND KG</div>
            <div className="mt-1 text-[22px] font-extrabold text-[var(--text-1)] tabular">
              {store.weightEta.currentTrendKg?.toFixed(1) ?? '--'}
            </div>
          </div>
        </div>

        {/* Mini 7-day strip */}
        <div className="ath-inset p-3.5">
          <div className="grid grid-cols-7 gap-2 items-end h-16">
            {days.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className="w-full rounded-[6px]"
                  style={{
                    height: d.isFuture ? '36px' : `${Math.max(6, Math.round(d.ratio * 38))}px`,
                    backgroundColor: d.isFuture
                      ? 'transparent'
                      : d.ratio >= 0.75
                        ? 'var(--accent)'
                        : 'var(--surface-2)',
                    border: d.isFuture ? '1.5px dashed var(--border)' : 'none',
                  }}
                />
                <span className="text-[10px] font-bold text-[var(--text-3)]">{d.dayLabel}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Sleep Campaign Next Step */}
        {store.sleepWindow && (
          <div className="ath-inset px-4 py-3 text-[12.5px] text-[var(--text-2)]">
            <strong className="text-[var(--text-1)]">
              Sleep Window Minggu #{store.sleepWindow.weekNumber}:
            </strong>{' '}
            tidur ≤ <strong style={{ color: 'var(--accent)' }}>{store.sleepWindow.maxBedTime}</strong>{' '}
            · bangun ~{store.sleepWindow.targetWakeTime}
          </div>
        )}

        {/* Choose <= 3 Weekly Commitments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-extrabold text-[var(--text-1)]">
              Pilih Komitmen Minggu Ini (Maks 3)
            </span>
            <span className="text-[12px] font-extrabold tabular" style={{ color: 'var(--accent)' }}>
              {selectedKeys.size}/3
            </span>
          </div>
          <div className="space-y-2">
            {presets.map((p) => {
              const checked = selectedKeys.has(p.key);
              const disabled = !checked && selectedKeys.size >= 3;
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleKey(p.key)}
                  className={`pressable flex w-full items-center justify-between rounded-[16px] px-4 py-3 text-left text-[13.5px] font-bold ${
                    disabled ? 'opacity-40' : ''
                  }`}
                  style={{
                    backgroundColor: checked ? 'var(--accent)' : 'var(--surface-2)',
                    color: checked ? '#FFFFFF' : 'var(--text-1)',
                  }}
                >
                  <span>{p.label}</span>
                  <span>{checked ? '✓' : '○'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="ath-btn-dark flex w-full items-center justify-center gap-2 py-4 text-[14.5px]"
        >
          <Check className="h-5 w-5" />
          Kunci Komitmen (+100 XP jika semua tercapai)
        </button>
      </div>
    </SpringSheet>
  );
};

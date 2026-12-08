import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { WeeklyCommitment } from '../types/domain';
import { getPresetCommitments } from '../domain/seed';
import { formatShortDateId } from '../domain/dates';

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

  if (!open || !store.weekConsistency) return null;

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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A0A0A]/85 p-3">
      <div
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-[10px] border border-[#262626] bg-[#121212] p-4 space-y-4"
        style={{ paddingBottom: 'calc(16px + var(--safe-bottom))' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-[11px] text-[#5A88B8]">[WEEKLY REPORT CARD]</div>
            <div className="text-[16px] font-semibold text-[#EDEDED]">
              Minggu {formatShortDateId(store.currentWeekStart)}
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#A1A1A1]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Key Numbers */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[8px] border border-[#262626] bg-[#0A0A0A] p-2.5">
            <div className="font-mono text-[10px] text-[#A1A1A1]">KONSISTENSI</div>
            <div className="mt-1 font-mono-num text-[20px] font-semibold text-[#EDEDED]">
              {averagePercent}%
            </div>
          </div>
          <div className="rounded-[8px] border border-[#262626] bg-[#0A0A0A] p-2.5">
            <div className="font-mono text-[10px] text-[#A1A1A1]">WORKOUT</div>
            <div className="mt-1 font-mono-num text-[20px] font-semibold text-[#5A88B8]">
              {workoutsDone}/{workoutTarget}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#262626] bg-[#0A0A0A] p-2.5">
            <div className="font-mono text-[10px] text-[#A1A1A1]">TREND KG</div>
            <div className="mt-1 font-mono-num text-[20px] font-semibold text-[#EDEDED]">
              {store.weightEta.currentTrendKg?.toFixed(1) ?? '--'}
            </div>
          </div>
        </div>

        {/* Mini 7-day consistency bar strip */}
        <div className="rounded-[8px] border border-[#262626] bg-[#0A0A0A] p-3">
          <div className="grid grid-cols-7 gap-1.5 items-end h-14">
            {days.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className={`w-full rounded-[3px] ${
                    d.isFuture
                      ? 'border border-dashed border-[#262626]'
                      : d.ratio >= 0.75
                        ? 'bg-[#5A88B8]'
                        : 'bg-[#6B6B6B]'
                  }`}
                  style={{ height: d.isFuture ? '36px' : `${Math.max(5, Math.round(d.ratio * 36))}px` }}
                />
                <span className="font-mono text-[9px] text-[#6B6B6B]">{d.dayLabel}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Sleep Campaign Next Step */}
        {store.sleepWindow && (
          <div className="rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[12px] text-[#A1A1A1]">
            <span className="font-mono text-[11px] text-[#5A88B8]">[SLEEP WINDOW] </span>
            Minggu #{store.sleepWindow.weekNumber}: tidur ≤{' '}
            <span className="font-mono-num text-[#EDEDED]">{store.sleepWindow.maxBedTime}</span> ·
            bangun ~<span className="font-mono-num text-[#EDEDED]">{store.sleepWindow.targetWakeTime}</span>
          </div>
        )}

        {/* Choose <= 3 Weekly Commitments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#A1A1A1]">
              PILIH KOMITMEN MINGGU INI (MAKS 3)
            </span>
            <span className="font-mono-num text-[11px] text-[#5A88B8]">
              {selectedKeys.size}/3
            </span>
          </div>
          <div className="space-y-1.5">
            {presets.map((p) => {
              const checked = selectedKeys.has(p.key);
              const disabled = !checked && selectedKeys.size >= 3;
              return (
                <button
                  key={p.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleKey(p.key)}
                  className={`flex w-full items-center justify-between rounded-[8px] border px-3 py-2.5 text-left text-[13px] transition-system ${
                    checked
                      ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                      : 'border-[#262626] bg-[#0A0A0A] text-[#A1A1A1]'
                  } ${disabled ? 'opacity-40' : ''}`}
                >
                  <span>{p.label}</span>
                  <span className="font-mono text-[11px]">{checked ? '[✓]' : '[ ]'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-[#5A88B8]/50 bg-[#223E5B] py-3 text-[15px] font-medium text-[#EDEDED]"
        >
          <Check className="h-4 w-4" />
          Kunci Komitmen (+100 XP jika semua terpenuhi)
        </button>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Check, Flame } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { ActivityIntensity, SportCategory } from '../types/domain';
import { SpringSheet } from './MotionPrimitives';

export const SPORT_PRESETS: {
  id: SportCategory;
  label: string;
  hasDistance?: boolean;
  defaultMin: number;
}[] = [
  { id: 'lari', label: 'Lari', hasDistance: true, defaultMin: 30 },
  { id: 'basket', label: 'Basket', defaultMin: 60 },
  { id: 'futsal', label: 'Futsal', defaultMin: 60 },
  { id: 'badminton', label: 'Badminton', defaultMin: 60 },
  { id: 'sepeda', label: 'Sepeda', hasDistance: true, defaultMin: 45 },
  { id: 'renang', label: 'Renang', defaultMin: 45 },
  { id: 'jalan', label: 'Jalan Cepat', hasDistance: true, defaultMin: 35 },
  { id: 'custom', label: 'Custom…', defaultMin: 45 },
];

const DURATION_CHIPS = [20, 30, 45, 60, 90];

const INTENSITIES: { id: ActivityIntensity; label: string }[] = [
  { id: 'santai', label: 'Santai' },
  { id: 'sedang', label: 'Sedang' },
  { id: 'berat', label: 'Berat' },
];

export const SportActivitySheet: React.FC<{
  open: boolean;
  store: RebuildStore;
  onClose: () => void;
}> = ({ open, store, onClose }) => {
  const [category, setCategory] = useState<SportCategory>('lari');
  const [customName, setCustomName] = useState('');
  const [durationMin, setDurationMin] = useState<number>(30);
  const [distanceKm, setDistanceKm] = useState<string>('');
  const [intensity, setIntensity] = useState<ActivityIntensity>('sedang');
  const [notes, setNotes] = useState('');

  const selectedPreset = SPORT_PRESETS.find((p) => p.id === category) ?? SPORT_PRESETS[0];

  const handleSelectCategory = (id: SportCategory) => {
    setCategory(id);
    const preset = SPORT_PRESETS.find((p) => p.id === id);
    if (preset) setDurationMin(preset.defaultMin);
  };

  const handleSave = async () => {
    const finalName =
      category === 'custom' ? customName.trim() || 'Olahraga' : selectedPreset.label;
    const dist = parseFloat(distanceKm);
    await store.logActivity({
      category,
      name: finalName,
      durationMin,
      distanceKm: !Number.isNaN(dist) && dist > 0 ? dist : undefined,
      intensity,
      notes: notes.trim() || undefined,
    });
    setCustomName('');
    setDistanceKm('');
    setNotes('');
    onClose();
  };

  return (
    <SpringSheet open={open} onClose={onClose} title="Catat Olahraga">
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {SPORT_PRESETS.map((sp) => {
            const active = category === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => handleSelectCategory(sp.id)}
                className="pressable rounded-[14px] px-2 py-2.5 text-[12px] font-bold truncate"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                  color: active ? '#FFFFFF' : 'var(--text-2)',
                }}
              >
                {sp.label}
              </button>
            );
          })}
        </div>

        {category === 'custom' && (
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Nama olahraga (mis. Boxing, Padel, Kalistenik)"
            className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
          />
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-[var(--text-2)]">Durasi (menit)</span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{
                backgroundColor: durationMin >= 20 ? 'var(--accent-soft)' : 'var(--surface-2)',
                color: durationMin >= 20 ? 'var(--accent)' : 'var(--text-3)',
              }}
            >
              {durationMin >= 20 ? '+50 XP · Masuk target' : '<20 mnt'}
            </span>
          </div>

          <div className="flex gap-1.5">
            {DURATION_CHIPS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDurationMin(m)}
                className="pressable flex-1 rounded-[12px] py-2 text-[12.5px] font-bold tabular"
                style={{
                  backgroundColor: durationMin === m ? 'var(--accent)' : 'var(--surface-2)',
                  color: durationMin === m ? '#FFFFFF' : 'var(--text-2)',
                }}
              >
                {m}m
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="ath-inset p-3.5 block">
              <span className="block text-[10.5px] font-bold text-[var(--text-3)]">MENIT</span>
              <input
                type="number"
                inputMode="numeric"
                value={durationMin}
                onChange={(e) => setDurationMin(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="mt-1 w-full bg-transparent text-[22px] font-extrabold text-[var(--text-1)] outline-none tabular"
              />
            </label>

            {selectedPreset.hasDistance || category === 'custom' ? (
              <label className="ath-inset p-3.5 block">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">
                  JARAK (KM · OPSIONAL)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  placeholder="mis. 5.0"
                  className="mt-1 w-full bg-transparent text-[22px] font-extrabold text-[var(--text-1)] placeholder-[var(--text-3)] outline-none tabular"
                />
              </label>
            ) : (
              <div className="ath-inset p-3.5 flex flex-col justify-center">
                <div
                  className="flex items-center gap-1.5 text-[11px] font-extrabold"
                  style={{ color: 'var(--accent)' }}
                >
                  <Flame className="h-3.5 w-3.5" />
                  Antrean PPL Aman
                </div>
                <div className="mt-1 text-[11.5px] text-[var(--text-2)] leading-snug">
                  Tidak menggeser jadwal Push/Pull/Legs.
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[12px] font-bold text-[var(--text-2)]">Intensitas</span>
          <div className="grid grid-cols-3 gap-2">
            {INTENSITIES.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setIntensity(it.id)}
                className="pressable rounded-[14px] py-2.5 text-[13px] font-bold"
                style={{
                  backgroundColor: intensity === it.id ? 'var(--accent)' : 'var(--surface-2)',
                  color: intensity === it.id ? '#FFFFFF' : 'var(--text-2)',
                }}
              >
                {it.label}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan opsional (mis. 5v5 full court, pace 6:30)"
          className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
        />

        <button
          type="button"
          onClick={handleSave}
          className="ath-btn-accent flex w-full items-center justify-center gap-2 py-4 text-[15px]"
        >
          <Check className="h-5 w-5" />
          Simpan {category === 'custom' ? customName.trim() || 'Olahraga' : selectedPreset.label} (
          {durationMin} mnt)
        </button>
      </div>
    </SpringSheet>
  );
};

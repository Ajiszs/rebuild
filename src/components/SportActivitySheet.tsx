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
    <SpringSheet open={open} onClose={onClose} title="[CATAT OLAHRAGA LAIN]">
      <div className="space-y-4">
        {/* Sport Preset Chips */}
        <div className="grid grid-cols-4 gap-1.5">
          {SPORT_PRESETS.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => handleSelectCategory(sp.id)}
              className={`pressable rounded-[8px] border px-2 py-2 text-[12px] font-medium truncate ${
                category === sp.id
                  ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                  : 'border-[#262626] bg-[#18181B] text-[#A1A1A1]'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>

        {/* Custom Sport Name */}
        {category === 'custom' && (
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Nama olahraga (mis. Boxing, Padel, Kalistenik)"
            className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
          />
        )}

        {/* Duration + Quick Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] tracking-wider text-[#A1A1A1]">
              DURASI (MENIT)
            </span>
            <span className="font-mono text-[10.5px] text-[#5A88B8]">
              {durationMin >= 20 ? '+50 XP · MASUK TARGET MINGGUAN' : '<20 mnt (hanya tercatat)'}
            </span>
          </div>
          <div className="flex gap-1.5">
            {DURATION_CHIPS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDurationMin(m)}
                className={`pressable flex-1 rounded-[7px] border py-1.5 font-mono-num text-[12px] ${
                  durationMin === m
                    ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                    : 'border-[#262626] bg-[#18181B] text-[#A1A1A1]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="card-inset p-2.5 block">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">MENIT</span>
              <input
                type="number"
                inputMode="numeric"
                value={durationMin}
                onChange={(e) => setDurationMin(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="mt-1 w-full bg-transparent font-mono-num text-[20px] font-semibold text-[#EDEDED] outline-none"
              />
            </label>

            {selectedPreset.hasDistance || category === 'custom' ? (
              <label className="card-inset p-2.5 block">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">JARAK (KM · OPSIONAL)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  placeholder="mis. 5.0"
                  className="mt-1 w-full bg-transparent font-mono-num text-[20px] font-semibold text-[#EDEDED] placeholder-[#6B6B6B] outline-none"
                />
              </label>
            ) : (
              <div className="card-inset p-2.5 flex flex-col justify-center">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#5A88B8]">
                  <Flame className="h-3.5 w-3.5" />
                  ANTRIAN PPL AMAN
                </div>
                <div className="mt-1 text-[11px] text-[#6B6B6B]">
                  Tidak menggeser giliran Push/Pull/Legs.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Intensity */}
        <div className="space-y-1.5">
          <span className="block font-mono text-[10.5px] tracking-wider text-[#A1A1A1]">
            INTENSITAS
          </span>
          <div className="grid grid-cols-3 gap-2">
            {INTENSITIES.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setIntensity(it.id)}
                className={`pressable rounded-[8px] border py-2 text-[13px] font-medium ${
                  intensity === it.id
                    ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                    : 'border-[#262626] bg-[#18181B] text-[#A1A1A1]'
                }`}
              >
                {it.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Note */}
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan opsional (mis. 5v5 full court, pace 6:30)"
          className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
        />

        <button
          type="button"
          onClick={handleSave}
          className="btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-medium"
        >
          <Check className="h-4 w-4" />
          Simpan {category === 'custom' ? customName.trim() || 'Olahraga' : selectedPreset.label} (
          {durationMin} mnt)
        </button>
      </div>
    </SpringSheet>
  );
};

import React, { useRef } from 'react';

/**
 * Interactive athletic weight ruler picker inspired by the reference's bold tick-mark scale.
 * Supports smooth horizontal thumb dragging + direct decimal typing + quick fine-tune taps.
 */
export const WeightRulerPicker: React.FC<{
  value: number;
  onChange: (kg: number) => void;
  min?: number;
  max?: number;
  label?: string;
}> = ({ value, onChange, min = 35, max = 160, label = 'Berat badan hari ini' }) => {
  const dragStartX = useRef<number | null>(null);
  const dragStartVal = useRef<number>(value);

  const clamp = (v: number) => Math.max(min, Math.min(max, Number(v.toFixed(1))));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartX.current = e.clientX;
    dragStartVal.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const dx = dragStartX.current - e.clientX;
    // 12px horizontal drag = 0.1 kg
    const delta = Math.round(dx / 12) * 0.1;
    const next = clamp(dragStartVal.current + delta);
    if (next !== value) onChange(next);
  };

  const handlePointerUp = () => {
    dragStartX.current = null;
  };

  // Render 31 tick marks centered around current value (-1.5 kg .. +1.5 kg in 0.1 kg steps)
  const centerTenths = Math.round(value * 10);
  const ticks = Array.from({ length: 31 }, (_, i) => centerTenths - 15 + i);

  return (
    <div
      className="rounded-[24px] p-5 text-white select-none overflow-hidden"
      style={{ backgroundColor: 'var(--accent)' }}
    >
      <div className="text-center text-[13px] font-semibold text-white/85">{label}</div>

      {/* Big Bold Display + Direct Input */}
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          step="0.1"
          value={value}
          onChange={(e) => {
            const n = parseFloat(e.target.value);
            if (!Number.isNaN(n)) onChange(clamp(n));
          }}
          className="w-36 bg-transparent text-center text-[46px] font-extrabold tracking-tight text-white outline-none tabular"
        />
        <span className="text-[20px] font-bold text-white/85">kg</span>
      </div>

      {/* Draggable Tick-Mark Ruler */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative mt-3 h-16 touch-none cursor-grab active:cursor-grabbing flex flex-col items-center justify-center"
      >
        {/* Center Active Indicator Needle */}
        <div className="pointer-events-none absolute top-0 bottom-3 left-1/2 -translate-x-1/2 w-[3px] rounded-full bg-white shadow-sm z-10" />

        <div className="flex w-full items-center justify-between px-1">
          {ticks.map((t) => {
            const isMajor = t % 10 === 0;
            const isMid = t % 5 === 0 && !isMajor;
            const dist = Math.abs(t - centerTenths);
            const opacity = Math.max(0.22, 1 - dist * 0.045);
            return (
              <div key={t} className="flex flex-col items-center">
                <div
                  className="w-[2px] rounded-full bg-white"
                  style={{
                    height: isMajor ? '34px' : isMid ? '24px' : '15px',
                    opacity,
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Scale Numbers */}
        <div className="mt-2 flex w-full justify-between px-2 text-[11px] font-semibold text-white/75 tabular">
          <span>{(value - 1.0).toFixed(1)}</span>
          <span className="text-white font-bold">Geser untuk ubah</span>
          <span>{(value + 1.0).toFixed(1)}</span>
        </div>
      </div>

      {/* Quick Fine-Tune Chips */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {[-0.5, -0.1, +0.1, +0.5].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onChange(clamp(value + d))}
            className="pressable rounded-[12px] bg-white/18 py-2 text-[13px] font-bold text-white tabular active:bg-white/28"
          >
            {d > 0 ? `+${d}` : d}
          </button>
        ))}
      </div>
    </div>
  );
};

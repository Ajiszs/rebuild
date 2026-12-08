import React from 'react';
import type { AppMode, LevelProgress } from '../types/domain';

const MODE_LABELS: Record<AppMode, string> = {
  normal: 'NORMAL',
  ujian: 'UJIAN',
  sakit: 'SAKIT',
  libur: 'LIBUR',
};

export const HudBar: React.FC<{
  level: LevelProgress;
  trendKg: number | null;
  weeklyRateKg: number;
  weightCount: number;
  mode: AppMode;
  onModeTap: () => void;
}> = ({ level, trendKg, weeklyRateKg, weightCount, mode, onModeTap }) => {
  const segments = 10;
  const filledSegments = Math.round((level.percent / 100) * segments);
  const arrow =
    weightCount < 3 ? '' : weeklyRateKg <= -0.05 ? '↓' : weeklyRateKg >= 0.05 ? '↑' : '→';

  return (
    <header
      className="sticky top-0 z-30 border-b border-[#222225] bg-[#0A0A0A]/85 backdrop-blur-xl"
      style={{ paddingTop: 'var(--safe-top)' }}
    >
      <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-2.5">
        {/* Left: Level badge + segmented XP bar + XP fraction */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-[6px] border border-[#262626] bg-[#121212] px-2 py-0.5 shrink-0">
            <span className="font-mono text-[10px] text-[#6B6B6B]">LV</span>
            <span className="font-mono-num text-[12px] font-semibold text-[#EDEDED]">
              {level.level}
            </span>
          </div>

          <div
            className="flex items-center gap-[2.5px]"
            aria-label={`XP ${level.xpInLevel} dari ${level.xpForNext}`}
          >
            {Array.from({ length: segments }).map((_, i) => (
              <span
                key={i}
                className={`h-[8px] w-[5px] rounded-[1.5px] transition-system ${
                  i < filledSegments ? 'bg-[#5A88B8]' : 'bg-[#1E1E21]'
                }`}
              />
            ))}
          </div>

          <span className="font-mono-num text-[10px] text-[#6B6B6B] hidden min-[375px]:inline shrink-0">
            {level.xpInLevel}/{level.xpForNext}
          </span>
        </div>

        {/* Right: Trend weight + Mode chip */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 font-mono-num text-[12px]">
            {weightCount >= 3 && trendKg !== null ? (
              <>
                <span className="font-medium text-[#EDEDED]">{trendKg.toFixed(1)}</span>
                <span className="text-[10px] text-[#6B6B6B]">kg</span>
                {arrow && <span className="text-[#5A88B8] font-semibold">{arrow}</span>}
              </>
            ) : (
              <span className="text-[#6B6B6B]">--.- kg</span>
            )}
          </div>

          <button
            type="button"
            onClick={onModeTap}
            className={`pressable flex items-center gap-1.5 rounded-[6px] border px-2 py-1 font-mono text-[10px] font-medium tracking-wider ${
              mode === 'normal'
                ? 'border-[#262626] bg-[#121212] text-[#A1A1A1]'
                : 'border-[#5A88B8]/70 bg-[#223E5B] text-[#EDEDED]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mode === 'normal' ? 'bg-[#6B6B6B]' : 'bg-[#5A88B8]'
              }`}
            />
            {MODE_LABELS[mode]}
          </button>
        </div>
      </div>
    </header>
  );
};

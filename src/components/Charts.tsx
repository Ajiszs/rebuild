import React, { useState } from 'react';
import type { DayConsistency, TrendPoint, WeeklyConsistencyPoint } from '../types/domain';
import { formatShortDateId } from '../domain/dates';

export const TrendWeightChart: React.FC<{
  points: TrendPoint[];
  targetWeightKg: number;
}> = ({ points, targetWeightKg }) => {
  if (points.length < 3) {
    return (
      <div className="card-inset p-5 text-center space-y-1.5">
        <div className="font-mono text-[11.5px] text-[#A1A1A1]">
          <span className="text-[#5A88B8]">[SYSTEM]</span> Trend muncul setelah 3 kali timbang.
        </div>
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-1.5 w-8 rounded-full ${
                i < points.length ? 'bg-[#5A88B8]' : 'bg-[#262626]'
              }`}
            />
          ))}
        </div>
        <div className="font-mono-num text-[11px] text-[#6B6B6B]">{points.length}/3</div>
      </div>
    );
  }

  const visible = points.slice(-60);
  const allVals = visible.flatMap((p) => [p.rawKg, p.trendKg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const yMin = Math.floor(
    Math.min(rawMin - 0.8, targetWeightKg <= rawMin + 2 ? targetWeightKg - 0.5 : rawMin - 0.8)
  );
  const yMax = Math.ceil(rawMax + 0.8);
  const ySpan = Math.max(1, yMax - yMin);

  const W = 320;
  const H = 154;
  const padL = 32;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xAt = (idx: number) =>
    padL + (visible.length === 1 ? plotW / 2 : (idx / (visible.length - 1)) * plotW);
  const yAt = (kg: number) => padT + ((yMax - kg) / ySpan) * plotH;

  const linePath = visible
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(p.trendKg).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${xAt(visible.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const midVal = Number(((yMin + yMax) / 2).toFixed(1));

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
        {/* Horizontal Gridlines */}
        {[yMax, midVal, yMin].map((val) => {
          const y = yAt(val);
          return (
            <g key={val}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#222225" strokeWidth="1" />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#6B6B6B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Subtle flat navy tint under trend line */}
        <path d={areaPath} fill="#223E5B" fillOpacity="0.16" />

        {/* Target dashed line if within bounds */}
        {targetWeightKg >= yMin && targetWeightKg <= yMax && (
          <g>
            <line
              x1={padL}
              x2={W - padR}
              y1={yAt(targetWeightKg)}
              y2={yAt(targetWeightKg)}
              stroke="#5A88B8"
              strokeOpacity="0.5"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <text
              x={W - padR}
              y={yAt(targetWeightKg) - 3}
              textAnchor="end"
              fill="#5A88B8"
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
            >
              TARGET {targetWeightKg}kg
            </text>
          </g>
        )}

        {/* Raw weigh-in dots (faded text-3) */}
        {visible.map((p, idx) => (
          <circle
            key={p.date}
            cx={xAt(idx)}
            cy={yAt(p.rawKg)}
            r="2"
            fill="#6B6B6B"
            fillOpacity="0.65"
          />
        ))}

        {/* EMA Trend Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#5A88B8"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Latest trend point */}
        <circle
          cx={xAt(visible.length - 1)}
          cy={yAt(visible[visible.length - 1].trendKg)}
          r="3.5"
          fill="#EDEDED"
          stroke="#5A88B8"
          strokeWidth="1.8"
        />

        {/* X Labels */}
        <text
          x={padL}
          y={H - 5}
          textAnchor="start"
          fill="#6B6B6B"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatShortDateId(visible[0].date)}
        </text>
        <text
          x={W - padR}
          y={H - 5}
          textAnchor="end"
          fill="#6B6B6B"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatShortDateId(visible[visible.length - 1].date)}
        </text>
      </svg>
    </div>
  );
};

export const ConsistencyCard: React.FC<{
  days: DayConsistency[];
  averagePercent: number;
  workoutsDone: number;
  workoutTarget: number;
  trend12Weeks: WeeklyConsistencyPoint[];
}> = ({ days, averagePercent, workoutsDone, workoutTarget, trend12Weeks }) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const selectedDay = selectedDayIdx !== null ? days[selectedDayIdx] : null;

  const W = 320;
  const H = 92;
  const padL = 26;
  const padR = 8;
  const padT = 10;
  const padB = 20;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xAt = (idx: number) =>
    padL + (trend12Weeks.length <= 1 ? plotW / 2 : (idx / (trend12Weeks.length - 1)) * plotW);
  const yAt = (pct: number) => padT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;

  const trendPath = trend12Weeks
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(pt.percent).toFixed(1)}`)
    .join(' ');

  return (
    <section className="card-surface p-4 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-mono text-[10.5px] tracking-[0.14em] text-[#A1A1A1]">
            CONSISTENCY
          </div>
          <div className="mt-1 text-[13px] text-[#A1A1A1]">
            Rata-rata{' '}
            <span className="font-mono-num font-semibold text-[#EDEDED]">{averagePercent}%</span> ·
            Gym{' '}
            <span className="font-mono-num font-semibold text-[#5A88B8]">
              {workoutsDone}/{workoutTarget}
            </span>
          </div>
        </div>
        <span className="font-mono text-[9.5px] text-[#6B6B6B]">TAP BAR</span>
      </div>

      {/* 7-Day Bar Chart (Mon - Sun) */}
      <div className="relative pt-4">
        <div
          className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#5A88B8]/55"
          style={{ bottom: `${28 + (averagePercent / 100) * 76}px` }}
        />

        <div className="grid grid-cols-7 gap-2 items-end h-[112px]">
          {days.map((d, idx) => {
            const barHeight = d.isFuture ? 76 : Math.max(8, Math.round(d.ratio * 76));
            const isSelected = selectedDayIdx === idx;
            const isSpecialMode = d.mode !== 'normal';
            const barColor = d.isFuture
              ? 'border border-dashed border-[#262626] bg-transparent'
              : isSpecialMode
                ? 'bg-[#223E5B] border border-[#5A88B8]/65'
                : d.ratio >= 0.75
                  ? 'bg-[#5A88B8]'
                  : d.ratio > 0
                    ? 'bg-[#6B6B6B]'
                    : 'bg-[#222225]';

            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setSelectedDayIdx(isSelected ? null : idx)}
                className="flex flex-col items-center justify-end gap-1.5 h-full"
              >
                <span className="font-mono-num text-[10px] text-[#A1A1A1]">
                  {d.isFuture ? '—' : `${d.completed}/${d.total}`}
                </span>
                <div
                  className={`w-full max-w-[28px] rounded-[5px] transition-system ${barColor} ${
                    isSelected ? 'ring-1 ring-[#EDEDED] ring-offset-1 ring-offset-[#121212]' : ''
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
                <div className="flex items-center gap-0.5">
                  <span
                    className={`font-mono text-[10px] ${
                      isSelected ? 'text-[#EDEDED] font-semibold' : 'text-[#6B6B6B]'
                    }`}
                  >
                    {d.dayLabel}
                  </span>
                  {isSpecialMode && !d.isFuture && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#5A88B8]" title={d.mode} />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tap Day Breakdown */}
      {selectedDay && (
        <div className="card-inset p-3 space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-[#EDEDED]">
              {selectedDay.dayLabel}, {formatShortDateId(selectedDay.date)}
            </span>
            <span className="text-[#5A88B8] uppercase">
              {selectedDay.isFuture ? 'BELUM LEWAT' : selectedDay.mode}
            </span>
          </div>
          {!selectedDay.isFuture && (
            <div className="space-y-1 pt-0.5">
              {selectedDay.quests.map((q) => (
                <div key={q.id} className="flex items-center gap-2 text-[12px]">
                  <span className={`font-mono ${q.completed ? 'text-[#5A88B8]' : 'text-[#6B6B6B]'}`}>
                    {q.completed ? '[✓]' : '[ ]'}
                  </span>
                  <span className={q.completed ? 'text-[#EDEDED]' : 'text-[#6B6B6B]'}>
                    {q.title}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 12-Week Trend Line */}
      {trend12Weeks.length > 0 && (
        <div className="border-t border-[#222225] pt-3 space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#A1A1A1]">
            <span>TREN 12 MINGGU (%)</span>
            <span>WORKOUT/MINGGU</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
            {[100, 50, 0].map((v) => (
              <g key={v}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yAt(v)}
                  y2={yAt(v)}
                  stroke="#222225"
                  strokeWidth="1"
                />
                <text
                  x={padL - 4}
                  y={yAt(v) + 3}
                  textAnchor="end"
                  fill="#6B6B6B"
                  fontSize="8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {v}
                </text>
              </g>
            ))}
            <path
              d={trendPath}
              fill="none"
              stroke="#5A88B8"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {trend12Weeks.map((pt, idx) => (
              <g key={pt.weekStart}>
                <circle cx={xAt(idx)} cy={yAt(pt.percent)} r="2.3" fill="#5A88B8" />
                <text
                  x={xAt(idx)}
                  y={H - 4}
                  textAnchor="middle"
                  fill={pt.workoutsDone >= pt.workoutTarget ? '#5A88B8' : '#6B6B6B'}
                  fontSize="7.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.workoutsDone}/{pt.workoutTarget}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}
    </section>
  );
};

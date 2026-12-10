import React, { useState } from 'react';
import type { DayConsistency, TrendPoint, WeeklyConsistencyPoint } from '../types/domain';
import { formatShortDateId } from '../domain/dates';

export const TrendWeightChart: React.FC<{
  points: TrendPoint[];
  targetWeightKg: number;
}> = ({ points, targetWeightKg }) => {
  if (points.length < 3) {
    return (
      <div className="ath-inset p-5 text-center space-y-2">
        <div className="text-[13px] font-bold text-[var(--text-2)]">
          Grafik trend muncul setelah 3 kali timbang pagi.
        </div>
        <div className="flex items-center justify-center gap-2 pt-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-10 rounded-full"
              style={{
                backgroundColor: i < points.length ? 'var(--accent)' : 'var(--surface-2)',
              }}
            />
          ))}
        </div>
        <div className="text-[12px] font-bold text-[var(--text-3)] tabular">
          {points.length} dari 3
        </div>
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
  const H = 156;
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
        {[yMax, midVal, yMin].map((val) => {
          const y = yAt(val);
          return (
            <g key={val}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="var(--text-3)"
                fontSize="9"
                fontWeight="700"
              >
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="var(--accent)" fillOpacity="0.14" />

        {targetWeightKg >= yMin && targetWeightKg <= yMax && (
          <g>
            <line
              x1={padL}
              x2={W - padR}
              y1={yAt(targetWeightKg)}
              y2={yAt(targetWeightKg)}
              stroke="var(--accent)"
              strokeOpacity="0.6"
              strokeDasharray="4 4"
              strokeWidth="1.2"
            />
            <text
              x={W - padR}
              y={yAt(targetWeightKg) - 4}
              textAnchor="end"
              fill="var(--accent)"
              fontSize="8.5"
              fontWeight="800"
            >
              Target {targetWeightKg} kg
            </text>
          </g>
        )}

        {visible.map((p, idx) => (
          <circle
            key={p.date}
            cx={xAt(idx)}
            cy={yAt(p.rawKg)}
            r="2.2"
            fill="var(--text-3)"
            fillOpacity="0.55"
          />
        ))}

        <path
          d={linePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <circle
          cx={xAt(visible.length - 1)}
          cy={yAt(visible[visible.length - 1].trendKg)}
          r="4.2"
          fill="#FFFFFF"
          stroke="var(--accent)"
          strokeWidth="2.5"
        />

        <text x={padL} y={H - 5} textAnchor="start" fill="var(--text-3)" fontSize="9" fontWeight="600">
          {formatShortDateId(visible[0].date)}
        </text>
        <text
          x={W - padR}
          y={H - 5}
          textAnchor="end"
          fill="var(--text-3)"
          fontSize="9"
          fontWeight="600"
        >
          {formatShortDateId(visible[visible.length - 1].date)}
        </text>
      </svg>
    </div>
  );
};

/**
 * Weekly Bar Chart with floating score badge on active/highest bar (persis Uplift Score di referensi!)
 */
export const ConsistencyCard: React.FC<{
  days: DayConsistency[];
  averagePercent: number;
  workoutsDone: number;
  workoutTarget: number;
  trend12Weeks: WeeklyConsistencyPoint[];
}> = ({ days, averagePercent, workoutsDone, workoutTarget, trend12Weeks }) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const selectedDay = selectedDayIdx !== null ? days[selectedDayIdx] : null;

  // Highlight bar: selected bar, else best elapsed day
  const bestIdx = days.reduce((best, d, i) => {
    if (d.isFuture) return best;
    if (best === -1) return i;
    return d.ratio >= days[best].ratio ? i : best;
  }, -1);
  const highlightIdx = selectedDayIdx !== null ? selectedDayIdx : bestIdx;

  const W = 320;
  const H = 90;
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
    <section className="ath-card p-5 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[16px] font-extrabold tracking-tight text-[var(--text-1)]">
            Skor Konsistensi
          </div>
          <div className="mt-0.5 text-[12.5px] font-semibold text-[var(--text-2)] tabular">
            Rata-rata <strong className="text-[var(--text-1)]">{averagePercent}%</strong> · Latihan{' '}
            <strong style={{ color: 'var(--accent)' }}>
              {workoutsDone}/{workoutTarget}
            </strong>
          </div>
        </div>
        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-2)]">
          Mingguan
        </span>
      </div>

      {/* 7-Day Chunky Rounded Bar Chart with Floating Pill Badge */}
      <div className="relative pt-7">
        <div
          className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[var(--border)]"
          style={{ bottom: `${28 + (averagePercent / 100) * 82}px` }}
        />

        <div className="grid grid-cols-7 gap-2 items-end h-[118px]">
          {days.map((d, idx) => {
            const barHeight = d.isFuture ? 80 : Math.max(12, Math.round(d.ratio * 82));
            const isHighlighted = idx === highlightIdx && !d.isFuture;
            const pctVal = Math.round(d.ratio * 100);

            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setSelectedDayIdx(selectedDayIdx === idx ? null : idx)}
                className="relative flex flex-col items-center justify-end gap-1.5 h-full"
              >
                {/* Floating Score Pill Badge above highlighted bar (persis referensi "86"!) */}
                {isHighlighted ? (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm tabular"
                    style={{ backgroundColor: 'var(--header-bg)' }}
                  >
                    {pctVal}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-[var(--text-3)] tabular">
                    {d.isFuture ? '' : `${d.completed}/${d.total}`}
                  </span>
                )}

                <div
                  className="w-full max-w-[30px] rounded-[10px] transition-system"
                  style={{
                    height: `${barHeight}px`,
                    backgroundColor: d.isFuture
                      ? 'transparent'
                      : isHighlighted
                        ? 'var(--accent)'
                        : d.ratio >= 0.75
                          ? 'var(--accent-soft)'
                          : 'var(--surface-2)',
                    border: d.isFuture ? '1.5px dashed var(--border)' : 'none',
                  }}
                />
                <span
                  className="text-[11px] font-bold"
                  style={{ color: isHighlighted ? 'var(--text-1)' : 'var(--text-3)' }}
                >
                  {d.dayLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tap Day Breakdown */}
      {selectedDay && (
        <div className="ath-inset p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[12px] font-bold">
            <span className="text-[var(--text-1)]">
              {selectedDay.dayLabel}, {formatShortDateId(selectedDay.date)}
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[10.5px] uppercase"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {selectedDay.isFuture ? 'Belum lewat' : selectedDay.mode}
            </span>
          </div>
          {!selectedDay.isFuture && (
            <div className="space-y-1">
              {selectedDay.quests.map((q) => (
                <div key={q.id} className="flex items-center gap-2 text-[12.5px]">
                  <span
                    className="font-extrabold"
                    style={{ color: q.completed ? '#10B981' : 'var(--text-3)' }}
                  >
                    {q.completed ? '✓' : '○'}
                  </span>
                  <span
                    className={
                      q.completed
                        ? 'font-semibold text-[var(--text-1)]'
                        : 'text-[var(--text-3)]'
                    }
                  >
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
        <div className="border-t border-[var(--border)] pt-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-3)]">
            <span>Tren 12 Minggu (%)</span>
            <span>Latihan / Minggu</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
            {[100, 50, 0].map((v) => (
              <g key={v}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yAt(v)}
                  y2={yAt(v)}
                  stroke="var(--border)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 4}
                  y={yAt(v) + 3}
                  textAnchor="end"
                  fill="var(--text-3)"
                  fontSize="8.5"
                  fontWeight="700"
                >
                  {v}
                </text>
              </g>
            ))}
            <path
              d={trendPath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {trend12Weeks.map((pt, idx) => (
              <g key={pt.weekStart}>
                <circle cx={xAt(idx)} cy={yAt(pt.percent)} r="2.8" fill="var(--accent)" />
                <text
                  x={xAt(idx)}
                  y={H - 4}
                  textAnchor="middle"
                  fill={pt.workoutsDone >= pt.workoutTarget ? 'var(--accent)' : 'var(--text-3)'}
                  fontSize="8"
                  fontWeight="700"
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

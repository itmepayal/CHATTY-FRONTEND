import React, { useMemo, useState } from "react";

export interface SeriesConfig {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
}

interface ChartShellProps {
  title: string;
  subtitle?: string;
  legend?: React.ReactNode;
  rightBadge?: React.ReactNode;
  empty?: boolean;
  emptyText?: string;
  height?: number;
  children: React.ReactNode;
}

const ChartShell: React.FC<ChartShellProps> = ({
  title,
  subtitle,
  legend,
  rightBadge,
  empty,
  emptyText = "No records available in selected range.",
  height = 220,
  children,
}) => (
  <div className="admin-surface p-4 sm:p-5 space-y-3.5">
    <div className="flex flex-wrap items-start justify-between gap-2.5">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-base-content tracking-tight">{title}</h3>
        {subtitle && <p className="text-xs text-base-content/55 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        {rightBadge}
        {legend}
      </div>
    </div>
    {empty ? (
      <div
        className="flex items-center justify-center text-xs text-base-content/50 border border-dashed border-base-300 rounded-xl"
        style={{ height }}
      >
        {emptyText}
      </div>
    ) : (
      children
    )}
  </div>
);

/* 1. Multi-Series Line Chart */
export const AnalyticsLineChart: React.FC<{
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  xKey?: string;
  series: SeriesConfig[];
  height?: number;
}> = ({ title, subtitle, data, xKey = "date", series, height = 220 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    let max = 1;
    for (const row of data) {
      for (const s of series) {
        const v = Number(row[s.key] || 0);
        if (v > max) max = v;
      }
    }
    return max;
  }, [data, series]);

  const w = 640;
  const h = height;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const active =
    hoverIdx !== null && data[hoverIdx]
      ? data[hoverIdx]
      : data.length > 0
        ? data[data.length - 1]
        : null;

  const getX = (i: number) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      empty={data.length === 0}
      height={height}
      rightBadge={
        active && (
          <div className="px-2.5 py-1 rounded-lg bg-base-200/75 border border-base-300/70 text-[11px] tabular-nums flex items-center gap-2">
            <span className="text-base-content/60">{String(active[xKey] || "").slice(5)}</span>
            {series.map((s) => (
              <span key={s.key} className="font-bold" style={{ color: s.color }}>
                {Number(active[s.key] || 0).toLocaleString()}
              </span>
            ))}
          </div>
        )
      }
      legend={
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-base-content/70">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-0.5 rounded-full"
                style={{
                  backgroundColor: s.color,
                  borderBottom: s.dashed ? `2px dashed ${s.color}` : undefined,
                }}
              />
              {s.label}
            </span>
          ))}
        </div>
      }
    >
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[420px] select-none" style={{ height }}>
          {[0, 0.5, 1].map((ratio, idx) => {
            const y = padT + plotH * ratio;
            const labelVal = Math.round(maxVal * (1 - ratio));
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={w - padR}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeDasharray="4 4"
                />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.45}>
                  {labelVal}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            const pts = data.map((row, i) => `${getX(i)},${getY(Number(row[s.key] || 0))}`).join(" ");
            return (
              <g key={s.key}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.dashed ? 1.75 : 2.25}
                  strokeDasharray={s.dashed ? "5 4" : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts}
                />
                {data.map((row, i) => (
                  <circle
                    key={i}
                    cx={getX(i)}
                    cy={getY(Number(row[s.key] || 0))}
                    r={hoverIdx === i ? 4.5 : 2.2}
                    fill={s.color}
                  />
                ))}
              </g>
            );
          })}

          {hoverIdx !== null && (
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="currentColor"
              strokeOpacity={0.25}
              strokeDasharray="3 3"
            />
          )}

          {data.map((row, i) => {
            const step = Math.max(1, Math.ceil(data.length / 7));
            const sliceW = plotW / Math.max(1, data.length);
            return (
              <g key={i}>
                {(i % step === 0 || i === data.length - 1) && (
                  <text
                    x={getX(i)}
                    y={h - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="currentColor"
                    opacity={0.5}
                  >
                    {String(row[xKey] || "").slice(5)}
                  </text>
                )}
                <rect
                  x={getX(i) - sliceW / 2}
                  y={padT}
                  width={Math.max(12, sliceW)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </ChartShell>
  );
};

/* 2. Area & Stacked Area Chart */
export const AnalyticsAreaChart: React.FC<{
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  xKey?: string;
  series: SeriesConfig[];
  stacked?: boolean;
  height?: number;
}> = ({ title, subtitle, data, xKey = "date", series, stacked = false, height = 220 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    let max = 1;
    for (const row of data) {
      if (stacked) {
        const sum = series.reduce((acc, s) => acc + Number(row[s.key] || 0), 0);
        if (sum > max) max = sum;
      } else {
        for (const s of series) {
          const v = Number(row[s.key] || 0);
          if (v > max) max = v;
        }
      }
    }
    return max;
  }, [data, series, stacked]);

  const w = 640;
  const h = height;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const getX = (i: number) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const active =
    hoverIdx !== null && data[hoverIdx]
      ? data[hoverIdx]
      : data.length > 0
        ? data[data.length - 1]
        : null;

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      empty={data.length === 0}
      height={height}
      rightBadge={
        active && (
          <div className="px-2.5 py-1 rounded-lg bg-base-200/75 border border-base-300/70 text-[11px] tabular-nums flex items-center gap-2">
            <span className="text-base-content/60">{String(active[xKey] || "").slice(5)}</span>
            {series.map((s) => (
              <span key={s.key} className="font-bold" style={{ color: s.color }}>
                {Number(active[s.key] || 0).toLocaleString()}
              </span>
            ))}
          </div>
        )
      }
      legend={
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-base-content/70">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      }
    >
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[420px] select-none" style={{ height }}>
          {[0, 0.5, 1].map((ratio, idx) => {
            const y = padT + plotH * ratio;
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={w - padR}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeDasharray="4 4"
                />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.45}>
                  {Math.round(maxVal * (1 - ratio))}
                </text>
              </g>
            );
          })}

          {series.map((s, sIdx) => {
            const topPts = data.map((row, i) => {
              const base = stacked
                ? series.slice(0, sIdx).reduce((acc, prev) => acc + Number(row[prev.key] || 0), 0)
                : 0;
              return `${getX(i)},${getY(base + Number(row[s.key] || 0))}`;
            });
            const bottomPts = data
              .map((row, i) => {
                const base = stacked
                  ? series.slice(0, sIdx).reduce((acc, prev) => acc + Number(row[prev.key] || 0), 0)
                  : 0;
                return `${getX(i)},${getY(base)}`;
              })
              .reverse();
            const polyPts = [...topPts, ...bottomPts].join(" ");
            return (
              <g key={s.key}>
                <polygon points={polyPts} fill={s.color} fillOpacity={0.2} />
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  points={topPts.join(" ")}
                />
              </g>
            );
          })}

          {data.map((row, i) => {
            const step = Math.max(1, Math.ceil(data.length / 7));
            const sliceW = plotW / Math.max(1, data.length);
            return (
              <g key={i}>
                {(i % step === 0 || i === data.length - 1) && (
                  <text x={getX(i)} y={h - 6} textAnchor="middle" fontSize="10" fill="currentColor" opacity={0.5}>
                    {String(row[xKey] || "").slice(5)}
                  </text>
                )}
                <rect
                  x={getX(i) - sliceW / 2}
                  y={padT}
                  width={Math.max(12, sliceW)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </ChartShell>
  );
};

/* 3. Donut Chart */
export const AnalyticsDonutChart: React.FC<{
  title: string;
  subtitle?: string;
  slices: Array<{ key: string; label: string; count: number; color: string; percentage?: number }>;
  centerLabel?: string;
}> = ({ title, subtitle, slices, centerLabel = "Total" }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = slices.reduce((acc, s) => acc + (s.count || 0), 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const computed = slices.map((s) => {
    const pct = total > 0 ? (s.count / total) * 100 : 0;
    const dashLen = (pct / 100) * circumference;
    const offset = -cumulative;
    cumulative += dashLen;
    return { ...s, pct: s.percentage ?? Number(pct.toFixed(1)), dashLen, offset };
  });

  const activeSlice = computed.find((s) => s.key === hoveredKey);

  return (
    <ChartShell title={title} subtitle={subtitle} empty={total === 0} height={190}>
      <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
        <div className="relative size-36 shrink-0">
          <svg viewBox="0 0 150 150" className="size-full -rotate-90">
            <circle cx="75" cy="75" r={radius} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={18} />
            {computed.map((s) => (
              <circle
                key={s.key}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={hoveredKey === s.key ? 22 : 18}
                strokeDasharray={`${s.dashLen} ${circumference}`}
                strokeDashoffset={s.offset}
                className="transition-all duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredKey(s.key)}
                onMouseLeave={() => setHoveredKey(null)}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-[10px] uppercase tracking-wider text-base-content/55">
              {activeSlice ? activeSlice.label : centerLabel}
            </span>
            <span className="text-lg font-bold tabular-nums text-base-content">
              {(activeSlice ? activeSlice.count : total).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2 text-xs">
          {computed.map((s) => (
            <div
              key={s.key}
              onMouseEnter={() => setHoveredKey(s.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors ${
                hoveredKey === s.key ? "bg-base-200/70" : ""
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate font-medium">{s.label}</span>
              </span>
              <span className="tabular-nums font-semibold shrink-0">
                {s.count.toLocaleString()}{" "}
                <span className="text-base-content/55 font-normal">({s.pct}%)</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </ChartShell>
  );
};

/* 4. Horizontal Bar Chart (Top Groups) */
export const AnalyticsHorizontalBarChart: React.FC<{
  title: string;
  subtitle?: string;
  items: Array<{ _id: string; name: string; memberCount: number; messageCount?: number; status?: string }>;
}> = ({ title, subtitle, items }) => {
  const maxScore = Math.max(1, ...items.map((g) => Math.max(g.memberCount || 0, g.messageCount || 0)));

  return (
    <ChartShell title={title} subtitle={subtitle} empty={items.length === 0} height={220}>
      <div className="space-y-3">
        {items.slice(0, 8).map((g) => {
          const memberPct = Math.round(((g.memberCount || 0) / maxScore) * 100);
          const msgPct = Math.round(((g.messageCount || 0) / maxScore) * 100);
          return (
            <div key={g._id} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold truncate text-base-content">{g.name}</span>
                <span className="tabular-nums text-[11px] text-base-content/65 shrink-0">
                  {g.memberCount} members • {g.messageCount ?? 0} msgs
                </span>
              </div>
              <div className="h-2 rounded-full bg-base-200 overflow-hidden flex gap-0.5">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${Math.max(4, memberPct)}%` }}
                  title={`${g.memberCount} members`}
                />
                {(g.messageCount || 0) > 0 && (
                  <div
                    className="h-full bg-secondary rounded-full transition-all"
                    style={{ width: `${Math.max(3, msgPct)}%` }}
                    title={`${g.messageCount} messages`}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ChartShell>
  );
};

/* 5. Vertical Grouped Bar Chart (Stories) */
export const AnalyticsVerticalBarChart: React.FC<{
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  xKey?: string;
  primaryKey: string;
  primaryLabel: string;
  secondaryKey?: string;
  secondaryLabel?: string;
  height?: number;
}> = ({
  title,
  subtitle,
  data,
  xKey = "date",
  primaryKey,
  primaryLabel,
  secondaryKey,
  secondaryLabel,
  height = 210,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d[primaryKey] || 0), secondaryKey ? Number(d[secondaryKey] || 0) : 0)),
  );
  const active = hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : data[data.length - 1] || null;

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      empty={data.length === 0}
      height={height}
      rightBadge={
        active && (
          <div className="px-2.5 py-1 rounded-lg bg-base-200/75 border border-base-300/70 text-[11px] tabular-nums">
            <span className="text-base-content/60 mr-1.5">{String(active[xKey] || "").slice(5)}:</span>
            <span className="font-bold text-primary">{active[primaryKey] ?? 0}</span>
            {secondaryKey && (
              <>
                <span className="mx-1 text-base-content/40">/</span>
                <span className="font-bold text-secondary">{active[secondaryKey] ?? 0}</span>
              </>
            )}
          </div>
        )
      }
      legend={
        <div className="flex items-center gap-3 text-[11px] text-base-content/70">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary" />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-secondary" />
              {secondaryLabel}
            </span>
          )}
        </div>
      }
    >
      <div className="flex items-end gap-1.5 overflow-x-auto pb-1" style={{ height: height - 30 }}>
        {data.map((row, idx) => {
          const pH = Math.max(3, Math.round((Number(row[primaryKey] || 0) / maxVal) * (height - 62)));
          const sH = secondaryKey
            ? Math.max(3, Math.round((Number(row[secondaryKey] || 0) / maxVal) * (height - 62)))
            : 0;
          return (
            <div
              key={idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className={`flex-1 min-w-6 flex flex-col items-center justify-end gap-1 rounded-lg px-0.5 ${
                hoverIdx === idx ? "bg-base-200/60" : ""
              }`}
            >
              <div className="flex items-end gap-0.5 w-full justify-center">
                <div className="w-2.5 rounded-t bg-primary/85" style={{ height: pH }} />
                {secondaryKey && <div className="w-2.5 rounded-t bg-secondary/85" style={{ height: sH }} />}
              </div>
              <span className="text-[9px] text-base-content/45 tabular-nums">
                {String(row[xKey] || "").slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </ChartShell>
  );
};

/* 6. Platform Activity Day x Hour Heatmap */
const DOW_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const AnalyticsActivityHeatmap: React.FC<{
  title: string;
  subtitle?: string;
  matrix: number[][];
  maxCount: number;
  totalEvents: number;
}> = ({ title, subtitle, matrix, maxCount, totalEvents }) => {
  const [hovered, setHovered] = useState<{ d: number; h: number; count: number } | null>(null);

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      empty={totalEvents === 0}
      height={210}
      rightBadge={
        hovered ? (
          <span className="px-2.5 py-1 rounded-lg bg-base-200/75 border border-base-300/70 text-[11px] tabular-nums">
            {DOW_LABELS[hovered.d]} {String(hovered.h).padStart(2, "0")}:00 UTC •{" "}
            <strong className="text-primary">{hovered.count}</strong> msgs
          </span>
        ) : (
          <span className="text-[11px] text-base-content/55 tabular-nums">
            {totalEvents.toLocaleString()} total events (UTC)
          </span>
        )
      }
    >
      <div className="overflow-x-auto">
        <div className="min-w-[540px] space-y-1">
          {matrix.map((row, dIdx) => (
            <div key={dIdx} className="flex items-center gap-1.5">
              <span className="w-8 text-[10px] text-base-content/55 font-medium shrink-0">
                {DOW_LABELS[dIdx]}
              </span>
              <div className="flex-1 grid grid-cols-24 gap-1">
                {row.map((val, hIdx) => {
                  const intensity = maxCount > 0 ? val / maxCount : 0;
                  const opacity = val === 0 ? 0.08 : Math.min(1, 0.2 + intensity * 0.8);
                  return (
                    <div
                      key={hIdx}
                      onMouseEnter={() => setHovered({ d: dIdx, h: hIdx, count: val })}
                      onMouseLeave={() => setHovered(null)}
                      className="h-4 rounded-sm transition-transform hover:scale-110 cursor-default"
                      style={{
                        backgroundColor: val === 0 ? "currentColor" : "#f97316",
                        opacity,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between pl-9 pt-1 text-[9px] text-base-content/45 tabular-nums">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:00 UTC</span>
          </div>
        </div>
      </div>
    </ChartShell>
  );
};

/* 7. User Retention Cohort Heatmap */
export const AnalyticsRetentionHeatmap: React.FC<{
  title: string;
  subtitle?: string;
  cohorts: Array<{
    cohortWeek: string;
    size: number;
    day1Pct: number | null;
    day7Pct: number | null;
    day30Pct: number | null;
  }>;
}> = ({ title, subtitle, cohorts }) => {
  const renderCell = (pct: number | null) => {
    if (pct === null) {
      return (
        <span className="text-[11px] text-base-content/40" title="Insufficient cohort age">
          —
        </span>
      );
    }
    const bgOpacity = Math.min(0.85, Math.max(0.12, pct / 100));
    return (
      <span
        className="inline-block w-full py-1 rounded-md text-[11px] font-semibold tabular-nums text-base-content"
        style={{ backgroundColor: `rgba(249, 115, 22, ${bgOpacity})` }}
      >
        {pct}%
      </span>
    );
  };

  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      empty={cohorts.length === 0}
      emptyText="Insufficient historical registration data to compute cohorts."
      height={210}
    >
      <div className="overflow-x-auto">
        <table className="table table-xs w-full text-center">
          <thead>
            <tr className="text-base-content/60">
              <th className="text-left">Cohort Week</th>
              <th>Users</th>
              <th>Day 1</th>
              <th>Day 7</th>
              <th>Day 30</th>
            </tr>
          </thead>
          <tbody>
            {cohorts.map((c) => (
              <tr key={c.cohortWeek}>
                <td className="text-left font-mono text-[11px]">{c.cohortWeek}</td>
                <td className="tabular-nums font-semibold">{c.size}</td>
                <td>{renderCell(c.day1Pct)}</td>
                <td>{renderCell(c.day7Pct)}</td>
                <td>{renderCell(c.day30Pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartShell>
  );
};

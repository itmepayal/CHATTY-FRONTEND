import React, { useMemo, useState } from "react";

export interface ChartSeriesPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

interface AdminChartProps {
  title: string;
  subtitle?: string;
  data: ChartSeriesPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
}

export const AdminChart: React.FC<AdminChartProps> = ({
  title,
  subtitle,
  data,
  primaryLabel = "Primary",
  secondaryLabel,
  height = 200,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = useMemo(
    () =>
      Math.max(
        1,
        ...data.map((d) => Math.max(d.value || 0, d.secondaryValue || 0)),
      ),
    [data],
  );

  const activePoint =
    hoveredIdx !== null && data[hoveredIdx]
      ? data[hoveredIdx]
      : data.length > 0
        ? data[data.length - 1]
        : null;

  const yTicks = [maxVal, Math.round(maxVal / 2), 0];

  return (
    <div className="admin-surface p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-base-content tracking-tight">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-base-content/55 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {activePoint && (
            <div className="px-2.5 py-1 rounded-lg bg-base-200/70 border border-base-300/70 tabular-nums text-[11px] font-medium text-base-content">
              <span className="text-base-content/60 mr-1.5">
                {hoveredIdx !== null ? activePoint.label : "Latest"}:
              </span>
              <span className="font-bold text-primary">{activePoint.value}</span>
              {secondaryLabel && activePoint.secondaryValue !== undefined && (
                <>
                  <span className="mx-1 text-base-content/35">/</span>
                  <span className="font-bold text-secondary">
                    {activePoint.secondaryValue}
                  </span>
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-base-content/70">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-primary inline-block" />
              {primaryLabel}
            </span>
            {secondaryLabel && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-secondary inline-block" />
                {secondaryLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div
          className="flex items-center justify-center text-xs text-base-content/50 border border-dashed border-base-300 rounded-xl"
          style={{ height }}
        >
          No time-series points recorded in selected range.
        </div>
      ) : (
        <div className="flex gap-2.5 items-stretch" style={{ minHeight: height }}>
          {/* Y-axis scale ticks */}
          <div className="flex flex-col justify-between pb-6 text-[10px] text-base-content/45 tabular-nums text-right select-none shrink-0 w-8">
            {yTicks.map((t, i) => (
              <span key={i}>{t}</span>
            ))}
          </div>

          {/* Plot canvas */}
          <div className="relative flex-1 min-w-0 flex flex-col">
            <div className="pointer-events-none absolute inset-x-0 top-1 bottom-6 flex flex-col justify-between">
              {[0, 1, 2].map((g) => (
                <div
                  key={g}
                  className="border-t border-dashed border-base-300/65 w-full"
                />
              ))}
            </div>

            <div className="relative z-10 flex-1 flex items-end gap-1.5 pt-1 overflow-x-auto no-scrollbar">
              {data.map((point, idx) => {
                const plotHeight = height - 38;
                const pHeight =
                  point.value > 0
                    ? Math.max(6, Math.round((point.value / maxVal) * plotHeight))
                    : 3;
                const sHeight =
                  point.secondaryValue !== undefined
                    ? point.secondaryValue > 0
                      ? Math.max(
                          6,
                          Math.round((point.secondaryValue / maxVal) * plotHeight),
                        )
                      : 3
                    : 0;
                const isActive = hoveredIdx === idx;

                return (
                  <div
                    key={point.label}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`flex-1 min-w-7 flex flex-col items-center justify-end gap-1.5 rounded-lg px-0.5 transition-colors cursor-default ${
                      isActive ? "bg-base-200/60" : ""
                    }`}
                  >
                    <div className="w-full flex items-end justify-center gap-0.5 h-full">
                      <div
                        className={`w-full max-w-4 rounded-t-md transition-all duration-200 ${
                          isActive ? "bg-primary" : "bg-primary/80"
                        }`}
                        style={{ height: pHeight }}
                      />
                      {secondaryLabel && point.secondaryValue !== undefined && (
                        <div
                          className={`w-full max-w-4 rounded-t-md transition-all duration-200 ${
                            isActive ? "bg-secondary" : "bg-secondary/75"
                          }`}
                          style={{ height: sHeight }}
                        />
                      )}
                    </div>
                    <span
                      className={`text-[10px] truncate max-w-full tabular-nums pb-0.5 ${
                        isActive
                          ? "text-base-content font-semibold"
                          : "text-base-content/50"
                      }`}
                    >
                      {point.label.length >= 10 ? point.label.slice(5) : point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

"use client";

import { useState } from "react";

type TrendPoint = { date: string; conversations: number; leads: number; bookings: number };

const SERIES = [
  { key: "conversations" as const, label: "Conversations", color: "#0f766e" },
  { key: "leads" as const, label: "Leads", color: "#2563eb" },
  { key: "bookings" as const, label: "Bookings", color: "#d97706" },
];

export function TrendChart({ trends7d, trends30d, aiResolvedPercent30d }: {
  trends7d: TrendPoint[];
  trends30d: TrendPoint[];
  aiResolvedPercent30d: number | null;
}) {
  const [range, setRange] = useState<7 | 30>(7);
  const points = range === 7 ? trends7d : trends30d;
  const max = Math.max(1, ...points.flatMap((p) => SERIES.map((s) => p[s.key])));
  const width = 720;
  const height = 180;
  const groupWidth = width / Math.max(1, points.length);
  const barWidth = Math.max(2, (groupWidth - 8) / SERIES.length);

  return (
    <section className="rounded-2xl border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Activity trend</h2>
          <p className="text-xs text-muted-foreground">
            New conversations, leads and booking requests per day.
            {aiResolvedPercent30d !== null && <> AI resolved <strong>{aiResolvedPercent30d}%</strong> of replied conversations in the last 30 days without human handover.</>}
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Trend range">
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRange(days)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${range === days ? "bg-primary text-primary-foreground" : "border"}`}
            >
              {days} days
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: s.color }} />{s.label}
            {" "}({points.reduce((sum, p) => sum + p[s.key], 0)})
          </span>
        ))}
      </div>

      <svg viewBox={`0 0 ${width} ${height + 22}`} className="mt-3 w-full" role="img" aria-label={`Daily activity, last ${range} days`}>
        {points.map((point, i) => (
          <g key={point.date}>
            {SERIES.map((s, j) => {
              const value = point[s.key];
              const barHeight = (value / max) * (height - 16);
              return (
                <rect
                  key={s.key}
                  x={i * groupWidth + 4 + j * barWidth}
                  y={height - barHeight}
                  width={barWidth - 1}
                  height={Math.max(value ? 2 : 0, barHeight)}
                  rx={2}
                  fill={s.color}
                >
                  <title>{`${point.date} · ${s.label}: ${value}`}</title>
                </rect>
              );
            })}
            {(range === 7 || i % 5 === 0 || i === points.length - 1) && (
              <text x={i * groupWidth + groupWidth / 2} y={height + 16} textAnchor="middle" fontSize="10" fill="#64748b">
                {point.date.slice(5)}
              </text>
            )}
          </g>
        ))}
        <line x1={0} y1={height} x2={width} y2={height} stroke="#e2e8f0" />
      </svg>
    </section>
  );
}

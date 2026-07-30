"use client";

import { useMemo, useState } from "react";
import {
  VictoryAxis,
  VictoryChart,
  VictoryLine,
  VictoryScatter,
  VictoryVoronoiContainer,
} from "victory";
import type { ProgressionPoint } from "@/lib/exercises";

type Metric = "topWeight" | "estimated1rm" | "volume";

const METRICS: { key: Metric; label: string; short: string }[] = [
  { key: "topWeight", label: "Poids max", short: "Poids max" },
  { key: "estimated1rm", label: "1RM estimé", short: "1RM est." },
  { key: "volume", label: "Volume", short: "Volume" },
];

const ACCENT = "#4d7c0f";

export default function ExerciseChart({
  points,
  unit,
}: {
  points: ProgressionPoint[];
  unit: "kg" | "lb";
}) {
  const [metric, setMetric] = useState<Metric>("topWeight");

  const data = useMemo(
    () =>
      points.map((p) => ({
        x: new Date(p.timestamp),
        y: p[metric],
        reps: p.reps,
        iso: p.date,
      })),
    [points, metric],
  );

  if (points.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Pas encore de données pour cet exercice.
      </p>
    );
  }

  const metricLabel = METRICS.find((m) => m.key === metric)!.label;
  const fmtY = (v: number) =>
    metric === "volume"
      ? `${Math.round(v)} ${unit}`
      : `${v} ${unit}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {METRICS.map((m) => {
          const active = m.key === metric;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetric(m.key)}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors"
              style={{
                background: active ? "var(--accent)" : "var(--surface-2)",
                color: active ? "var(--accent-fg)" : "var(--muted)",
              }}
            >
              {m.short}
            </button>
          );
        })}
      </div>

      {/* Victory rend un SVG responsive (viewBox) : il s'adapte à la largeur. */}
      <div style={{ width: "100%" }}>
        <VictoryChart
          height={280}
          width={640}
          padding={{ top: 16, right: 20, bottom: 44, left: 56 }}
          scale={{ x: "time" }}
          domainPadding={{ y: 24, x: 12 }}
          containerComponent={
            <VictoryVoronoiContainer
              voronoiDimension="x"
              labels={({ datum }) =>
                `${new Date(datum.iso).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "short",
                })}\n${fmtY(datum.y)}${
                  datum.reps ? ` × ${datum.reps}` : ""
                }`
              }
            />
          }
        >
          <VictoryAxis
            tickFormat={(t: Date) =>
              new Date(t).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "short",
              })
            }
            fixLabelOverlap
            style={{
              axis: { stroke: "var(--border)" },
              tickLabels: { fill: "var(--muted)", fontSize: 11 },
              grid: { stroke: "transparent" },
            }}
          />
          <VictoryAxis
            dependentAxis
            tickFormat={(t: number) => `${t}`}
            style={{
              axis: { stroke: "transparent" },
              tickLabels: { fill: "var(--muted)", fontSize: 11 },
              grid: { stroke: "var(--border)", strokeDasharray: "3 5" },
            }}
          />
          <VictoryLine
            data={data}
            interpolation="monotoneX"
            style={{ data: { stroke: ACCENT, strokeWidth: 2.5 } }}
          />
          <VictoryScatter
            data={data}
            size={3.5}
            style={{
              data: {
                fill: "var(--surface)",
                stroke: ACCENT,
                strokeWidth: 2,
              },
            }}
          />
        </VictoryChart>
      </div>
      <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
        {metricLabel} par séance · unité {unit}
      </p>
    </div>
  );
}

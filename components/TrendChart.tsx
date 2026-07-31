"use client";

import { useMemo } from "react";
import {
  VictoryAxis,
  VictoryBar,
  VictoryChart,
  VictoryStack,
  VictoryTooltip,
} from "victory";
import type { WeeklyVolumePoint } from "@/lib/aggregates";
import { sportColor, sportLabel } from "@/lib/format";

/**
 * Tendance de volume hebdomadaire (Accueil / Coach) : barres empilées, une
 * couleur par sport, sur les dernières semaines. Les couleurs viennent des
 * variables CSS (`var(--run)`…) pour rester cohérentes clair/sombre.
 */
export default function TrendChart({
  series,
  sports,
}: {
  series: WeeklyVolumePoint[];
  sports: string[]; // ordre d'empilement (du plus gros volume au plus petit)
}) {
  const hasData = useMemo(
    () => series.some((p) => p.totalMin > 0),
    [series],
  );

  if (sports.length === 0 || !hasData) {
    return (
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Pas encore assez de séances pour tracer une tendance. Synchronise ou
        importe des séances.
      </p>
    );
  }

  const fmtMin = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h && m) return `${h}h${String(m).padStart(2, "0")}`;
    if (h) return `${h}h`;
    return `${m} min`;
  };

  return (
    <div>
      <div style={{ width: "100%" }}>
        <VictoryChart
          height={260}
          width={640}
          padding={{ top: 16, right: 20, bottom: 40, left: 52 }}
          domainPadding={{ x: 18 }}
        >
          <VictoryAxis
            fixLabelOverlap
            style={{
              axis: { stroke: "var(--border)" },
              tickLabels: { fill: "var(--muted)", fontSize: 11 },
              grid: { stroke: "transparent" },
            }}
          />
          <VictoryAxis
            dependentAxis
            tickFormat={(t: number) => (t >= 60 ? `${Math.round(t / 60)}h` : `${t}m`)}
            style={{
              axis: { stroke: "transparent" },
              tickLabels: { fill: "var(--muted)", fontSize: 11 },
              grid: { stroke: "var(--border)", strokeDasharray: "3 5" },
            }}
          />
          <VictoryStack>
            {sports.map((sport) => (
              <VictoryBar
                key={sport}
                data={series.map((p) => ({
                  x: p.label,
                  y: p.bySportMin[sport] ?? 0,
                  sport,
                }))}
                barRatio={0.8}
                cornerRadius={{ top: 1 }}
                style={{ data: { fill: sportColor(sport) } }}
                labels={({ datum }) =>
                  datum.y > 0
                    ? `${sportLabel(datum.sport)} · ${fmtMin(datum.y)}`
                    : ""
                }
                labelComponent={
                  <VictoryTooltip
                    flyoutStyle={{
                      fill: "var(--surface)",
                      stroke: "var(--border)",
                    }}
                    style={{ fill: "var(--text)", fontSize: 11 }}
                  />
                }
              />
            ))}
          </VictoryStack>
        </VictoryChart>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {sports.map((sport) => (
          <span
            key={sport}
            className="inline-flex items-center gap-1.5 text-xs"
            style={{ color: "var(--muted)" }}
          >
            <span
              className="dot"
              style={{ background: sportColor(sport) }}
            />
            {sportLabel(sport)}
          </span>
        ))}
      </div>
    </div>
  );
}

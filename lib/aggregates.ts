import type { Workout } from "@/lib/db/schema";

/**
 * Agrégats calculés côté serveur (§3.2) : le coach raisonne dessus, jamais sur
 * l'historique brut — ça garde le payload (et le coût) stable dans le temps.
 */

export type WeeklyAggregate = {
  weekStart: string;
  bySport: Record<string, { count: number; durationSec: number; distanceM: number }>;
  totalDurationSec: number;
};

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7; // lundi = 0
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function weeklyAggregates(
  items: Workout[],
  weeks = 8,
): WeeklyAggregate[] {
  const now = new Date();
  const cutoff = startOfWeek(now);
  cutoff.setDate(cutoff.getDate() - (weeks - 1) * 7);

  const buckets = new Map<string, WeeklyAggregate>();
  for (const w of items) {
    if (w.date < cutoff) continue;
    const key = startOfWeek(w.date).toISOString().slice(0, 10);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { weekStart: key, bySport: {}, totalDurationSec: 0 };
      buckets.set(key, bucket);
    }
    const s = (bucket.bySport[w.sport] ??= {
      count: 0,
      durationSec: 0,
      distanceM: 0,
    });
    s.count += 1;
    s.durationSec += w.durationSec ?? 0;
    s.distanceM += w.distanceM ?? 0;
    bucket.totalDurationSec += w.durationSec ?? 0;
  }
  return [...buckets.values()].sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart),
  );
}

export type WeeklyVolumePoint = {
  weekStart: string; // ISO (lundi), ex. "2026-07-27"
  label: string; // libellé court d'axe, ex. "27 juil."
  bySportMin: Record<string, number>; // minutes par sport
  totalMin: number; // minutes toutes sources confondues
};

/**
 * Série de volume hebdomadaire pour la dataviz (Accueil / Coach). Contrairement
 * à `weeklyAggregates`, on émet **toutes** les semaines de la fenêtre — y
 * compris celles à zéro — pour une courbe/barres continue dans le temps.
 * Valeurs en minutes (plus lisibles pour un axe que les secondes).
 */
export function weeklyVolumeSeries(
  items: Workout[],
  weeks = 12,
): WeeklyVolumePoint[] {
  const first = startOfWeek(new Date());
  first.setDate(first.getDate() - (weeks - 1) * 7);

  // Squelette : une entrée par semaine, dans l'ordre chronologique.
  const points: WeeklyVolumePoint[] = [];
  const index = new Map<string, WeeklyVolumePoint>();
  for (let i = 0; i < weeks; i++) {
    const d = new Date(first);
    d.setDate(d.getDate() + i * 7);
    const key = d.toISOString().slice(0, 10);
    const point: WeeklyVolumePoint = {
      weekStart: key,
      label: d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
      bySportMin: {},
      totalMin: 0,
    };
    points.push(point);
    index.set(key, point);
  }

  for (const w of items) {
    if (w.date < first) continue;
    const key = startOfWeek(w.date).toISOString().slice(0, 10);
    const point = index.get(key);
    if (!point) continue;
    const min = Math.round((w.durationSec ?? 0) / 60);
    point.bySportMin[w.sport] = (point.bySportMin[w.sport] ?? 0) + min;
    point.totalMin += min;
  }

  return points;
}

/** Répartition du volume (minutes) par sport sur la fenêtre (camembert/légende). */
export function sportBreakdown(
  series: WeeklyVolumePoint[],
): { sport: string; minutes: number }[] {
  const totals: Record<string, number> = {};
  for (const p of series) {
    for (const [sport, min] of Object.entries(p.bySportMin)) {
      totals[sport] = (totals[sport] ?? 0) + min;
    }
  }
  return Object.entries(totals)
    .map(([sport, minutes]) => ({ sport, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
}

/** Résumé de la semaine courante toutes sources confondues (Accueil, §6.1). */
export function currentWeekSummary(items: Workout[]) {
  const weekStart = startOfWeek(new Date());
  const week = items.filter((w) => w.date >= weekStart);
  const bySport: Record<string, number> = {};
  let totalDurationSec = 0;
  let totalDistanceM = 0;
  for (const w of week) {
    bySport[w.sport] = (bySport[w.sport] ?? 0) + 1;
    totalDurationSec += w.durationSec ?? 0;
    totalDistanceM += w.distanceM ?? 0;
  }
  return { count: week.length, bySport, totalDurationSec, totalDistanceM };
}

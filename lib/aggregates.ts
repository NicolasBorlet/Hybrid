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

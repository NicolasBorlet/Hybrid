import { cacheLife, cacheTag } from "next/cache";
import { TAG_LIFTOSAUR } from "@/lib/cache-tags";

/**
 * Intégration Liftosaur — clé API personnelle (Bearer), strictement lecture
 * (GET), gratuite (§2.3). Liftosaur reste la source de vérité pour la muscu ;
 * on se contente d'observer et d'agréger. La clé reste côté serveur.
 */

export function liftosaurConfigured(): boolean {
  return Boolean(process.env.LIFTOSAUR_API_KEY);
}

export type LiftosaurWorkout = {
  id: string;
  startTime?: number; // epoch ms
  programName?: string;
  dayName?: string;
  exercises?: unknown;
};

/**
 * Lecture cachée des séances Liftosaur (même logique de Data Cache que Strava :
 * SSR + cache court côté data-fetching). Défensif : renvoie [] si non configuré
 * ou si l'API répond en erreur, pour garder l'app fonctionnelle.
 */
export async function getCachedLiftosaurWorkouts(
  apiKey: string,
): Promise<LiftosaurWorkout[]> {
  "use cache";
  const ttl = Number(process.env.LIFTOSAUR_CACHE_TTL ?? 900) || 900;
  cacheLife({ stale: ttl, revalidate: ttl, expire: ttl * 6 });
  cacheTag(TAG_LIFTOSAUR);

  const base =
    process.env.LIFTOSAUR_API_URL || "https://www.liftosaur.com/api/history";
  try {
    const res = await fetch(base, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: unknown[] = Array.isArray(data)
      ? data
      : Array.isArray((data as { history?: unknown[] })?.history)
        ? (data as { history: unknown[] }).history
        : [];
    return list.map((w, i) => {
      const obj = (w ?? {}) as Record<string, unknown>;
      return {
        id: String(obj.id ?? obj.startTime ?? i),
        startTime: typeof obj.startTime === "number" ? obj.startTime : undefined,
        programName:
          typeof obj.programName === "string" ? obj.programName : undefined,
        dayName: typeof obj.dayName === "string" ? obj.dayName : undefined,
        exercises: obj.exercises,
      };
    });
  } catch {
    return [];
  }
}

export function normalizeLiftosaurWorkout(w: LiftosaurWorkout) {
  return {
    id: `liftosaur:${w.id}`,
    source: "liftosaur" as const,
    externalId: String(w.id),
    sport: "strength",
    date: new Date(w.startTime ?? Date.now()),
    durationSec: null,
    distanceM: null,
    name: w.dayName || w.programName || "Séance muscu",
    raw: w as unknown,
  };
}

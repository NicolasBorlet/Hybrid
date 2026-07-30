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
  durationSec?: number;
  exercises?: unknown;
};

/**
 * Un record d'historique renvoyé par l'API : { id, text }, où `text` est un
 * « Liftoscript Workout » (format texte compact), pas du JSON structuré.
 * Ex. : `2026-03-01T10:00:00Z / program: "5/3/1" / dayName: "Squat Day" /
 * week: 1 / duration: 3600s / exercises: {\n  Squat / 3x5 185lb\n}`.
 */
type LiftosaurHistoryRecord = { id?: number | string; text?: string };

/**
 * Parse l'en-tête d'un Liftoscript Workout pour en extraire les métadonnées
 * (date, programme, jour, durée). On ne cherche pas à décoder chaque exercice —
 * on conserve le texte brut dans `exercises` pour l'affichage / le coach.
 */
function parseLiftoscriptWorkout(text: string): Omit<LiftosaurWorkout, "id"> {
  // Le premier segment (avant le premier " / ") est une date ISO.
  const firstSegment = text.split(" / ")[0]?.trim();
  const ts = firstSegment ? Date.parse(firstSegment) : NaN;

  const program = text.match(/\bprogram:\s*"([^"]*)"/)?.[1];
  const dayName = text.match(/\bdayName:\s*"([^"]*)"/)?.[1];
  const duration = text.match(/\bduration:\s*(\d+(?:\.\d+)?)s/)?.[1];

  // Bloc exercices : tout ce qui est entre les accolades après `exercises:`.
  const exercises = text.match(/exercises:\s*{([\s\S]*)}/)?.[1]?.trim();

  return {
    startTime: Number.isNaN(ts) ? undefined : ts,
    programName: program || undefined,
    dayName: dayName || undefined,
    durationSec: duration ? Math.round(Number(duration)) : undefined,
    exercises: exercises || text,
  };
}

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

  // Base API v1 documentée. On demande le maximum de records par page (200).
  const base =
    process.env.LIFTOSAUR_API_URL || "https://www.liftosaur.com/api/v1/history";
  try {
    const url = new URL(base);
    if (!url.searchParams.has("limit")) url.searchParams.set("limit", "200");

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: { records?: LiftosaurHistoryRecord[] };
    };
    const records = Array.isArray(json?.data?.records)
      ? json.data!.records!
      : [];

    return records.map((rec, i) => {
      const id = String(rec?.id ?? i);
      const text = typeof rec?.text === "string" ? rec.text : "";
      return { id, ...parseLiftoscriptWorkout(text) };
    });
  } catch {
    return [];
  }
}

export type ParsedExercise = {
  name: string;
  sets: {
    reps: string;
    weight: string;
    sets?: string;
    isWarmup: boolean;
  }[];
};

export function parseLiftosaurExercises(exercises: string): ParsedExercise[] {
  if (!exercises) return [];

  const result: ParsedExercise[] = [];
  const lines = exercises.split("\n").map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    // Split by " / " but handle exercise names with commas
    const parts = line.split(" / ");
    if (parts.length < 2) continue;

    const name = parts[0].trim();
    const setsPart = parts.slice(1).join(" / ").trim();

    const sets: ParsedExercise["sets"] = [];
    let isWarmup = false;

    // Split by comma, but handle warmup section
    const segments = setsPart.split(",").map((s) => s.trim());

    for (const segment of segments) {
      if (segment.startsWith("warmup:")) {
        isWarmup = true;
        const warmupSets = segment.replace("warmup:", "").trim();
        const warmupSegments = warmupSets.split(",").map((s) => s.trim());
        for (const ws of warmupSegments) {
          const parsed = parseSetString(ws);
          if (parsed) sets.push({ ...parsed, isWarmup: true });
        }
        isWarmup = false;
      } else {
        const parsed = parseSetString(segment);
        if (parsed) sets.push({ ...parsed, isWarmup: false });
      }
    }

    if (sets.length > 0) {
      result.push({ name, sets });
    }
  }

  return result;
}

function parseSetString(s: string): { reps: string; weight: string; sets: string } | null {
  // Format: "2x6 30kg" or "3x6|6 14kg"
  const match = s.match(/^(\d+)x([\d|]+)\s*(.*)$/);
  if (!match) return null;

  return {
    sets: match[1],
    reps: match[2],
    weight: match[3] || "",
  };
}

/**
 * Extrait une valeur numérique + unité d'un poids Liftosaur (« 30kg », « 185lb »,
 * « 42.5 kg », « bw », « bw+10kg »). Renvoie null si aucun poids exploitable
 * (poids de corps seul, vide). L'unité par défaut est le kg quand un nombre est
 * présent sans suffixe reconnu.
 */
export function parseWeight(
  weight: string | undefined | null,
): { value: number; unit: "kg" | "lb" } | null {
  if (!weight) return null;
  const m = weight.match(/(-?\d+(?:[.,]\d+)?)\s*(kg|lb)?/i);
  if (!m) return null;
  const value = Number(m[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  const unit = (m[2]?.toLowerCase() as "kg" | "lb" | undefined) ?? "kg";
  return { value, unit };
}

/** Premier compte de reps d'une expression « 6 » ou « 6|6|8 ». */
export function parseReps(reps: string | undefined | null): number | null {
  if (!reps) return null;
  const first = reps.split("|")[0];
  const n = Number(first);
  return Number.isFinite(n) ? n : null;
}

export function normalizeLiftosaurWorkout(w: LiftosaurWorkout) {
  return {
    id: `liftosaur:${w.id}`,
    source: "liftosaur" as const,
    externalId: String(w.id),
    sport: "strength",
    date: new Date(w.startTime ?? Date.now()),
    durationSec: w.durationSec ?? null,
    distanceM: null,
    name: w.dayName || w.programName || "Séance muscu",
    raw: w as unknown,
  };
}

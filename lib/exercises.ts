import { randomUUID } from "node:crypto";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, ensureSchema } from "@/lib/db";
import {
  exerciseSets,
  workouts,
  type ExerciseSet,
  type NewExerciseSet,
  type Workout,
} from "@/lib/db/schema";
import {
  parseLiftosaurExercises,
  parseReps,
  parseWeight,
} from "@/lib/liftosaur";

/**
 * Détail des exercices = données dérivées du texte brut Liftosaur stocké sur la
 * séance. On les aplatit dans `exercise_sets` pour pouvoir tracer l'évolution du
 * poids par exercice (page Progression) sans reparser à chaque affichage.
 */

const KG_PER_LB = 0.45359237;

/** Convertit un poids vers l'unité cible (kg ⇄ lb). */
export function convertWeight(
  value: number,
  from: "kg" | "lb",
  to: "kg" | "lb",
): number {
  if (from === to) return value;
  return from === "lb" ? value * KG_PER_LB : value / KG_PER_LB;
}

/**
 * Extrait les lignes d'exercices (avec poids numérique) d'une séance de muscu.
 * Ignore les échauffements et les lignes sans poids exploitable — on veut suivre
 * la charge de travail. Renvoie [] pour une séance non-muscu ou sans exercices.
 */
export function extractExerciseSets(w: Workout): NewExerciseSet[] {
  if (w.sport !== "strength") return [];
  if (!w.raw || typeof w.raw !== "object" || !("exercises" in w.raw)) return [];

  const raw = String((w.raw as { exercises?: unknown }).exercises ?? "");
  const parsed = parseLiftosaurExercises(raw);
  const out: NewExerciseSet[] = [];
  let index = 0;

  for (const exercise of parsed) {
    const name = exercise.name.trim();
    if (!name) continue;
    for (const set of exercise.sets) {
      if (set.isWarmup) continue;
      const weight = parseWeight(set.weight);
      if (!weight) continue; // pas de charge exploitable (poids de corps, vide)
      out.push({
        id: randomUUID(),
        workoutId: w.id,
        exercise: name,
        date: w.date,
        setIndex: index++,
        reps: parseReps(set.reps),
        sets: set.sets ? Number(set.sets) || null : null,
        weight: weight.value,
        unit: weight.unit,
        isWarmup: false,
      });
    }
  }

  return out;
}

/**
 * (Ré)écrit les entrées d'exercices d'une séance de façon idempotente : on
 * supprime les anciennes puis on réinsère celles extraites du texte courant.
 */
export async function storeExerciseSets(w: Workout): Promise<number> {
  await ensureSchema();
  const rows = extractExerciseSets(w);
  await db.delete(exerciseSets).where(eq(exerciseSets.workoutId, w.id));
  if (rows.length > 0) await db.insert(exerciseSets).values(rows);
  return rows.length;
}

/** Extraction pour un lot de séances (utilisé après une synchro). */
export async function storeExerciseSetsFor(items: Workout[]): Promise<number> {
  let total = 0;
  for (const w of items) {
    if (w.sport === "strength") total += await storeExerciseSets(w);
  }
  return total;
}

/**
 * Backfill idempotent : garantit que toute séance de muscu déjà en base a ses
 * entrées d'exercices. On ne retouche que les séances qui n'en ont aucune, pour
 * rester bon marché (usage mono-utilisateur). Appelé au chargement de la page
 * Progression pour que les données existantes apparaissent sans resynchro.
 */
export async function ensureExerciseSetsBackfill(): Promise<number> {
  await ensureSchema();
  const strengthWorkouts = await db
    .select()
    .from(workouts)
    .where(eq(workouts.sport, "strength"));
  if (strengthWorkouts.length === 0) return 0;

  const covered = await db
    .selectDistinct({ workoutId: exerciseSets.workoutId })
    .from(exerciseSets)
    .where(
      inArray(
        exerciseSets.workoutId,
        strengthWorkouts.map((w) => w.id),
      ),
    );
  const coveredIds = new Set(covered.map((r) => r.workoutId));

  let total = 0;
  for (const w of strengthWorkouts) {
    if (coveredIds.has(w.id)) continue;
    total += await storeExerciseSets(w);
  }
  return total;
}

export type ExerciseSummary = {
  name: string;
  unit: "kg" | "lb";
  sessions: number;
  lastDate: Date;
  maxWeight: number; // meilleur poids (dans `unit`)
  lastWeight: number; // meilleur poids de la dernière séance (dans `unit`)
};

/** Unité dominante d'un exercice (celle du plus grand nombre d'entrées). */
function dominantUnit(rows: { unit: string | null }[]): "kg" | "lb" {
  let kg = 0;
  let lb = 0;
  for (const r of rows) {
    if (r.unit === "lb") lb++;
    else kg++;
  }
  return lb > kg ? "lb" : "kg";
}

/**
 * Liste des exercices suivis, avec quelques stats de tête (nb de séances,
 * meilleur poids, dernier poids). Triée par activité récente.
 */
export async function listExercises(): Promise<ExerciseSummary[]> {
  await ensureSchema();
  const rows = await db
    .select()
    .from(exerciseSets)
    .orderBy(desc(exerciseSets.date));

  const byName = new Map<string, ExerciseSet[]>();
  for (const r of rows) {
    const list = byName.get(r.exercise) ?? [];
    list.push(r);
    byName.set(r.exercise, list);
  }

  const out: ExerciseSummary[] = [];
  for (const [name, list] of byName) {
    const unit = dominantUnit(list);
    const toUnit = (r: ExerciseSet) =>
      convertWeight(r.weight ?? 0, (r.unit as "kg" | "lb") ?? "kg", unit);

    const dates = list.map((r) => r.date.getTime());
    const lastTs = Math.max(...dates);
    const sessions = new Set(list.map((r) => r.workoutId)).size;
    const maxWeight = Math.max(...list.map(toUnit));
    const lastWeight = Math.max(
      ...list.filter((r) => r.date.getTime() === lastTs).map(toUnit),
    );

    out.push({
      name,
      unit,
      sessions,
      lastDate: new Date(lastTs),
      maxWeight: round1(maxWeight),
      lastWeight: round1(lastWeight),
    });
  }

  out.sort((a, b) => b.lastDate.getTime() - a.lastDate.getTime());
  return out;
}

export type ProgressionPoint = {
  date: string; // ISO (jour)
  timestamp: number;
  topWeight: number; // meilleur poids de travail de la séance (dans `unit`)
  estimated1rm: number; // 1RM estimé (Epley) du meilleur set
  volume: number; // Σ (poids × reps × séries) de la séance (dans `unit`)
  reps: number | null; // reps du meilleur set
};

export type Progression = {
  name: string;
  unit: "kg" | "lb";
  points: ProgressionPoint[];
  best: { weight: number; date: string } | null; // record de charge
};

/** 1RM estimé (formule d'Epley). */
function epley(weight: number, reps: number | null): number {
  if (!reps || reps <= 1) return weight;
  return weight * (1 + reps / 30);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Série temporelle d'un exercice, agrégée par séance : meilleur poids de
 * travail, 1RM estimé et volume total. Tous les poids sont convertis dans
 * l'unité dominante de l'exercice pour une courbe cohérente.
 */
export async function getProgression(name: string): Promise<Progression> {
  await ensureSchema();
  const rows = await db
    .select()
    .from(exerciseSets)
    .where(eq(exerciseSets.exercise, name))
    .orderBy(exerciseSets.date);

  if (rows.length === 0) {
    return { name, unit: "kg", points: [], best: null };
  }

  const unit = dominantUnit(rows);
  const toUnit = (r: ExerciseSet) =>
    convertWeight(r.weight ?? 0, (r.unit as "kg" | "lb") ?? "kg", unit);

  // Regroupe par séance (workoutId), en gardant la date.
  const bySession = new Map<string, { date: Date; rows: ExerciseSet[] }>();
  for (const r of rows) {
    const g = bySession.get(r.workoutId) ?? { date: r.date, rows: [] };
    g.rows.push(r);
    bySession.set(r.workoutId, g);
  }

  const points: ProgressionPoint[] = [];
  let best: { weight: number; date: string } | null = null;

  for (const { date, rows: sessionRows } of bySession.values()) {
    let topWeight = -Infinity;
    let topReps: number | null = null;
    let est = 0;
    let volume = 0;

    for (const r of sessionRows) {
      const w = toUnit(r);
      const reps = r.reps ?? null;
      const sets = r.sets ?? 1;
      volume += w * (reps ?? 1) * sets;
      if (w > topWeight) {
        topWeight = w;
        topReps = reps;
      }
      est = Math.max(est, epley(w, reps));
    }

    const iso = date.toISOString();
    points.push({
      date: iso,
      timestamp: date.getTime(),
      topWeight: round1(topWeight),
      estimated1rm: round1(est),
      volume: round1(volume),
      reps: topReps,
    });

    if (!best || topWeight > best.weight) {
      best = { weight: round1(topWeight), date: iso };
    }
  }

  points.sort((a, b) => a.timestamp - b.timestamp);
  return { name, unit, points, best };
}

/** Nombre total d'entrées d'exercices en base (indicateur simple). */
export async function exerciseSetsCount(): Promise<number> {
  await ensureSchema();
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(exerciseSets);
  return Number(row?.n ?? 0);
}

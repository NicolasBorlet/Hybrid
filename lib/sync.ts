import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, ensureSchema } from "@/lib/db";
import { workouts, type Workout } from "@/lib/db/schema";

type NormalizedWorkout = {
  id: string;
  source: "strava" | "liftosaur" | "swim_fit_import";
  externalId: string;
  sport: string;
  date: Date;
  durationSec: number | null;
  distanceM: number | null;
  name: string | null;
  raw: unknown;
};

/**
 * Insère les séances normalisées si elles n'existent pas déjà (dédup via
 * source + external_id, §1.6). Renvoie les séances nouvellement ajoutées, pour
 * déclencher le Mode A du coach (§6.2).
 */
export async function upsertWorkouts(
  items: NormalizedWorkout[],
): Promise<Workout[]> {
  await ensureSchema();
  const inserted: Workout[] = [];
  for (const w of items) {
    // Dédup natation cross-source (§3.3) : une nat importée via .fit qui
    // existe déjà sur Strava (même date/durée/sport) est ignorée.
    if (w.source === "swim_fit_import") {
      const dupe = await findSwimDuplicate(w.date, w.durationSec);
      if (dupe) continue;
    }
    const res = await db
      .insert(workouts)
      .values({
        ...w,
        raw: w.raw as never,
      })
      .onConflictDoNothing({ target: [workouts.source, workouts.externalId] })
      .returning();
    if (res[0]) inserted.push(res[0]);
  }
  return inserted;
}

async function findSwimDuplicate(date: Date, durationSec: number | null) {
  const windowMs = 30 * 60 * 1000;
  const from = new Date(date.getTime() - windowMs);
  const to = new Date(date.getTime() + windowMs);
  const rows = await db
    .select()
    .from(workouts)
    .where(
      and(
        eq(workouts.sport, "swim"),
        eq(workouts.source, "strava"),
        gte(workouts.date, from),
        lte(workouts.date, to),
      ),
    );
  if (rows.length === 0) return null;
  if (durationSec == null) return rows[0];
  return (
    rows.find(
      (r) =>
        r.durationSec == null ||
        Math.abs((r.durationSec ?? 0) - durationSec) < 120,
    ) ?? null
  );
}

export async function listWorkouts(sport?: string): Promise<Workout[]> {
  await ensureSchema();
  const q = db.select().from(workouts).orderBy(desc(workouts.date)).limit(200);
  const rows = await q;
  return sport ? rows.filter((r) => r.sport === sport) : rows;
}

export async function getWorkout(id: string): Promise<Workout | null> {
  await ensureSchema();
  const rows = await db
    .select()
    .from(workouts)
    .where(eq(workouts.id, id))
    .limit(1);
  return rows[0] ?? null;
}

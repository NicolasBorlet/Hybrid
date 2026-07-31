import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, ensureSchema } from "@/lib/db";
import { dismissals, workouts, type Workout } from "@/lib/db/schema";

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
  // Séances supprimées manuellement : on ne les réinsère pas à la synchro.
  const dismissed = await dismissedKeys();
  const inserted: Workout[] = [];
  for (const w of items) {
    if (dismissed.has(dismissalKey(w.source, w.externalId))) continue;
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

export type WorkoutPage = {
  items: Workout[];
  total: number;
  page: number; // 1-indexé
  pageSize: number;
  pageCount: number;
};

/**
 * Liste paginée des séances (page Séances). Pagination côté SQL (LIMIT/OFFSET)
 * pour rester léger même avec un gros historique — on ne charge que la page
 * demandée, pas toute la table.
 */
export async function listWorkoutsPage(opts: {
  sport?: string;
  page?: number;
  pageSize?: number;
}): Promise<WorkoutPage> {
  await ensureSchema();
  const pageSize = Math.max(1, opts.pageSize ?? 20);
  const where =
    opts.sport && opts.sport !== "all"
      ? eq(workouts.sport, opts.sport)
      : undefined;

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)` })
    .from(workouts)
    .where(where);
  const total = Number(n ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page ?? 1), pageCount);

  const items = await db
    .select()
    .from(workouts)
    .where(where)
    .orderBy(desc(workouts.date))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return { items, total, page, pageSize, pageCount };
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

function dismissalKey(source: string, externalId: string): string {
  return `${source}::${externalId}`;
}

/** Ensemble des couples (source, externalId) supprimés manuellement. */
async function dismissedKeys(): Promise<Set<string>> {
  const rows = await db
    .select({ source: dismissals.source, externalId: dismissals.externalId })
    .from(dismissals);
  return new Set(rows.map((r) => dismissalKey(r.source, r.externalId)));
}

/**
 * Pose un tombstone pour une séance : la synchro suivante ne la réinsérera pas
 * depuis la source. Idempotent (clé primaire composite).
 */
export async function dismissWorkout(w: Workout): Promise<void> {
  await ensureSchema();
  await db
    .insert(dismissals)
    .values({ source: w.source, externalId: w.externalId })
    .onConflictDoNothing({
      target: [dismissals.source, dismissals.externalId],
    });
}

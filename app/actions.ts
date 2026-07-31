"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { db, ensureSchema } from "@/lib/db";
import {
  checkins,
  coachAdvices,
  exerciseSets,
  profile,
  workouts,
} from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { TAG_LIFTOSAUR, TAG_STRAVA } from "@/lib/cache-tags";
import {
  getCachedStravaActivities,
  getValidStravaToken,
  isStravaStrength,
  normalizeStravaActivity,
} from "@/lib/strava";
import {
  getCachedLiftosaurWorkouts,
  liftosaurConfigured,
  normalizeLiftosaurWorkout,
} from "@/lib/liftosaur";
import { normalizeSwimImport, parseFitSwim } from "@/lib/fit";
import { dismissWorkout, getWorkout, upsertWorkouts } from "@/lib/sync";
import { storeExerciseSetsFor } from "@/lib/exercises";
import { generateGlobalReview, generatePostSessionAdvice } from "@/lib/coach";

/**
 * Flux « Synchroniser » (§6.2). `force` = bouton rafraîchir : on invalide le
 * Data Cache (revalidateTag) pour bypasser le cache court et retaper l'API ;
 * sinon on lit la version cachée. Nouvelles séances → stockées → Mode A.
 */
export async function syncData(force = false) {
  if (force) {
    // Bouton « rafraîchir » : expire immédiatement le Data Cache pour bypasser
    // le cache court et retaper l'API au prochain read (read-your-own-writes).
    updateTag(TAG_STRAVA);
    updateTag(TAG_LIFTOSAUR);
  }

  const normalized = [];

  const strava = await getValidStravaToken();
  if (strava) {
    const activities = await getCachedStravaActivities(
      strava.token,
      strava.athleteId,
    );
    // On ignore la muscu enregistrée par la montre côté Strava : Liftosaur est
    // la source de vérité pour la muscu, sinon on aurait des doublons.
    normalized.push(
      ...activities
        .filter((a) => !isStravaStrength(a))
        .map(normalizeStravaActivity),
    );
  }

  if (liftosaurConfigured()) {
    const lifts = await getCachedLiftosaurWorkouts(
      process.env.LIFTOSAUR_API_KEY as string,
    );
    normalized.push(...lifts.map(normalizeLiftosaurWorkout));
  }

  // Purge des séances de muscu Strava éventuellement stockées lors d'une synchro
  // antérieure (avant ce filtrage) — pour repartir propre, Liftosaur faisant foi.
  await purgeStravaStrength();

  const inserted = await upsertWorkouts(normalized);

  // Détail des exercices (poids par exercice) pour les nouvelles séances muscu,
  // afin d'alimenter la page Progression.
  try {
    await storeExerciseSetsFor(inserted);
  } catch {
    // dérivé optionnel : ne fait pas échouer la synchro.
  }

  // Mode A pour chaque nouvelle séance détectée (§3.1).
  for (const w of inserted) {
    try {
      await generatePostSessionAdvice(w);
    } catch {
      // le coach est optionnel : on n'échoue pas la synchro s'il est absent.
    }
  }

  revalidatePath("/");
  revalidatePath("/seances");
  revalidatePath("/progression");
  return { synced: normalized.length, added: inserted.length };
}

/**
 * Supprime les séances de muscu importées de Strava (source='strava',
 * sport='strength') ainsi que leurs avis coach — Liftosaur est la source de
 * vérité pour la muscu (§3.3). Idempotent : ne fait rien s'il n'y en a pas.
 */
async function purgeStravaStrength(): Promise<void> {
  await ensureSchema();
  const rows = await db
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.source, "strava"), eq(workouts.sport, "strength")));
  for (const { id } of rows) {
    await db.delete(coachAdvices).where(eq(coachAdvices.workoutId, id));
    await db.delete(exerciseSets).where(eq(exerciseSets.workoutId, id));
    await db.delete(workouts).where(eq(workouts.id, id));
  }
}

/** Import manuel d'un .fit Swim.com (§2.4), parsing serveur. */
export async function importFit(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Aucun fichier" };
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const parsed = parseFitSwim(buffer);
    const inserted = await upsertWorkouts([normalizeSwimImport(parsed)]);
    for (const w of inserted) {
      try {
        await generatePostSessionAdvice(w);
      } catch {}
    }
    revalidatePath("/seances");
    revalidatePath("/");
    return { ok: true, added: inserted.length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function saveProfile(formData: FormData) {
  await ensureSchema();
  const goals = String(formData.get("goals") ?? "");
  const constraints = String(formData.get("constraints") ?? "");
  const hrMaxRaw = formData.get("hrMax");
  const hrMax = hrMaxRaw ? Number(hrMaxRaw) : null;
  await db
    .insert(profile)
    .values({ id: "me", goals, constraints, hrMax })
    .onConflictDoUpdate({
      target: profile.id,
      set: { goals, constraints, hrMax },
    });
  revalidatePath("/profil");
}

export async function saveCheckin(formData: FormData) {
  await ensureSchema();
  await db.insert(checkins).values({
    id: randomUUID(),
    date: new Date(),
    sleepHours: formData.get("sleepHours")
      ? Number(formData.get("sleepHours"))
      : null,
    fatigue: formData.get("fatigue") ? Number(formData.get("fatigue")) : null,
    soreness: formData.get("soreness") ? Number(formData.get("soreness")) : null,
    note: String(formData.get("note") ?? "") || null,
  });
  revalidatePath("/profil");
}

/** Mode B — bilan global à la demande (§3.2). */
export async function runGlobalReview() {
  await generateGlobalReview();
  revalidatePath("/coach");
}

/** Export JSON téléchargeable (§5). Renvoie la chaîne, téléchargée côté client. */
export async function exportData(): Promise<string> {
  await ensureSchema();
  const [w, c] = await Promise.all([
    db.select().from(workouts),
    db.select().from(checkins),
  ]);
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), workouts: w, checkins: c },
    null,
    2,
  );
}

/**
 * Suppression d'une séance (avec ses avis coach + détail exos associés). On pose
 * un tombstone (source, externalId) pour que la prochaine synchro ne la
 * réinsère pas depuis la source — sinon le miroir la ferait réapparaître.
 */
export async function deleteWorkout(id: string) {
  await ensureSchema();
  const w = await getWorkout(id);
  if (w) await dismissWorkout(w);
  await db.delete(coachAdvices).where(eq(coachAdvices.workoutId, id));
  await db.delete(exerciseSets).where(eq(exerciseSets.workoutId, id));
  await db.delete(workouts).where(eq(workouts.id, id));
  revalidatePath("/");
  revalidatePath("/seances");
  revalidatePath("/progression");
}

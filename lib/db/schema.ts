import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Modèle de données = cache/miroir des données externes + agrégats (spec §1.6).
 * Aucune saisie de séance : on reflète Strava / Liftosaur / imports .fit.
 */

/** Séance (wrapper générique, §1.1). `source` + `externalId` dédupliquent. */
export const workouts = sqliteTable("workouts", {
  id: text("id").primaryKey(),
  source: text("source", {
    enum: ["strava", "liftosaur", "swim_fit_import"],
  }).notNull(),
  externalId: text("external_id").notNull(),
  sport: text("sport").notNull(), // run | swim | strength | ride ...
  date: integer("date", { mode: "timestamp" }).notNull(),
  durationSec: integer("duration_sec"),
  distanceM: real("distance_m"),
  name: text("name"),
  // Charge utile brute renvoyée par la source, pour le Mode A du coach (§3.1).
  raw: text("raw", { mode: "json" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/**
 * Détail structuré des exercices de muscu, extrait du texte brut Liftosaur au
 * moment de la synchro (§2.3). On aplatit chaque ligne d'exercice en une entrée
 * avec un poids *numérique* + unité, ce qui permet de tracer l'évolution du
 * poids par exercice dans le temps (page Progression). `date` est dénormalisée
 * depuis la séance pour tracer/filtrer sans jointure.
 */
export const exerciseSets = sqliteTable("exercise_sets", {
  id: text("id").primaryKey(),
  workoutId: text("workout_id").notNull(),
  exercise: text("exercise").notNull(), // nom normalisé de l'exercice
  date: integer("date", { mode: "timestamp" }).notNull(),
  setIndex: integer("set_index").notNull(), // ordre de la ligne dans la séance
  reps: integer("reps"), // premier compte de reps (ex. "6|6" → 6)
  sets: integer("sets"), // nb de séries de la ligne (ex. "3x6" → 3)
  weight: real("weight"), // valeur numérique du poids
  unit: text("unit", { enum: ["kg", "lb"] }), // unité d'origine
  isWarmup: integer("is_warmup", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** Avis du coach IA rattaché à une séance (Mode A) ou global (Mode B), §3. */
export const coachAdvices = sqliteTable("coach_advices", {
  id: text("id").primaryKey(),
  mode: text("mode", { enum: ["post_session", "global"] }).notNull(),
  workoutId: text("workout_id"),
  model: text("model"),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** Tokens OAuth / clés API — côté serveur uniquement (§2.2, §2.3, §4.3). */
export const connections = sqliteTable("connections", {
  provider: text("provider").primaryKey(), // strava | liftosaur
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiresAt: integer("expires_at"), // epoch seconds
  externalId: text("external_id"), // athlete id Strava
  meta: text("meta", { mode: "json" }),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** Profil + check-in récup/contexte : seule vraie saisie manuelle (§1.1). */
export const profile = sqliteTable("profile", {
  id: text("id").primaryKey().default("me"),
  goals: text("goals"),
  levelBySport: text("level_by_sport", { mode: "json" }),
  constraints: text("constraints"),
  hrMax: integer("hr_max"),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/**
 * Tombstones de séances supprimées manuellement. Comme le modèle est un miroir
 * lecture seule des sources, une simple suppression serait réinsérée à la
 * synchro suivante (upsert). On mémorise donc le couple (source, externalId)
 * supprimé pour que `upsertWorkouts` l'ignore durablement.
 */
export const dismissals = sqliteTable("dismissals", {
  source: text("source").notNull(),
  externalId: text("external_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/** Quick check-in récup (sommeil, fatigue, courbatures), §1.1. */
export const checkins = sqliteTable("checkins", {
  id: text("id").primaryKey(),
  date: integer("date", { mode: "timestamp" }).notNull(),
  sleepHours: real("sleep_hours"),
  fatigue: integer("fatigue"), // 1-5
  soreness: integer("soreness"), // 1-5
  note: text("note"),
});

export type Workout = typeof workouts.$inferSelect;
export type CoachAdvice = typeof coachAdvices.$inferSelect;
export type Connection = typeof connections.$inferSelect;
export type ExerciseSet = typeof exerciseSets.$inferSelect;
export type NewExerciseSet = typeof exerciseSets.$inferInsert;

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Client SQLite (Turso/LibSQL, §4.2). En dev, un simple fichier `local.db`.
 * En prod, DATABASE_URL pointe vers Turso avec un token.
 */
const client = createClient({
  url: process.env.DATABASE_URL || "file:local.db",
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });

let initialized: Promise<void> | null = null;

/**
 * Création idempotente des tables (CREATE TABLE IF NOT EXISTS) — évite d'avoir
 * à lancer un outil de migration au runtime pour un usage mono-utilisateur.
 */
export function ensureSchema(): Promise<void> {
  if (!initialized) {
    initialized = (async () => {
      await client.batch(
        [
          `CREATE TABLE IF NOT EXISTS workouts (
            id TEXT PRIMARY KEY,
            source TEXT NOT NULL,
            external_id TEXT NOT NULL,
            sport TEXT NOT NULL,
            date INTEGER NOT NULL,
            duration_sec INTEGER,
            distance_m REAL,
            name TEXT,
            raw TEXT,
            created_at INTEGER NOT NULL DEFAULT (unixepoch())
          )`,
          `CREATE UNIQUE INDEX IF NOT EXISTS workouts_source_external
             ON workouts (source, external_id)`,
          `CREATE TABLE IF NOT EXISTS exercise_sets (
            id TEXT PRIMARY KEY,
            workout_id TEXT NOT NULL,
            exercise TEXT NOT NULL,
            date INTEGER NOT NULL,
            set_index INTEGER NOT NULL,
            reps INTEGER,
            sets INTEGER,
            weight REAL,
            unit TEXT,
            is_warmup INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT (unixepoch())
          )`,
          `CREATE INDEX IF NOT EXISTS exercise_sets_exercise_date
             ON exercise_sets (exercise, date)`,
          `CREATE INDEX IF NOT EXISTS exercise_sets_workout
             ON exercise_sets (workout_id)`,
          `CREATE TABLE IF NOT EXISTS coach_advices (
            id TEXT PRIMARY KEY,
            mode TEXT NOT NULL,
            workout_id TEXT,
            model TEXT,
            content TEXT NOT NULL,
            created_at INTEGER NOT NULL DEFAULT (unixepoch())
          )`,
          `CREATE TABLE IF NOT EXISTS connections (
            provider TEXT PRIMARY KEY,
            access_token TEXT,
            refresh_token TEXT,
            expires_at INTEGER,
            external_id TEXT,
            meta TEXT,
            updated_at INTEGER NOT NULL DEFAULT (unixepoch())
          )`,
          `CREATE TABLE IF NOT EXISTS profile (
            id TEXT PRIMARY KEY DEFAULT 'me',
            goals TEXT,
            level_by_sport TEXT,
            constraints TEXT,
            hr_max INTEGER,
            updated_at INTEGER NOT NULL DEFAULT (unixepoch())
          )`,
          `CREATE TABLE IF NOT EXISTS dismissals (
            source TEXT NOT NULL,
            external_id TEXT NOT NULL,
            created_at INTEGER NOT NULL DEFAULT (unixepoch()),
            PRIMARY KEY (source, external_id)
          )`,
          `CREATE TABLE IF NOT EXISTS checkins (
            id TEXT PRIMARY KEY,
            date INTEGER NOT NULL,
            sleep_hours REAL,
            fatigue INTEGER,
            soreness INTEGER,
            note TEXT
          )`,
        ],
        "write",
      );
    })();
  }
  return initialized;
}

export { schema };

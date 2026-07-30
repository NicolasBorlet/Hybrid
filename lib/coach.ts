import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db, ensureSchema } from "@/lib/db";
import { coachAdvices, profile, type Workout } from "@/lib/db/schema";
import { weeklyAggregates } from "@/lib/aggregates";
import { listWorkouts } from "@/lib/sync";

/**
 * Coach IA (§3). Modèle différencié : économique/rapide pour le Mode A (appelé
 * souvent, une séance à la fois), plus capable pour le Mode B (à la demande,
 * sur des agrégats). Clé Anthropic côté serveur uniquement.
 */

export function coachConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function client(): Anthropic {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

function textOf(msg: Anthropic.Message): string {
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

async function profileContext(): Promise<string> {
  await ensureSchema();
  const rows = await db.select().from(profile).limit(1);
  const p = rows[0];
  if (!p) return "";
  const parts: string[] = [];
  if (p.goals) parts.push(`Objectifs: ${p.goals}`);
  if (p.constraints) parts.push(`Contraintes: ${p.constraints}`);
  if (p.hrMax) parts.push(`FC max: ${p.hrMax}`);
  return parts.length ? `Contexte athlète — ${parts.join(" ; ")}.` : "";
}

/**
 * Mode A — avis post-séance (§3.1). Payload compact : une seule séance telle
 * que renvoyée par la source. Modèle économique.
 */
export async function generatePostSessionAdvice(
  workout: Workout,
): Promise<string> {
  if (!coachConfigured()) return "";
  const ctx = await profileContext();
  const model = process.env.COACH_MODEL_QUICK || "claude-haiku-4-5";

  const payload = {
    sport: workout.sport,
    date: workout.date,
    durationSec: workout.durationSec,
    distanceM: workout.distanceM,
    name: workout.name,
    detail: workout.raw,
  };

  const msg = await client().messages.create({
    model,
    max_tokens: 512,
    system:
      "Tu es un coach multisport concis et bienveillant. Pour la séance " +
      "fournie, donne en français : (1) un avis court, (2) un point " +
      "d'attention, (3) une piste pour la prochaine fois. 4 phrases max. " +
      ctx,
    messages: [
      {
        role: "user",
        content: `Nouvelle séance détectée :\n${JSON.stringify(payload)}`,
      },
    ],
  });
  const content = textOf(msg);
  if (content) {
    await db.insert(coachAdvices).values({
      id: randomUUID(),
      mode: "post_session",
      workoutId: workout.id,
      model,
      content,
    });
  }
  return content;
}

/**
 * Mode B — bilan global (§3.2). Payload = agrégats calculés côté serveur
 * (jamais l'historique brut). Modèle capable.
 */
export async function generateGlobalReview(weeks = 8): Promise<string> {
  if (!coachConfigured()) return "";
  const items = await listWorkouts();
  const aggregates = weeklyAggregates(items, weeks);
  const ctx = await profileContext();
  const model = process.env.COACH_MODEL_DEEP || "claude-opus-5";

  const msg = await client().messages.create({
    model,
    max_tokens: 1200,
    system:
      "Tu es un coach multisport. À partir des agrégats hebdomadaires " +
      "(volume par sport, tendance de charge), fais un bilan d'évolution en " +
      "français : tendance générale, points forts, risques (charge/monotonie), " +
      "et 2-3 recommandations concrètes. " +
      ctx,
    messages: [
      {
        role: "user",
        content: `Agrégats des ${weeks} dernières semaines :\n${JSON.stringify(
          aggregates,
        )}`,
      },
    ],
  });
  const content = textOf(msg);
  if (content) {
    await db.insert(coachAdvices).values({
      id: randomUUID(),
      mode: "global",
      model,
      content,
    });
  }
  return content;
}

export async function listAdvices(mode?: "post_session" | "global") {
  await ensureSchema();
  const rows = await db
    .select()
    .from(coachAdvices)
    .orderBy(desc(coachAdvices.createdAt))
    .limit(50);
  return mode ? rows.filter((r) => r.mode === mode) : rows;
}

export async function adviceForWorkout(workoutId: string) {
  await ensureSchema();
  const rows = await db
    .select()
    .from(coachAdvices)
    .where(eq(coachAdvices.workoutId, workoutId))
    .orderBy(desc(coachAdvices.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

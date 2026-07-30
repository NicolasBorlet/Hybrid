import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db, ensureSchema } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { TAG_STRAVA } from "@/lib/cache-tags";

/**
 * Intégration Strava — OAuth2 lecture seule (§2.2). Le `client_secret` et les
 * tokens ne quittent jamais le serveur. L'app ne fait que lire.
 */

const STRAVA_API = "https://www.strava.com/api/v3";
const STRAVA_OAUTH = "https://www.strava.com/oauth";

export type StravaActivity = {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date: string;
  elapsed_time: number;
  moving_time: number;
  distance: number;
  total_elevation_gain?: number;
  average_heartrate?: number;
  average_speed?: number;
};

export function stravaConfigured(): boolean {
  return Boolean(
    process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET,
  );
}

function redirectUri(): string {
  const base = process.env.APP_URL || "http://localhost:3000";
  return `${base}/api/strava/callback`;
}

/** URL d'autorisation OAuth (scope lecture seule). */
export function stravaAuthUrl(): string {
  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID || "",
    redirect_uri: redirectUri(),
    response_type: "code",
    approval_prompt: "auto",
    scope: "read,activity:read_all",
  });
  return `${STRAVA_OAUTH}/authorize?${params}`;
}

/** Échange du code d'autorisation contre des tokens (forcément côté serveur). */
export async function exchangeStravaCode(code: string): Promise<void> {
  const res = await fetch(`${STRAVA_OAUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Strava token exchange failed: ${res.status}`);
  const data = await res.json();
  await ensureSchema();
  await db
    .insert(connections)
    .values({
      provider: "strava",
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
      externalId: String(data.athlete?.id ?? ""),
      meta: data.athlete ?? null,
    })
    .onConflictDoUpdate({
      target: connections.provider,
      set: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at,
        externalId: String(data.athlete?.id ?? ""),
        meta: data.athlete ?? null,
      },
    });
}

export async function getStravaConnection() {
  await ensureSchema();
  const rows = await db
    .select()
    .from(connections)
    .where(eq(connections.provider, "strava"))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Renvoie un access token valide, en le rafraîchissant si nécessaire.
 * Écriture en base (rotation du refresh token) — appelé hors scope `use cache`.
 */
export async function getValidStravaToken(): Promise<{
  token: string;
  athleteId: string;
} | null> {
  const conn = await getStravaConnection();
  if (!conn?.refreshToken) return null;

  const now = Math.floor(Date.now() / 1000);
  if (conn.accessToken && conn.expiresAt && conn.expiresAt - 60 > now) {
    return { token: conn.accessToken, athleteId: conn.externalId ?? "" };
  }

  const res = await fetch(`${STRAVA_OAUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: conn.refreshToken,
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = await res.json();
  await db
    .update(connections)
    .set({
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
    })
    .where(eq(connections.provider, "strava"));
  return { token: data.access_token, athleteId: conn.externalId ?? "" };
}

/**
 * ▶ Cœur du cache de données (spec §2.2).
 *
 * `use cache` + `cacheLife` : la réponse Strava est considérée valide
 * STRAVA_CACHE_TTL secondes. La page reste rendue dynamiquement à chaque
 * requête (SSR), mais elle lit cette donnée en cache au lieu de retaper l'API
 * Strava à chaque affichage — ce qui protège des rate limits comptés par app.
 *
 * `cacheTag(TAG_STRAVA)` : le bouton « rafraîchir » (§6.2) appelle
 * revalidateTag(TAG_STRAVA) pour forcer un refetch au prochain chargement.
 *
 * L'access token est passé en argument (valeur runtime lue hors du scope
 * caché) — pattern recommandé pour les données personnalisées.
 */
export async function getCachedStravaActivities(
  accessToken: string,
  athleteId: string,
  perPage = 30,
): Promise<StravaActivity[]> {
  "use cache";
  const ttl = Number(process.env.STRAVA_CACHE_TTL ?? 600) || 600;
  cacheLife({ stale: ttl, revalidate: ttl, expire: ttl * 6 });
  cacheTag(TAG_STRAVA);
  // athleteId participe à la clé de cache (données par athlète).
  void athleteId;

  const res = await fetch(
    `${STRAVA_API}/athlete/activities?per_page=${perPage}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    // 429 = rate limit atteint : on renvoie une liste vide plutôt que planter.
    return [];
  }
  return (await res.json()) as StravaActivity[];
}

/**
 * Détecte une activité de musculation côté Strava (souvent enregistrée par une
 * montre/bracelet : `sport_type` = WeightTraining, Crossfit, HIIT…). Liftosaur
 * étant la source de vérité pour la muscu, ces activités sont filtrées à la
 * synchro (§3.3) pour éviter les doublons.
 */
export function isStravaStrength(a: StravaActivity): boolean {
  const type = (a.sport_type || a.type || "").toLowerCase();
  return (
    type.includes("weight") ||
    type.includes("crossfit") ||
    type.includes("hiit") ||
    type === "workout"
  );
}

/** Normalise une activité Strava vers le modèle miroir (§1.3/1.4/1.5). */
export function normalizeStravaActivity(a: StravaActivity) {
  const type = (a.sport_type || a.type || "").toLowerCase();
  let sport = "other";
  if (type.includes("run")) sport = "run";
  else if (type.includes("swim")) sport = "swim";
  else if (type.includes("ride") || type.includes("bike") || type.includes("cycl"))
    sport = "ride";
  else if (isStravaStrength(a)) sport = "strength";
  return {
    id: `strava:${a.id}`,
    source: "strava" as const,
    externalId: String(a.id),
    sport,
    date: new Date(a.start_date),
    durationSec: a.moving_time || a.elapsed_time || null,
    distanceM: a.distance ?? null,
    name: a.name ?? null,
    raw: a as unknown,
  };
}

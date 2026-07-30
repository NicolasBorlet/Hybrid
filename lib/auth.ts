/**
 * Protection d'accès minimale (§4.3) : un mot de passe unique en variable
 * d'environnement, vérifié via un cookie. Les tokens Strava / clé Liftosaur
 * restent côté serveur et ne transitent jamais par le navigateur.
 */

export const AUTH_COOKIE = "hybrid_auth";

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Jeton attendu dans le cookie = hash du mot de passe applicatif. */
export async function expectedToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return null; // pas de mot de passe configuré => accès libre (dev)
  return sha256Hex(`hybrid:${pw}`);
}

export async function isValidPassword(candidate: string): Promise<boolean> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return true;
  return candidate === pw;
}

export async function tokenForPassword(): Promise<string> {
  return (await expectedToken()) ?? "";
}

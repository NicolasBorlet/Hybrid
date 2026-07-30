import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { exchangeStravaCode } from "@/lib/strava";

/** Callback OAuth Strava — échange serveur du code contre les tokens (§2.2). */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const base = process.env.APP_URL || request.nextUrl.origin;
  if (!code) {
    return NextResponse.redirect(new URL("/profil?strava=error", base));
  }
  try {
    await exchangeStravaCode(code);
    return NextResponse.redirect(new URL("/profil?strava=ok", base));
  } catch {
    return NextResponse.redirect(new URL("/profil?strava=error", base));
  }
}

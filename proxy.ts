import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE, expectedToken } from "@/lib/auth";

/**
 * Proxy (ex-middleware, renommé en Next.js 16). Protège toutes les routes
 * derrière le mot de passe applicatif (§4.3). Redirige vers /login si absent.
 */
export async function proxy(request: NextRequest) {
  const expected = await expectedToken();
  // Pas de mot de passe configuré : on laisse passer (utile en dev local).
  if (!expected) return NextResponse.next();

  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  if (cookie === expected) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("from", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Tout sauf /login, la route d'auth, et les assets statiques.
  matcher: [
    "/((?!login|api/auth|_next/static|_next/image|favicon.ico|icon0.svg|icon1.png|apple-icon.png|manifest.webmanifest|web-app-manifest).*)",
  ],
};

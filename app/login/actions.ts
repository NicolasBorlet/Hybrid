"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, isValidPassword, tokenForPassword } from "@/lib/auth";

export async function login(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const from = String(formData.get("from") ?? "/") || "/";
  if (!(await isValidPassword(password))) {
    redirect(`/login?error=1&from=${encodeURIComponent(from)}`);
  }
  const store = await cookies();
  store.set(AUTH_COOKIE, await tokenForPassword(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  redirect(from);
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import Nav from "@/components/Nav";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Hybrid — coach multisport",
  description: "Vos séances Strava, Liftosaur et Swim.com, avec un coach IA.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <header
          className="sticky top-0 z-10 border-b backdrop-blur"
          style={{
            borderColor: "var(--border)",
            background: "color-mix(in oklab, var(--bg) 85%, transparent)",
          }}
        >
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-3">
            <Link href="/" className="flex items-center gap-2 font-bold">
              <span
                className="grid h-7 w-7 place-items-center rounded-lg text-sm"
                style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
              >
                H
              </span>
              Hybrid
            </Link>
            <div className="ml-auto">
              {/* Nav lit le pathname (donnée de requête) → différé hors du shell. */}
              <Suspense fallback={<div style={{ height: 34 }} />}>
                <Nav />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
      </body>
    </html>
  );
}

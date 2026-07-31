import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import SyncButton from "@/components/SyncButton";
import TrendChart from "@/components/TrendChart";
import { listWorkouts } from "@/lib/sync";
import { listAdvices } from "@/lib/coach";
import {
  currentWeekSummary,
  sportBreakdown,
  weeklyVolumeSeries,
} from "@/lib/aggregates";
import { getStravaConnection, stravaConfigured } from "@/lib/strava";
import { liftosaurConfigured } from "@/lib/liftosaur";
import { coachConfigured } from "@/lib/coach";
import {
  fmtDistance,
  fmtDuration,
  sportColor,
  sportLabel,
  timeAgo,
} from "@/lib/format";

export default function Home() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cette semaine</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Résumé toutes sources confondues.
          </p>
        </div>
        <SyncButton />
      </div>

      <Suspense fallback={<Skeleton h={96} />}>
        <WeekSummary />
      </Suspense>

      <Suspense fallback={<Skeleton h={300} />}>
        <Trend />
      </Suspense>

      <Suspense fallback={<Skeleton h={70} />}>
        <Connections />
      </Suspense>

      <Suspense fallback={<Skeleton h={120} />}>
        <LastAdvice />
      </Suspense>
    </div>
  );
}

async function WeekSummary() {
  await connection(); // données par requête (miroir DB + heure courante)
  const items = await listWorkouts();
  const s = currentWeekSummary(items);
  const tiles = [
    { label: "Séances", value: String(s.count) },
    { label: "Volume", value: fmtDuration(s.totalDurationSec) },
    { label: "Distance", value: fmtDistance(s.totalDistanceM) },
  ];
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-xs uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              {t.label}
            </div>
            <div className="mt-1 text-2xl font-bold">{t.value}</div>
          </div>
        ))}
      </div>
      {Object.keys(s.bySport).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(s.bySport).map(([sport, n]) => (
            <span key={sport} className="tag">
              <span className="dot" style={{ background: sportColor(sport) }} />
              {sportLabel(sport)} · {n}
            </span>
          ))}
        </div>
      )}
      {items.length === 0 && (
        <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
          Aucune séance encore. Clique sur « Rafraîchir » après avoir connecté
          Strava, ou importe un .fit depuis <Link href="/profil" className="underline">Profil</Link>.
        </p>
      )}
    </div>
  );
}

async function Trend() {
  await connection(); // miroir DB, rendu par requête
  const items = await listWorkouts();
  const series = weeklyVolumeSeries(items, 12);
  const sports = sportBreakdown(series).map((s) => s.sport);
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Volume — 12 dernières semaines</h2>
        <span className="text-xs" style={{ color: "var(--muted)" }}>
          durée hebdo par sport
        </span>
      </div>
      <TrendChart series={series} sports={sports} />
    </div>
  );
}

async function Connections() {
  await connection();
  const strava = await getStravaConnection();
  const rows = [
    {
      name: "Strava",
      ok: Boolean(strava?.refreshToken),
      hint: !stravaConfigured()
        ? "clés OAuth manquantes"
        : strava?.refreshToken
          ? `dernière synchro ${timeAgo(strava.updatedAt)}`
          : "non connecté",
    },
    {
      name: "Liftosaur",
      ok: liftosaurConfigured(),
      hint: liftosaurConfigured() ? "clé API configurée" : "clé API manquante",
    },
    {
      name: "Coach IA",
      ok: coachConfigured(),
      hint: coachConfigured() ? "actif" : "clé Anthropic manquante",
    },
  ];
  return (
    <div className="card p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center gap-2">
            <span
              className="dot"
              style={{ background: r.ok ? "var(--accent)" : "var(--muted)" }}
            />
            <span className="font-semibold">{r.name}</span>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              {r.hint}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

async function LastAdvice() {
  await connection();
  const advices = await listAdvices();
  const last = advices[0];
  if (!last) return null;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="tag">Dernier avis du coach</span>
        <Link href="/coach" className="text-sm underline" style={{ color: "var(--muted)" }}>
          Tout voir
        </Link>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
        {last.content}
      </p>
    </div>
  );
}

function Skeleton({ h }: { h: number }) {
  return (
    <div
      className="card animate-pulse"
      style={{ height: h, background: "var(--surface-2)" }}
    />
  );
}

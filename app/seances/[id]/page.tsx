import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkout } from "@/lib/sync";
import { adviceForWorkout } from "@/lib/coach";
import {
  fmtDate,
  fmtDistance,
  fmtDuration,
  sportColor,
  sportLabel,
} from "@/lib/format";

export default function WorkoutDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-6">
      <Link href="/seances" className="text-sm underline" style={{ color: "var(--muted)" }}>
        ← Séances
      </Link>
      <Suspense fallback={<p style={{ color: "var(--muted)" }}>Chargement…</p>}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = await getWorkout(decodeURIComponent(id));
  if (!w) notFound();
  const advice = await adviceForWorkout(w.id);

  const stats = [
    { label: "Durée", value: fmtDuration(w.durationSec) },
    { label: "Distance", value: fmtDistance(w.distanceM) },
    { label: "Date", value: fmtDate(w.date) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="tag">
          <span className="dot" style={{ background: sportColor(w.sport) }} />
          {sportLabel(w.sport)}
        </span>
        <h1 className="mt-2 text-2xl font-bold">{w.name ?? "Séance"}</h1>
        <p className="text-xs uppercase tracking-wide" style={{ color: "var(--muted)" }}>
          source · {w.source.replace("_", " ")}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="text-xs uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              {s.label}
            </div>
            <div className="mt-1 text-lg font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <span className="tag">Avis du coach</span>
        {advice ? (
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
            {advice.content}
          </p>
        ) : (
          <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
            Pas encore d&apos;avis pour cette séance.
          </p>
        )}
      </div>

      <details className="card p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Données brutes
        </summary>
        <pre className="mt-3 overflow-x-auto text-xs" style={{ color: "var(--muted)" }}>
          {JSON.stringify(w.raw, null, 2)}
        </pre>
      </details>
    </div>
  );
}

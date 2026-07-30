import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ExerciseChart from "@/components/ExerciseChart";
import {
  ensureExerciseSetsBackfill,
  getProgression,
  listExercises,
  type ExerciseSummary,
} from "@/lib/exercises";
import { fmtDate } from "@/lib/format";

export default function ProgressionPage({
  searchParams,
}: {
  searchParams: Promise<{ exo?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Progression</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Évolution du poids par exercice de muscu, dans le temps.
        </p>
      </div>

      <Suspense fallback={<p style={{ color: "var(--muted)" }}>Chargement…</p>}>
        <ProgressionContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProgressionContent({
  searchParams,
}: {
  searchParams: Promise<{ exo?: string }>;
}) {
  await connection(); // miroir DB, rendu par requête
  // Garantit que les séances déjà en base ont leur détail d'exercices.
  await ensureExerciseSetsBackfill();

  const exercises = await listExercises();

  if (exercises.length === 0) {
    return (
      <div className="card p-6">
        <p style={{ color: "var(--muted)" }}>
          Aucun exercice de muscu suivi pour l’instant. Synchronise tes séances
          Liftosaur depuis l’accueil : les exercices avec un poids seront
          extraits automatiquement.
        </p>
        <Link href="/" className="btn btn-accent mt-4">
          ↻ Aller synchroniser
        </Link>
      </div>
    );
  }

  const { exo } = await searchParams;
  const selected =
    exercises.find((e) => e.name === exo)?.name ?? exercises[0].name;
  const progression = await getProgression(selected);

  const current = exercises.find((e) => e.name === selected)!;
  const first = progression.points[0];
  const last = progression.points[progression.points.length - 1];
  const delta =
    first && last ? round1(last.topWeight - first.topWeight) : 0;
  const deltaPct =
    first && first.topWeight > 0
      ? Math.round((delta / first.topWeight) * 100)
      : 0;

  const tiles = [
    {
      label: "Record (PR)",
      value: progression.best
        ? `${progression.best.weight} ${progression.unit}`
        : "—",
      sub: progression.best ? fmtDate(progression.best.date) : undefined,
    },
    {
      label: "Dernier",
      value: `${current.lastWeight} ${progression.unit}`,
      sub: fmtDate(current.lastDate),
    },
    {
      label: "Progression",
      value: `${delta >= 0 ? "+" : ""}${delta} ${progression.unit}`,
      sub: `${deltaPct >= 0 ? "+" : ""}${deltaPct}% depuis le début`,
    },
    {
      label: "Séances",
      value: String(current.sessions),
    },
  ];

  return (
    <div className="space-y-6">
      <ExercisePicker exercises={exercises} selected={selected} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div
              className="text-xs uppercase tracking-wide"
              style={{ color: "var(--muted)" }}
            >
              {t.label}
            </div>
            <div className="mt-1 text-lg font-bold">{t.value}</div>
            {t.sub && (
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                {t.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">{selected}</h2>
        <ExerciseChart points={progression.points} unit={progression.unit} />
      </div>
    </div>
  );
}

function ExercisePicker({
  exercises,
  selected,
}: {
  exercises: ExerciseSummary[];
  selected: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {exercises.map((e) => {
        const active = e.name === selected;
        return (
          <Link
            key={e.name}
            href={`/progression?exo=${encodeURIComponent(e.name)}`}
            className="rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors"
            style={{
              background: active ? "var(--surface-2)" : "transparent",
              border: "1px solid var(--border)",
              color: active ? "var(--text)" : "var(--muted)",
            }}
          >
            {e.name}
            <span className="ml-2 text-xs" style={{ color: "var(--muted)" }}>
              {e.maxWeight}
              {e.unit}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

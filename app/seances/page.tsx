import { Suspense } from "react";
import Link from "next/link";
import WorkoutCard from "@/components/WorkoutCard";
import ImportFit from "@/components/ImportFit";
import { listWorkouts } from "@/lib/sync";
import { SPORTS, sportLabel } from "@/lib/format";

const FILTERS = ["all", "run", "swim", "strength", "ride"] as const;

export default function SeancesPage({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Séances</h1>
        <ImportFit />
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/seances" : `/seances?sport=${f}`}
            className="tag hover:opacity-80"
          >
            {f === "all"
              ? "Tout"
              : SPORTS[f]
                ? sportLabel(f)
                : f}
          </Link>
        ))}
      </div>

      <Suspense fallback={<p style={{ color: "var(--muted)" }}>Chargement…</p>}>
        <WorkoutList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WorkoutList({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string }>;
}) {
  const { sport } = await searchParams;
  const items = await listWorkouts(
    sport && sport !== "all" ? sport : undefined,
  );
  if (items.length === 0) {
    return (
      <p style={{ color: "var(--muted)" }}>
        Aucune séance{sport ? ` en ${sportLabel(sport)}` : ""}. Synchronise ou
        importe un fichier.
      </p>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((w) => (
        <WorkoutCard key={w.id} w={w} />
      ))}
    </div>
  );
}

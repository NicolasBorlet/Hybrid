import { Suspense } from "react";
import Link from "next/link";
import WorkoutCard from "@/components/WorkoutCard";
import ImportFit from "@/components/ImportFit";
import { listWorkoutsPage } from "@/lib/sync";
import { SPORTS, sportLabel } from "@/lib/format";

const FILTERS = ["all", "run", "swim", "strength", "ride"] as const;
const PAGE_SIZE = 20;

export default function SeancesPage({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string; page?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Séances</h1>
        <ImportFit />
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
  searchParams: Promise<{ sport?: string; page?: string }>;
}) {
  const { sport, page: pageRaw } = await searchParams;
  const filter = sport && sport !== "all" ? sport : undefined;
  const page = Math.max(1, Number(pageRaw) || 1);

  const { items, total, page: current, pageCount } = await listWorkoutsPage({
    sport: filter,
    page,
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="space-y-6">
      <SportFilters active={sport ?? "all"} />

      {items.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>
          Aucune séance{filter ? ` en ${sportLabel(filter)}` : ""}. Synchronise
          ou importe un fichier.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((w) => (
              <WorkoutCard key={w.id} w={w} />
            ))}
          </div>
          <Pager
            sport={filter}
            current={current}
            pageCount={pageCount}
            total={total}
          />
        </>
      )}
    </div>
  );
}

function SportFilters({ active }: { active: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {FILTERS.map((f) => {
        const isActive = active === f;
        return (
          <Link
            key={f}
            href={f === "all" ? "/seances" : `/seances?sport=${f}`}
            className="tag hover:opacity-80"
            style={
              isActive
                ? { background: "var(--surface-2)", color: "var(--text)" }
                : undefined
            }
          >
            {f === "all" ? "Tout" : SPORTS[f] ? sportLabel(f) : f}
          </Link>
        );
      })}
    </div>
  );
}

function Pager({
  sport,
  current,
  pageCount,
  total,
}: {
  sport?: string;
  current: number;
  pageCount: number;
  total: number;
}) {
  if (pageCount <= 1) return null;
  const hrefFor = (p: number) => {
    const params = new URLSearchParams();
    if (sport) params.set("sport", sport);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/seances?${qs}` : "/seances";
  };

  return (
    <nav className="flex items-center justify-between gap-3 pt-2">
      <PagerLink
        href={hrefFor(current - 1)}
        disabled={current <= 1}
        label="← Précédent"
      />
      <span className="text-sm" style={{ color: "var(--muted)" }}>
        Page {current} / {pageCount} · {total} séance{total > 1 ? "s" : ""}
      </span>
      <PagerLink
        href={hrefFor(current + 1)}
        disabled={current >= pageCount}
        label="Suivant →"
      />
    </nav>
  );
}

function PagerLink({
  href,
  disabled,
  label,
}: {
  href: string;
  disabled: boolean;
  label: string;
}) {
  if (disabled) {
    return (
      <span className="btn" style={{ opacity: 0.4, cursor: "not-allowed" }}>
        {label}
      </span>
    );
  }
  return (
    <Link href={href} className="btn">
      {label}
    </Link>
  );
}

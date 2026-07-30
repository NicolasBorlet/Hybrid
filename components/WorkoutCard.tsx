import Link from "next/link";
import type { Workout } from "@/lib/db/schema";
import { deleteWorkout } from "@/app/actions";
import {
  fmtDate,
  fmtDistance,
  fmtDuration,
  sportColor,
  sportLabel,
} from "@/lib/format";

export default function WorkoutCard({ w }: { w: Workout }) {
  return (
    <div className="card p-4 transition-colors hover:bg-[var(--surface-2)]">
      <Link
        href={`/seances/${encodeURIComponent(w.id)}`}
        className="block"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="tag">
            <span className="dot" style={{ background: sportColor(w.sport) }} />
            {sportLabel(w.sport)}
          </span>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            {fmtDate(w.date)}
          </span>
        </div>
        <h3 className="mt-2 truncate font-semibold">{w.name ?? "Séance"}</h3>
        <div className="mt-2 flex gap-4 text-sm" style={{ color: "var(--muted)" }}>
          <span>⏱ {fmtDuration(w.durationSec)}</span>
          {w.distanceM ? <span>📏 {fmtDistance(w.distanceM)}</span> : null}
          <span className="ml-auto text-xs uppercase tracking-wide">
            {w.source.replace("_", " ")}
          </span>
        </div>
      </Link>
    </div>
  );
}

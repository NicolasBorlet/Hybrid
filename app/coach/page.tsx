import { Suspense } from "react";
import { connection } from "next/server";
import ReviewButton from "@/components/ReviewButton";
import { coachConfigured, listAdvices } from "@/lib/coach";
import { fmtDate } from "@/lib/format";

export default function CoachPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Coach</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Bilan global à la demande, historique des avis.
          </p>
        </div>
        <ReviewButton disabled={!coachConfigured()} />
      </div>

      {!coachConfigured() && (
        <div className="card p-4 text-sm" style={{ color: "var(--muted)" }}>
          Le coach est désactivé : renseigne <code>ANTHROPIC_API_KEY</code> pour
          l&apos;activer.
        </div>
      )}

      <Suspense fallback={<p style={{ color: "var(--muted)" }}>Chargement…</p>}>
        <Advices />
      </Suspense>
    </div>
  );
}

async function Advices() {
  await connection();
  const advices = await listAdvices();
  if (advices.length === 0) {
    return (
      <p style={{ color: "var(--muted)" }}>
        Aucun avis pour l&apos;instant. Les avis post-séance (Mode A)
        apparaissent après une synchro ; le bilan global (Mode B) se génère avec
        le bouton ci-dessus.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {advices.map((a) => (
        <div key={a.id} className="card p-5">
          <div className="flex items-center justify-between">
            <span className="tag">
              {a.mode === "global" ? "Bilan global" : "Post-séance"}
            </span>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              {fmtDate(a.createdAt)} · {a.model}
            </span>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
            {a.content}
          </p>
        </div>
      ))}
    </div>
  );
}

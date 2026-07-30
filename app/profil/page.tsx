import { Suspense } from "react";
import { connection } from "next/server";
import ImportFit from "@/components/ImportFit";
import ExportButton from "@/components/ExportButton";
import SyncButton from "@/components/SyncButton";
import { saveCheckin, saveProfile } from "@/app/actions";
import { db, ensureSchema } from "@/lib/db";
import { profile } from "@/lib/db/schema";
import {
  getStravaConnection,
  stravaAuthUrl,
  stravaConfigured,
} from "@/lib/strava";
import { liftosaurConfigured } from "@/lib/liftosaur";

export default function ProfilPage() {
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold tracking-tight">Profil &amp; réglages</h1>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Connexions</h2>
        <Suspense fallback={<div className="card p-4">…</div>}>
          <ConnectionsPanel />
        </Suspense>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Import natation (Swim.com)</h2>
        <div className="card p-4">
          <p className="mb-3 text-sm" style={{ color: "var(--muted)" }}>
            Exporte le fichier <code>.fit</code> depuis Swim.com, puis importe-le
            ici. Le parsing se fait côté serveur.
          </p>
          <ImportFit />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Contexte athlète</h2>
        <Suspense fallback={<div className="card p-4">…</div>}>
          <ProfileForm />
        </Suspense>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Check-in récupération</h2>
        <form action={saveCheckin} className="card grid gap-3 p-4 sm:grid-cols-2">
          <label className="text-sm">
            Sommeil (h)
            <input name="sleepHours" type="number" step="0.5" className="input mt-1" />
          </label>
          <label className="text-sm">
            Fatigue (1-5)
            <input name="fatigue" type="number" min="1" max="5" className="input mt-1" />
          </label>
          <label className="text-sm">
            Courbatures (1-5)
            <input name="soreness" type="number" min="1" max="5" className="input mt-1" />
          </label>
          <label className="text-sm">
            Note
            <input name="note" className="input mt-1" />
          </label>
          <div className="sm:col-span-2">
            <button className="btn btn-accent" type="submit">
              Enregistrer le check-in
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Export / sauvegarde</h2>
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <ExportButton />
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            JSON téléchargeable, indépendant du backup de l&apos;hébergeur (§5).
          </span>
        </div>
      </section>
    </div>
  );
}

async function ConnectionsPanel() {
  await connection();
  const strava = await getStravaConnection();
  return (
    <div className="card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold">Strava</div>
          <div className="text-sm" style={{ color: "var(--muted)" }}>
            {!stravaConfigured()
              ? "Renseigne STRAVA_CLIENT_ID / SECRET"
              : strava?.refreshToken
                ? `Connecté (athlète ${strava.externalId || "?"})`
                : "Non connecté"}
          </div>
        </div>
        {stravaConfigured() && (
          <a className="btn" href={stravaAuthUrl()}>
            {strava?.refreshToken ? "Reconnecter" : "Connecter Strava"}
          </a>
        )}
      </div>

      <div className="flex items-center justify-between border-t pt-3" style={{ borderColor: "var(--border)" }}>
        <div>
          <div className="font-semibold">Liftosaur</div>
          <div className="text-sm" style={{ color: "var(--muted)" }}>
            {liftosaurConfigured()
              ? "Clé API configurée (lecture seule)"
              : "Renseigne LIFTOSAUR_API_KEY"}
          </div>
        </div>
        <SyncButton />
      </div>
    </div>
  );
}

async function ProfileForm() {
  await connection();
  await ensureSchema();
  const rows = await db.select().from(profile).limit(1);
  const p = rows[0];
  return (
    <form action={saveProfile} className="card grid gap-3 p-4">
      <label className="text-sm">
        Objectifs
        <textarea name="goals" rows={2} className="textarea mt-1" defaultValue={p?.goals ?? ""} />
      </label>
      <label className="text-sm">
        Contraintes (blessures, dispo, matériel)
        <textarea
          name="constraints"
          rows={2}
          className="textarea mt-1"
          defaultValue={p?.constraints ?? ""}
        />
      </label>
      <label className="text-sm">
        FC max
        <input name="hrMax" type="number" className="input mt-1" defaultValue={p?.hrMax ?? ""} />
      </label>
      <div>
        <button className="btn btn-accent" type="submit">
          Enregistrer
        </button>
      </div>
    </form>
  );
}

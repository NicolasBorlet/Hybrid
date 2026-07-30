import { Suspense } from "react";
import { login } from "./actions";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; error?: string }>;
}) {
  return (
    <div className="mx-auto mt-16 max-w-sm">
      <div className="mb-6 flex items-center gap-2 text-lg font-bold">
        <span
          className="grid h-8 w-8 place-items-center rounded-lg"
          style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
        >
          H
        </span>
        Hybrid
      </div>
      <Suspense fallback={<div className="card p-6" style={{ height: 220 }} />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginForm({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; error?: string }>;
}) {
  const { from = "/", error } = await searchParams;
  return (
    <form action={login} className="card space-y-4 p-6">
      <div>
        <h1 className="text-lg font-semibold">Accès protégé</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Entre le mot de passe applicatif.
        </p>
      </div>
      <input type="hidden" name="from" value={from} />
      <input
        name="password"
        type="password"
        autoFocus
        placeholder="Mot de passe"
        className="input"
      />
      {error && (
        <p className="text-sm" style={{ color: "var(--run)" }}>
          Mot de passe incorrect.
        </p>
      )}
      <button className="btn btn-accent w-full justify-center" type="submit">
        Se connecter
      </button>
    </form>
  );
}

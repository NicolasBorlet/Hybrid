"use client";

import { useState, useTransition } from "react";
import { syncData } from "@/app/actions";

export default function SyncButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-3">
      <button
        className="btn btn-accent"
        disabled={pending}
        onClick={() =>
          start(async () => {
            // force = true : invalide le Data Cache (revalidateTag) puis retape
            // l'API. Sans clic, la page sert la version cachée (§2.2/6.2).
            const res = await syncData(true);
            setMsg(
              `${res.synced} lues · ${res.added} nouvelle(s)`,
            );
          })
        }
      >
        {pending ? "Synchronisation…" : "↻ Rafraîchir"}
      </button>
      {msg && <span className="text-sm" style={{ color: "var(--muted)" }}>{msg}</span>}
    </div>
  );
}

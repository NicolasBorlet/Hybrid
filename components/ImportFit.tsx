"use client";

import { useRef, useState, useTransition } from "react";
import { importFit } from "@/app/actions";

export default function ImportFit() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept=".fit"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const fd = new FormData();
          fd.set("file", file);
          start(async () => {
            const res = await importFit(fd);
            setMsg(
              res.ok
                ? `Import réussi (${res.added} ajout)`
                : `Échec : ${res.error}`,
            );
            if (ref.current) ref.current.value = "";
          });
        }}
      />
      <button
        className="btn"
        disabled={pending}
        onClick={() => ref.current?.click()}
      >
        {pending ? "Import…" : "＋ Importer un .fit (Swim.com)"}
      </button>
      {msg && (
        <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
          {msg}
        </p>
      )}
    </div>
  );
}

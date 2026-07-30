"use client";

import { useTransition } from "react";
import { exportData } from "@/app/actions";

export default function ExportButton() {
  const [pending, start] = useTransition();
  return (
    <button
      className="btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const json = await exportData();
          const blob = new Blob([json], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `hybrid-export-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
        })
      }
    >
      {pending ? "Export…" : "⭳ Exporter mes données"}
    </button>
  );
}

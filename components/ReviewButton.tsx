"use client";

import { useTransition } from "react";
import { runGlobalReview } from "@/app/actions";

export default function ReviewButton({ disabled }: { disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="btn btn-accent"
      disabled={pending || disabled}
      onClick={() => start(() => runGlobalReview())}
      title={disabled ? "Configure ANTHROPIC_API_KEY pour activer le coach" : ""}
    >
      {pending ? "Analyse en cours…" : "Générer un bilan (Mode B)"}
    </button>
  );
}

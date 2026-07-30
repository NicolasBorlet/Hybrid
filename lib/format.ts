export const SPORTS: Record<string, { label: string; color: string }> = {
  run: { label: "Course", color: "var(--run)" },
  swim: { label: "Natation", color: "var(--swim)" },
  strength: { label: "Muscu", color: "var(--strength)" },
  ride: { label: "Vélo", color: "var(--ride)" },
  other: { label: "Autre", color: "var(--muted)" },
};

export function sportLabel(s: string): string {
  return SPORTS[s]?.label ?? s;
}
export function sportColor(s: string): string {
  return SPORTS[s]?.color ?? "var(--muted)";
}

export function fmtDuration(sec?: number | null): string {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h${m.toString().padStart(2, "0")}` : `${m} min`;
}

export function fmtDistance(m?: number | null): string {
  if (!m) return "—";
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

export function fmtDate(d: Date | string | number): string {
  return new Date(d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function timeAgo(d: Date | string | number): string {
  const diff = Date.now() - new Date(d).getTime();
  const h = Math.floor(diff / 3.6e6);
  if (h < 1) return "il y a moins d'une heure";
  if (h < 24) return `il y a ${h}h`;
  const days = Math.floor(h / 24);
  return `il y a ${days} j`;
}

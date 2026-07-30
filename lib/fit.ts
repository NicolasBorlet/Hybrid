import { Decoder, Stream } from "@garmin/fitsdk";

/**
 * Parsing FIT côté serveur (§2.4) — Swim.com n'a pas d'API, seul chemin fiable :
 * export manuel du .fit puis import. Toute la logique de parsing reste à un
 * seul endroit (route d'upload serveur).
 */

export type ParsedSwim = {
  externalId: string;
  date: Date;
  durationSec: number | null;
  distanceM: number | null;
  poolLengthM: number | null;
  lengths: number | null;
  avgHr: number | null;
  strokes: string[];
};

const STROKE_LABELS: Record<number, string> = {
  0: "freestyle",
  1: "backstroke",
  2: "breaststroke",
  3: "butterfly",
  4: "drill",
  5: "mixed",
  6: "im",
};

export function parseFitSwim(buffer: Buffer): ParsedSwim {
  const stream = Stream.fromByteArray(new Uint8Array(buffer));
  const decoder = new Decoder(stream);
  if (!decoder.isFIT() || !decoder.checkIntegrity()) {
    throw new Error("Fichier .fit invalide ou corrompu");
  }
  const { messages } = decoder.read();

  const session = messages.sessionMesgs?.[0] ?? {};
  const activity = messages.activityMesgs?.[0] ?? {};
  const lengths = messages.lengthMesgs ?? [];

  const strokes = new Set<string>();
  for (const l of lengths) {
    const s = l.swimStroke;
    if (typeof s === "number" && STROKE_LABELS[s]) strokes.add(STROKE_LABELS[s]);
    else if (typeof s === "string") strokes.add(s);
  }

  const start: Date =
    session.startTime instanceof Date
      ? session.startTime
      : activity.timestamp instanceof Date
        ? activity.timestamp
        : new Date();

  return {
    externalId: `${start.getTime()}-${session.totalDistance ?? "swim"}`,
    date: start,
    durationSec:
      session.totalTimerTime != null ? Math.round(session.totalTimerTime) : null,
    distanceM: session.totalDistance != null ? session.totalDistance : null,
    poolLengthM: session.poolLength != null ? session.poolLength : null,
    lengths: session.numActiveLengths ?? lengths.length ?? null,
    avgHr: session.avgHeartRate ?? null,
    strokes: [...strokes],
  };
}

export function normalizeSwimImport(p: ParsedSwim) {
  return {
    id: `swim_fit_import:${p.externalId}`,
    source: "swim_fit_import" as const,
    externalId: p.externalId,
    sport: "swim",
    date: p.date,
    durationSec: p.durationSec,
    distanceM: p.distanceM,
    name: "Natation (import .fit)",
    raw: p as unknown,
  };
}

import fs from "node:fs";
import path from "node:path";

/** Tournament match results. Rows come only from data/results.json; never invented. */
export const RESULTS_FILE = path.join(process.cwd(), "data", "results.json");

export type MatchResult = {
  id: string;
  tournament: string;
  date: string | null;
  division: string | null;
  round: string | null;
  sideA: string;
  sideB: string;
  score: string | null;
};

export type Results = { source: string | null; updatedAt: string | null; matches: MatchResult[] };

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

let cache: Results | null = null;

/** Reads data/results.json. A malformed file fails the build. */
export function getResults(): Results {
  if (cache) return cache;
  const raw: unknown = JSON.parse(fs.readFileSync(RESULTS_FILE, "utf8"));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${RESULTS_FILE}: harus berupa objek.`);
  }
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.matches)) {
    throw new Error(`${RESULTS_FILE}: "matches" harus berupa array.`);
  }
  const seen = new Set<string>();
  const matches: MatchResult[] = row.matches.map((item, i) => {
    const e = (item ?? {}) as Record<string, unknown>;
    const id = str(e.id);
    const tournament = str(e.tournament);
    const sideA = str(e.side_a);
    const sideB = str(e.side_b);
    if (!id || !tournament || !sideA || !sideB) {
      throw new Error(`${RESULTS_FILE}: matches[${i}] butuh "id", "tournament", "side_a", dan "side_b".`);
    }
    if (seen.has(id)) {
      throw new Error(`${RESULTS_FILE}: id "${id}" duplikat.`);
    }
    seen.add(id);
    return {
      id,
      tournament,
      date: str(e.date),
      division: str(e.division),
      round: str(e.round),
      sideA,
      sideB,
      score: str(e.score),
    };
  });
  matches.sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.date && !b.date) return -1;
    if (!a.date && b.date) return 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  cache = { source: str(row.source), updatedAt: str(row.updated_at), matches };
  return cache;
}

import fs from "node:fs";
import path from "node:path";

/** Rankings. Rows come only from data/rankings.json; never invented. */
export const RANKINGS_FILE = path.join(process.cwd(), "data", "rankings.json");

export type RankingEntry = { rank: number; name: string; points: number | null };
export type Rankings = { source: string | null; updatedAt: string | null; entries: RankingEntry[] };

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

let cache: Rankings | null = null;

/** Reads data/rankings.json. A malformed file fails the build. */
export function getRankings(): Rankings {
  if (cache) return cache;
  const raw: unknown = JSON.parse(fs.readFileSync(RANKINGS_FILE, "utf8"));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${RANKINGS_FILE}: harus berupa objek.`);
  }
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.entries)) {
    throw new Error(`${RANKINGS_FILE}: "entries" harus berupa array.`);
  }
  const entries: RankingEntry[] = row.entries.map((item, i) => {
    const e = (item ?? {}) as Record<string, unknown>;
    const name = str(e.name);
    if (typeof e.rank !== "number" || !name) {
      throw new Error(`${RANKINGS_FILE}: entries[${i}] butuh "rank" dan "name".`);
    }
    return { rank: e.rank, name, points: typeof e.points === "number" ? e.points : null };
  });
  entries.sort((a, b) => a.rank - b.rank);
  cache = { source: str(row.source), updatedAt: str(row.updated_at), entries };
  return cache;
}

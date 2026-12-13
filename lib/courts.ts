import sample from "@/data/courts-sample.json";

/** Example data for the event-ops table board. No backend yet: nothing here is a real event. */
export type CourtStatus = "live" | "free" | "warmup" | "unavailable";
export type UnavailableReason = "net" | "light";

export type CourtMatch = {
  id: string;
  category: string;
  round: string;
  a: string;
  b: string;
};

export type Court = {
  id: number;
  status: CourtStatus;
  match: CourtMatch | null;
  /** Finished games of the match, as [a, b] points. */
  history: [number, number][];
  /** Current game points, or null when the match has not started. */
  points: [number, number] | null;
  umpire: string | null;
  /** Seconds on the clock (match time, or warm-up time) when the snapshot was taken. */
  elapsedSec: number | null;
  reason: UnavailableReason | null;
};

export type CourtBoardData = {
  venue: string;
  event: string;
  bestOf: number;
  matchesDone: number;
  tables: Court[];
  queue: CourtMatch[];
};

export const STATUSES: readonly CourtStatus[] = ["live", "warmup", "free", "unavailable"];

export function getCourtBoard(): CourtBoardData {
  return sample as CourtBoardData;
}

/** Sets won by each side, from the finished games. */
export function setsWon(history: [number, number][]): [number, number] {
  let a = 0;
  let b = 0;
  for (const [x, y] of history) {
    if (x > y) a += 1;
    else if (y > x) b += 1;
  }
  return [a, b];
}

export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Distinct categories on the tables and in the queue, in first-seen order. */
export function categoriesOf(data: CourtBoardData): string[] {
  const seen: string[] = [];
  const add = (c: string) => {
    if (!seen.includes(c)) seen.push(c);
  };
  for (const t of data.tables) if (t.match) add(t.match.category);
  for (const q of data.queue) add(q.category);
  return seen;
}

/**
 * Same-browser score sync for the referee scoreboard (/meja/[court]/skor), the spectator view
 * (/meja/[court]/penonton), the /meja board, and the live table grid.
 *
 * Transport today: localStorage + BroadcastChannel. Nothing leaves the browser.
 * The read / publish / subscribe surface is the seam for a later Supabase Realtime adapter:
 * keep callers on these functions and swap the transport underneath.
 */
import type { Court } from "@/lib/courts";
import type { Side, Snapshot } from "@/lib/scoring";

/** Current transport. Replace with `"supabase"` when a Realtime adapter lands. */
export const SCORE_SYNC_TRANSPORT = "local" as const;

export type SharedScore = {
  snap: Snapshot;
  opener: Side;
  /**
   * Version of this score in this browser: every accepted referee write gets a higher rev than the one stored.
   * Older writes are refused, so a stale referee tab cannot roll back a newer score. Missing in scores saved
   * by the first version of this feature; those count as rev 0.
   */
  rev: number;
};

const PREFIX = "pingpox:scoreboard:v1:";

export function scoreKey(court: number): string {
  return PREFIX + court;
}

function isCount(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1000;
}

function isScore(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && isCount(v[0]) && isCount(v[1]);
}

/** Parses a stored or broadcast value. Returns null for anything malformed. */
export function parseShared(raw: unknown): SharedScore | null {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object") return null;
  const o = v as { snap?: { done?: unknown; points?: unknown }; opener?: unknown; rev?: unknown };
  const done = o.snap?.done;
  const points = o.snap?.points;
  if (!Array.isArray(done) || !done.every(isScore) || !isScore(points)) return null;
  if (o.opener !== 0 && o.opener !== 1) return null;
  const rev = o.rev === undefined ? 0 : o.rev;
  if (typeof rev !== "number" || !Number.isInteger(rev) || rev < 0) return null;
  return {
    rev,
    snap: { done: done.map(([a, b]): [number, number] => [a, b]), points: [points[0], points[1]] },
    opener: o.opener,
  };
}

/** Last score the referee saved for this table in this browser, or null. */
export function readShared(court: number): SharedScore | null {
  try {
    return parseShared(window.localStorage.getItem(scoreKey(court)));
  } catch {
    return null;
  }
}

/** Last saved scores for several tables. Missing tables are omitted. */
export function readAllShared(courts: readonly number[]): Record<number, SharedScore> {
  const out: Record<number, SharedScore> = {};
  for (const court of courts) {
    const v = readShared(court);
    if (v) out[court] = v;
  }
  return out;
}

/**
 * Overlay a stored referee score onto a table snapshot. Used by /meja and the live grid.
 * A warmup table that has not started scoring keeps its empty points (`null` / "–").
 * Status stays as the board recorded it, so a warmup clock is not relabeled as match time.
 */
export function overlayCourtScore<T extends Court>(table: T, shared: SharedScore | null | undefined): T {
  if (!shared) return table;
  const started =
    shared.snap.done.length > 0 || shared.snap.points[0] > 0 || shared.snap.points[1] > 0;
  if (table.status === "warmup" && !started) return table;
  return {
    ...table,
    history: shared.snap.done.map(([a, b]): [number, number] => [a, b]),
    points: [shared.snap.points[0], shared.snap.points[1]],
  };
}

function openChannel(court: number): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  try {
    return new BroadcastChannel(scoreKey(court));
  } catch {
    return null;
  }
}

export function sameScore(a: { snap: Snapshot; opener: Side }, b: { snap: Snapshot; opener: Side }): boolean {
  return (
    a.opener === b.opener &&
    a.snap.points[0] === b.snap.points[0] &&
    a.snap.points[1] === b.snap.points[1] &&
    a.snap.done.length === b.snap.done.length &&
    a.snap.done.every(([x, y], i) => x === b.snap.done[i][0] && y === b.snap.done[i][1])
  );
}

export type PublishResult =
  | { status: "written"; value: SharedScore }
  /** Another referee tab stored a newer score: nothing was written, and `stored` is that newer score. */
  | { status: "stale"; stored: SharedScore }
  /** The stored score already equals this one: nothing was written. */
  | { status: "unchanged"; stored: SharedScore };

/**
 * Referee side: save the score locally and tell spectator tabs in this browser.
 * `baseRev` is the rev this tab last loaded or wrote. If storage holds a newer rev, the write is refused.
 */
export function publishShared(
  court: number,
  value: { snap: Snapshot; opener: Side },
  baseRev: number,
): PublishResult {
  const stored = readShared(court);
  if (stored && stored.rev > baseRev) return { status: "stale", stored };
  if (stored && stored.rev === baseRev && sameScore(stored, value)) return { status: "unchanged", stored };
  const next: SharedScore = {
    snap: { done: value.snap.done.map(([a, b]): [number, number] => [a, b]), points: [value.snap.points[0], value.snap.points[1]] },
    opener: value.opener,
    rev: Math.max(stored?.rev ?? 0, baseRev) + 1,
  };
  try {
    window.localStorage.setItem(scoreKey(court), JSON.stringify(next));
  } catch {
    // Storage blocked: BroadcastChannel below may still reach open spectator tabs.
  }
  broadcast(court, next);
  return { status: "written", value: next };
}

function broadcast(court: number, value: SharedScore): void {
  const ch = openChannel(court);
  if (ch) {
    try {
      ch.postMessage(value);
    } finally {
      ch.close();
    }
  }
}

/** Drop the stored score for one table and notify listeners in this browser. */
export function clearShared(court: number): void {
  try {
    window.localStorage.removeItem(scoreKey(court));
  } catch {
    // Storage blocked: listeners still get the broadcast below if a channel can open.
  }
  const ch = openChannel(court);
  if (ch) {
    try {
      ch.postMessage({ cleared: true, court });
    } finally {
      ch.close();
    }
  }
}

/** Drop stored scores for several tables (board reset). */
export function clearAllShared(courts: readonly number[]): void {
  for (const court of courts) clearShared(court);
}

function isClearedMessage(data: unknown, court: number): boolean {
  if (!data || typeof data !== "object") return false;
  const o = data as { cleared?: unknown; court?: unknown };
  return o.cleared === true && o.court === court;
}

/** Spectator / board side: call `onChange` whenever the referee saves a new score for this table. Returns an unsubscribe. */
export function subscribeShared(
  court: number,
  onChange: (value: SharedScore) => void,
  onClear?: () => void,
): () => void {
  const key = scoreKey(court);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== key) return;
    if (e.key === null || e.newValue === null) {
      const cur = readShared(court);
      if (cur) onChange(cur);
      else onClear?.();
      return;
    }
    const v = parseShared(e.newValue);
    if (v) onChange(v);
  };
  window.addEventListener("storage", onStorage);
  const ch = openChannel(court);
  if (ch) {
    ch.onmessage = (e: MessageEvent) => {
      if (isClearedMessage(e.data, court)) {
        onClear?.();
        return;
      }
      const v = parseShared(e.data);
      if (v) onChange(v);
    };
  }
  return () => {
    window.removeEventListener("storage", onStorage);
    ch?.close();
  };
}

/** Subscribe to score updates for several tables. Returns an unsubscribe for all of them. */
export function subscribeAllShared(
  courts: readonly number[],
  onChange: (court: number, value: SharedScore) => void,
  onClear?: (court: number) => void,
): () => void {
  const unsubs = courts.map((court) =>
    subscribeShared(
      court,
      (value) => onChange(court, value),
      onClear ? () => onClear(court) : undefined,
    ),
  );
  return () => {
    for (const stop of unsubs) stop();
  };
}

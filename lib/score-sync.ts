/**
 * Same-browser sync between the referee scoreboard (/meja/[court]/skor) and the read-only
 * spectator view (/meja/[court]/penonton). Uses localStorage plus BroadcastChannel only:
 * nothing leaves the browser, and other devices never see these updates.
 */
import type { Side, Snapshot } from "@/lib/scoring";

export type SharedScore = {
  snap: Snapshot;
  opener: Side;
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
  const o = v as { snap?: { done?: unknown; points?: unknown }; opener?: unknown };
  const done = o.snap?.done;
  const points = o.snap?.points;
  if (!Array.isArray(done) || !done.every(isScore) || !isScore(points)) return null;
  if (o.opener !== 0 && o.opener !== 1) return null;
  return {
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

function openChannel(court: number): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  try {
    return new BroadcastChannel(scoreKey(court));
  } catch {
    return null;
  }
}

/** Referee side: save the score locally and tell spectator tabs in this browser. */
export function publishShared(court: number, value: SharedScore): void {
  try {
    window.localStorage.setItem(scoreKey(court), JSON.stringify(value));
  } catch {
    // Storage blocked: BroadcastChannel below may still reach open spectator tabs.
  }
  const ch = openChannel(court);
  if (ch) {
    try {
      ch.postMessage(value);
    } finally {
      ch.close();
    }
  }
}

/** Spectator side: call `onChange` whenever the referee saves a new score for this table. Returns an unsubscribe. */
export function subscribeShared(court: number, onChange: (value: SharedScore) => void): () => void {
  const key = scoreKey(court);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== key) return;
    if (e.key === null) {
      // Storage was cleared.
      const cur = readShared(court);
      if (cur) onChange(cur);
      return;
    }
    const v = parseShared(e.newValue);
    if (v) onChange(v);
  };
  window.addEventListener("storage", onStorage);
  const ch = openChannel(court);
  if (ch) {
    ch.onmessage = (e: MessageEvent) => {
      const v = parseShared(e.data);
      if (v) onChange(v);
    };
  }
  return () => {
    window.removeEventListener("storage", onStorage);
    ch?.close();
  };
}

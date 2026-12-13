/** Table-tennis game rules for the referee scoreboard. Pure functions: no storage, no network. */
import { setsWon } from "@/lib/courts";

export type Side = 0 | 1;
export type Score = [number, number];

/** One moment of a match: the finished games and the points of the game in progress. */
export type Snapshot = {
  done: Score[];
  points: Score;
};

/** What a "+" did: just a point, closed a game, or closed the match. */
export type Outcome = "point" | "game" | "match" | "none";

export const GAME_POINTS = 11;
export const GAME_LEAD = 2;

/** Games a side needs to win a best-of-N match. */
export function gamesToWin(bestOf: number): number {
  return Math.floor(bestOf / 2) + 1;
}

/** A game is won at 11 or more points with a lead of at least 2. */
export function isGameWon(a: number, b: number): boolean {
  return (a >= GAME_POINTS || b >= GAME_POINTS) && Math.abs(a - b) >= GAME_LEAD;
}

/** The side that has won the match, or null while it is still being played. */
export function matchWinner(snap: Snapshot, bestOf: number): Side | null {
  const [a, b] = setsWon(snap.done);
  const need = gamesToWin(bestOf);
  if (a >= need) return 0;
  if (b >= need) return 1;
  return null;
}

/** Who serves now. `opener` serves first in game 1, then the first server alternates every game; serves change every 2 points, or every point from 10–10. */
export function serverOf(snap: Snapshot, opener: Side): Side {
  const first = (opener + snap.done.length) % 2;
  const [a, b] = snap.points;
  const turn = a >= GAME_POINTS - 1 && b >= GAME_POINTS - 1 ? a + b : Math.floor((a + b) / 2);
  return ((first + turn) % 2) as Side;
}

/** Adds a point. A game closes only here, never on a minus. A finished match takes no more points. */
export function addPoint(snap: Snapshot, side: Side, bestOf: number): { next: Snapshot; outcome: Outcome } {
  if (matchWinner(snap, bestOf) !== null) return { next: snap, outcome: "none" };
  const points: Score = [snap.points[0], snap.points[1]];
  points[side] += 1;
  if (!isGameWon(points[0], points[1])) return { next: { done: snap.done, points }, outcome: "point" };
  const next: Snapshot = { done: [...snap.done, points], points: [0, 0] };
  return { next, outcome: matchWinner(next, bestOf) !== null ? "match" : "game" };
}

/** Takes one point back from the game in progress. Never below 0, and never reopens a finished game. */
export function removePoint(snap: Snapshot, side: Side): Snapshot | null {
  if (snap.points[side] <= 0) return null;
  const points: Score = [snap.points[0], snap.points[1]];
  points[side] -= 1;
  return { done: snap.done, points };
}

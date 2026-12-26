/**
 * Public feature flags. NEXT_PUBLIC_ values are inlined at build time, so each flag
 * must be read from a literal `process.env.NEXT_PUBLIC_…` property.
 *
 * Referee scoreboard (`NEXT_PUBLIC_ENABLE_REFEREE_SCOREBOARD`):
 * - unset, empty, `true`, `1`, or `on` → enabled (current demo default)
 * - `false`, `0`, or `off` → fallback: static sample scores, no referee UI, no live sync
 */
function parseFlag(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "") return fallback;
  if (v === "0" || v === "false" || v === "off" || v === "no") return false;
  if (v === "1" || v === "true" || v === "on" || v === "yes") return true;
  return fallback;
}

/** Whether the referee scoreboard, spectator view, and live score overlay are on. */
export function isRefereeScoreboardEnabled(): boolean {
  return parseFlag(process.env.NEXT_PUBLIC_ENABLE_REFEREE_SCOREBOARD, true);
}

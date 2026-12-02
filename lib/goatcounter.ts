/** GoatCounter site code. Change this if the dashboard subdomain changes. */
export const GOATCOUNTER_SITE = "pingpox";

export const GOATCOUNTER_SCRIPT_SRC = "https://gc.zgo.at/count.js";

export const GOATCOUNTER_ENDPOINT = `https://${GOATCOUNTER_SITE}.goatcounter.com/count`;

declare global {
  interface Window {
    /** Set by GoatCounter's count.js once it loads. Missing when the script is blocked. */
    goatcounter?: {
      count: (vars?: {
        path?: string;
        title?: string;
        referrer?: string;
        event?: boolean;
      }) => void;
    };
  }
}

const RETRY_MS = 100;
const GIVE_UP_MS = 8000;

const pending: string[] = [];
let lastTrackedPath: string | null = null;
let retryTimer: number | undefined;
let retryStarted = 0;
let gaveUp = false;

function canTrack(): boolean {
  if (typeof window === "undefined") return false;
  // next dev, and GoatCounter's own localhost filter. Production `next start`
  // on a loopback host is covered by the hostname check.
  if (process.env.NODE_ENV === "development") return false;
  const host = window.location.hostname;
  return !(
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]"
  );
}

function stopRetry(): void {
  if (retryTimer === undefined) return;
  window.clearInterval(retryTimer);
  retryTimer = undefined;
}

/** Send queued paths if count.js is ready. Never throws if it is missing or broken. */
function flushReady(): boolean {
  const count = window.goatcounter?.count;
  if (typeof count !== "function") return false;

  const batch = pending.splice(0, pending.length);
  stopRetry();
  for (const path of batch) {
    try {
      count({ path });
    } catch {
      gaveUp = true;
      pending.length = 0;
      return true;
    }
  }
  gaveUp = false;
  return true;
}

function onRetry(): void {
  if (flushReady()) return;
  if (performance.now() - retryStarted < GIVE_UP_MS) return;
  stopRetry();
  pending.length = 0;
  gaveUp = true;
}

function ensureRetry(): void {
  if (retryTimer !== undefined) return;
  retryStarted = performance.now();
  retryTimer = window.setInterval(onRetry, RETRY_MS);
}

/**
 * Record one pageview for a client-side route.
 * The script tag uses no_onload, so this is the only place a view is sent.
 * Repeated calls for the same path are ignored, which also collapses React
 * Strict Mode's double-invoked effect into a single count.
 */
export function trackPageview(path: string): void {
  if (!canTrack()) return;
  if (!path || path === lastTrackedPath) return;

  lastTrackedPath = path;
  pending.push(path);
  if (flushReady()) return;
  if (gaveUp) {
    pending.length = 0;
    return;
  }
  ensureRetry();
}

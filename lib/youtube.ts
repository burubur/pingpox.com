// YouTube id parsing and embed URLs. Pure helpers, no Node or browser APIs.
// Only ids that pass `parseYouTubeId` are ever put into an embed or thumbnail URL.

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"]);
/** 11 URL-safe characters but not a video: the path token of YouTube's channel-live embed (`/embed/live_stream?channel=…`). */
const NOT_A_VIDEO = "live_stream";
const PATH_KINDS = new Set(["embed", "live", "shorts", "v"]);

/** At most this many videos are read per field, so a bad data push cannot flood a page. */
export const MAX_VIDEOS_PER_FIELD = 6;

/**
 * Returns the 11-character video id for a bare id or a YouTube watch/live/embed/shorts/youtu.be URL.
 * Returns null for anything else: other hosts, playlists, channels (including `/embed/live_stream?channel=…`, which has no video id), malformed ids, non-strings.
 */
export function parseYouTubeId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (ID.test(s)) return s === NOT_A_VIDEO ? null : s;
  if (!/^https?:\/\//i.test(s)) return null;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;
  if (url.hostname.toLowerCase() === "youtu.be") candidate = segments[0] ?? null;
  else if (segments[0] === "watch") candidate = url.searchParams.get("v");
  else if (segments.length === 2 && PATH_KINDS.has(segments[0])) candidate = segments[1];
  return candidate && ID.test(candidate) && candidate !== NOT_A_VIDEO ? candidate : null;
}

/** Valid, de-duplicated ids from a string or an array of strings. Invalid entries are dropped. */
export function parseYouTubeIds(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [value];
  const ids: string[] = [];
  for (const item of items) {
    const id = parseYouTubeId(item);
    if (id && !ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_VIDEOS_PER_FIELD) break;
  }
  return ids;
}

/** Privacy-enhanced embed URL (no cookies until the visitor plays). `id` must come from `parseYouTubeId`. */
export function embedUrl(id: string, autoplay = false): string {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0${autoplay ? "&autoplay=1" : ""}`;
}

export function watchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function thumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

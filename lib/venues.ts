import venuesJson from "@/data/venues.json";
import { getSiteData } from "./data";
import { eventHref, safeUrl, type Tournament } from "./tournament";

/** Public venue directory. Bundled through a static JSON import, never read from disk at runtime. */
export const VENUES_FILE = "data/venues.json";

export type VenueKind = "training" | "tournament";

export type Venue = {
  id: string;
  name: string;
  kind: VenueKind;
  city: string | null;
  province: string | null;
  address: string | null;
  notes: string | null;
  /** Absolute http(s) source URLs only. */
  sources: string[];
  /** Non-web source notes, such as community text. Shown as plain text, never as a link. */
  sourceNotes: string[];
  sample: boolean;
  tournamentName: string | null;
  tournamentHref: string | null;
};

export type VenueDirectory = {
  updatedAt: string | null;
  venues: Venue[];
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(?:\+?\d[\d\s().-]{6,}\d)/;

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Drop text that looks like a personal email or phone number. */
function publicText(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  if (EMAIL.test(text) || PHONE.test(text)) return null;
  return text;
}

function splitSources(value: unknown): { sources: string[]; sourceNotes: string[] } {
  const items = Array.isArray(value) ? value : [value];
  const sources: string[] = [];
  const sourceNotes: string[] = [];
  for (const item of items) {
    const raw = str(item);
    if (!raw) continue;
    const href = safeUrl(raw);
    if (href) {
      if (!sources.includes(href)) sources.push(href);
      continue;
    }
    const note = publicText(raw);
    if (note && !sourceNotes.includes(note)) sourceNotes.push(note);
  }
  return { sources, sourceNotes };
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function dedupeKey(name: string, city: string | null): string {
  return `${name.trim().toLowerCase()}|${(city ?? "").trim().toLowerCase()}`;
}

function kindOf(value: unknown): VenueKind {
  return value === "tournament" ? "tournament" : "training";
}

function fromFile(raw: unknown): Venue[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`${VENUES_FILE}: harus berupa objek.`);
  }
  const doc = raw as { venues?: unknown };
  if (!Array.isArray(doc.venues)) {
    throw new Error(`${VENUES_FILE}: "venues" harus berupa array.`);
  }
  const seen = new Set<string>();
  const venues: Venue[] = [];
  for (const item of doc.venues) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const name = publicText(row.name);
    if (!name) continue;
    const id = str(row.id) ?? slug(name);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    venues.push({
      id,
      name,
      kind: kindOf(row.kind),
      city: publicText(row.city),
      province: publicText(row.province),
      address: publicText(row.address),
      notes: publicText(row.notes),
      ...splitSources(row.source_urls),
      sample: row.sample === true,
      tournamentName: null,
      tournamentHref: null,
    });
  }
  return venues;
}

function fromTournament(t: Tournament): Venue | null {
  if (t.sample) return null;
  const name = publicText(t.venue);
  if (!name) return null;
  const city = publicText(t.city);
  return {
    id: `turnamen-${t.id}`,
    name,
    kind: "tournament",
    city,
    province: publicText(t.province),
    address: null,
    notes: null,
    ...splitSources(t.sources),
    sample: false,
    tournamentName: publicText(t.name),
    tournamentHref: eventHref(t),
  };
}

let cache: VenueDirectory | null = null;

/**
 * Training venues from data/venues.json, plus unique public tournament venues
 * from the schedule. Contact fields are never read.
 */
export function getVenueDirectory(): VenueDirectory {
  if (cache) return cache;
  const raw: unknown = venuesJson;
  const listed = fromFile(raw);
  const keys = new Set(listed.map((venue) => dedupeKey(venue.name, venue.city)));
  const extras: Venue[] = [];
  for (const tournament of getSiteData().tournaments) {
    const venue = fromTournament(tournament);
    if (!venue) continue;
    const key = dedupeKey(venue.name, venue.city);
    if (keys.has(key)) continue;
    keys.add(key);
    extras.push(venue);
  }
  const updatedAt =
    raw && typeof raw === "object" && !Array.isArray(raw) && typeof (raw as { updated_at?: unknown }).updated_at === "string"
      ? (raw as { updated_at: string }).updated_at
      : null;
  cache = {
    updatedAt,
    venues: [...listed, ...extras].sort((a, b) => {
      if (a.sample !== b.sample) return a.sample ? 1 : -1;
      const city = (a.city ?? "").localeCompare(b.city ?? "", "id");
      if (city) return city;
      return a.name.localeCompare(b.name, "id");
    }),
  };
  return cache;
}

export function getVenues(): Venue[] {
  return getVenueDirectory().venues;
}

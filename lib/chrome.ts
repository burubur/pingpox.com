import {
  compareByStart,
  eventHref,
  placeLine,
  type DayKey,
  type Tournament,
} from "./tournament";

/** A public-schedule row the shell can link to. Built only from tournaments.json. */
export type ChromeEvent = {
  href: string;
  name: string;
  /** Raw dates; the shell formats them in the visitor's language. */
  end: DayKey | null;
  /** "City, Province", or "" when the location is not announced. */
  place: string;
  start: DayKey;
  last: DayKey;
  unconfirmed: boolean;
  tone: number;
};

export const LIST_HREF = "/#jadwal";
export const CALENDAR_HREF = "/?tampilan=kalender#jadwal";

/** Dated public events, including ones that are already over. Sample rows are omitted. */
export function chromeCandidates(tournaments: Tournament[]): ChromeEvent[] {
  return tournaments
    .filter((t) => !t.sample && t.start && t.last)
    .sort(compareByStart)
    .map((t) => ({
      href: eventHref(t),
      name: t.name,
      end: t.end,
      place: placeLine(t),
      start: t.start as DayKey,
      last: t.last as DayKey,
      unconfirmed: t.unconfirmed,
      tone: t.tone,
    }));
}

export function isChromeLive(event: ChromeEvent, today: DayKey): boolean {
  return event.start <= today && event.last >= today;
}

/** In progress or still ahead of today. */
export function upcomingChrome(events: ChromeEvent[], today: DayKey): ChromeEvent[] {
  return events.filter((event) => event.last >= today);
}

/**
 * The next event that has not started. When every remaining row is already
 * underway, the earliest of those is returned as live instead.
 */
export function featuredEvent(
  events: ChromeEvent[],
  today: DayKey,
): { event: ChromeEvent; kind: "next" | "live" } | null {
  const upcoming = upcomingChrome(events, today);
  const next = upcoming.find((event) => event.start > today);
  if (next) return { event: next, kind: "next" };
  const live = upcoming.find((event) => isChromeLive(event, today));
  return live ? { event: live, kind: "live" } : null;
}

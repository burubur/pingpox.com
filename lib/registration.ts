// Registration state of a tournament, derived only from fields already in data/tournaments.json.
// Pure helpers shared by server and client components. No Node or browser APIs here.
import { daysBetween, isPast, safeUrl, type DayKey, type Tournament } from "./tournament";

/**
 * - `open`: a registration deadline is announced, it has not passed, and the event is not over.
 * - `closed`: the deadline has passed or the event is over.
 * - `tba`: no deadline date is announced, so the site cannot say either way.
 *
 * The data has no "registration opens on" date, so `open` means "the announced deadline is still ahead".
 */
export type RegistrationState = "open" | "closed" | "tba";

export function registrationState(t: Tournament, today: DayKey): RegistrationState {
  if (t.deadline) return t.deadline >= today && !isPast(t, today) ? "open" : "closed";
  return isPast(t, today) ? "closed" : "tba";
}

/** Open and a real entry. Demo (`sample`) rows keep their own deadline state on their page but are never listed as open. */
export function isRegistrationOpen(t: Tournament, today: DayKey): boolean {
  return !t.sample && registrationState(t, today) === "open";
}

/** Whole days until the deadline (0 = today), or null when there is no parseable deadline. */
export function daysToDeadline(t: Tournament, today: DayKey): number | null {
  return t.deadline ? daysBetween(today, t.deadline) : null;
}

const MESSENGER_HOSTS = /(^|\.)(wa\.me|whatsapp\.com|whatsapp\.net|t\.me|telegram\.me|line\.me)$/i;

/** True for text that contains something shaped like a phone number (7+ digits, spaces/dashes allowed). */
export function looksLikePhone(s: string): boolean {
  return /\+?\d[\d\s().-]{5,}\d/.test(s) && s.replace(/\D/g, "").length >= 7;
}

function publicWebUrl(u: string | null): string | null {
  if (!u) return null;
  const href = safeUrl(u);
  if (!href) return null;
  return MESSENGER_HOSTS.test(new URL(href).hostname) ? null : href;
}

/**
 * The organizer's public registration channel, in order of preference:
 * `registration_url`, then a `contact` that is itself a web URL. Chat-app links (WhatsApp, Telegram, LINE)
 * are never used, because they point at private chats or phone numbers.
 */
export function registrationLink(t: Tournament): string | null {
  return publicWebUrl(t.registrationUrl) ?? publicWebUrl(t.contact);
}

/** A non-URL public contact (for example an organizer's account name), or null. Phone numbers are never shown. */
export function registrationContactText(t: Tournament): string | null {
  if (!t.contact || /^https?:\/\//i.test(t.contact) || looksLikePhone(t.contact)) return null;
  return t.contact;
}

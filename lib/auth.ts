import type { User } from "@supabase/supabase-js";

export const PROFILE_ROLES = ["superuser", "event_organizer", "trainer", "trainee"] as const;
export type ProfileRole = (typeof PROFILE_ROLES)[number];

export function isProfileRole(value: unknown): value is ProfileRole {
  return typeof value === "string" && (PROFILE_ROLES as readonly string[]).includes(value);
}

export function roleLabel(role: ProfileRole): string {
  switch (role) {
    case "superuser":
      return "Superuser";
    case "event_organizer":
      return "Event Organizer";
    case "trainer":
      return "Trainer";
    case "trainee":
      return "Trainee";
  }
}

export function displayNameFromUser(user: User): string {
  const meta = user.user_metadata ?? {};
  const candidates = [meta.full_name, meta.name, meta.user_name, user.email];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function avatarUrlFromUser(user: User): string | null {
  const meta = user.user_metadata ?? {};
  const candidates = [meta.avatar_url, meta.picture];
  for (const value of candidates) {
    if (typeof value === "string" && /^https:\/\//.test(value)) return value;
  }
  return null;
}

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

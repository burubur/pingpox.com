import type { User } from "@supabase/supabase-js";
import { APP_ROLES, isAppRole, roleLabel as appRoleLabel, type AppRole } from "./roles";

export const PROFILE_ROLES = APP_ROLES;
export type ProfileRole = AppRole;

export function isProfileRole(value: unknown): value is ProfileRole {
  return isAppRole(value);
}

export function roleLabel(role: ProfileRole): string {
  return appRoleLabel(role);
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

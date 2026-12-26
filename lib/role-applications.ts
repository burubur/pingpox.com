import { isAppRole, type AppRole } from "./roles";

export const APPLYABLE_ROLES = ["trainee", "trainer", "event_organizer"] as const;
export type ApplyableRole = (typeof APPLYABLE_ROLES)[number];

export const APPLICATION_STATUSES = ["pending", "approved", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface RoleApplication {
  id: string;
  user_id: string;
  requested_role: ApplyableRole;
  club_name: string;
  note: string;
  public_contact: string | null;
  status: ApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationDraft {
  requestedRole: ApplyableRole;
  clubName: string;
  note: string;
  publicContact: string;
}

export interface ApplicationFieldErrors {
  clubName?: string;
  note?: string;
  publicContact?: string;
}

const PHONE_LIKE = /(?:\+?\d[\d\s().-]{7,}\d)/;

export function isApplyableRole(value: unknown): value is ApplyableRole {
  return typeof value === "string" && (APPLYABLE_ROLES as readonly string[]).includes(value);
}

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return typeof value === "string" && (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export function parseRoleApplication(row: unknown): RoleApplication | null {
  if (!row || typeof row !== "object") return null;
  const data = row as Record<string, unknown>;
  if (typeof data.id !== "string" || typeof data.user_id !== "string") return null;
  if (!isApplyableRole(data.requested_role) || !isApplicationStatus(data.status)) return null;
  if (typeof data.club_name !== "string" || typeof data.note !== "string") return null;
  if (typeof data.created_at !== "string" || typeof data.updated_at !== "string") return null;
  return {
    id: data.id,
    user_id: data.user_id,
    requested_role: data.requested_role,
    club_name: data.club_name,
    note: data.note,
    public_contact: typeof data.public_contact === "string" ? data.public_contact : null,
    status: data.status,
    reviewed_by: typeof data.reviewed_by === "string" ? data.reviewed_by : null,
    reviewed_at: typeof data.reviewed_at === "string" ? data.reviewed_at : null,
    review_note: typeof data.review_note === "string" ? data.review_note : null,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export function latestApplicationForRole(
  applications: readonly RoleApplication[],
  role: ApplyableRole,
): RoleApplication | null {
  const matches = applications
    .filter((item) => item.requested_role === role)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return matches[0] ?? null;
}

export function validateApplicationDraft(
  draft: ApplicationDraft,
  messages: {
    clubRequired: string;
    clubLength: string;
    noteRequired: string;
    noteLength: string;
    contactLength: string;
    contactPhone: string;
  },
): ApplicationFieldErrors {
  const errors: ApplicationFieldErrors = {};
  const club = draft.clubName.trim();
  const note = draft.note.trim();
  const contact = draft.publicContact.trim();

  if (!club) errors.clubName = messages.clubRequired;
  else if (club.length < 2 || club.length > 80) errors.clubName = messages.clubLength;

  if (!note) errors.note = messages.noteRequired;
  else if (note.length < 8 || note.length > 800) errors.note = messages.noteLength;

  if (draft.requestedRole === "event_organizer" && contact) {
    if (contact.length > 120) errors.publicContact = messages.contactLength;
    else if (PHONE_LIKE.test(contact)) errors.publicContact = messages.contactPhone;
  }

  return errors;
}

export function heldAccountRoles(heldRoles: readonly AppRole[], isSuperuser: boolean): AppRole[] {
  const order: AppRole[] = ["normal_user", "trainee", "trainer", "event_organizer", "superuser"];
  const set = new Set<AppRole>(heldRoles.filter((role) => role !== "guest"));
  if (!set.has("normal_user")) set.add("normal_user");
  if (isSuperuser) set.add("superuser");
  return order.filter((role) => set.has(role));
}

export function extraHeldTabs(heldRoles: readonly AppRole[], isSuperuser: boolean): AppRole[] {
  return heldAccountRoles(heldRoles, isSuperuser).filter((role) => role !== "normal_user");
}

export function canAccessManage(heldRoles: readonly AppRole[], isSuperuser: boolean): boolean {
  return isSuperuser || heldRoles.includes("event_organizer");
}

export function isHeldRole(role: AppRole, heldRoles: readonly AppRole[], isSuperuser: boolean): boolean {
  if (isSuperuser) return true;
  return heldRoles.includes(role);
}

export function asAppRoleList(values: unknown): AppRole[] {
  if (!Array.isArray(values)) return [];
  return values.filter(isAppRole);
}

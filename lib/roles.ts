export const APP_ROLES = [
  "superuser",
  "event_organizer",
  "trainer",
  "trainee",
  "normal_user",
  "guest",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export interface RoleMeta {
  id: AppRole;
  label: string;
  shortLabel: string;
  color: string;
  tintBg: string;
  tintBorder: string;
  elevated: boolean;
  summary: string;
  lockedCta: string;
  canApply: boolean;
  quickLink?: { href: string; label: string };
}

export const ROLES: readonly RoleMeta[] = [
  {
    id: "superuser",
    label: "Superuser",
    shortLabel: "SU",
    color: "#F97316",
    tintBg: "rgba(249, 115, 22, 0.14)",
    tintBorder: "rgba(249, 115, 22, 0.45)",
    elevated: true,
    summary: "Full platform access. Can switch into and preview any role.",
    lockedCta: "Restricted role",
    canApply: false,
    quickLink: { href: "/kelola", label: "Manage" },
  },
  {
    id: "event_organizer",
    label: "Event Organizer",
    shortLabel: "EO",
    color: "#F59E0B",
    tintBg: "rgba(245, 158, 11, 0.14)",
    tintBorder: "rgba(245, 158, 11, 0.45)",
    elevated: true,
    summary: "Manage tournaments, schedules & brackets.",
    lockedCta: "Apply (coming soon · #97)",
    canApply: true,
    quickLink: { href: "/kelola", label: "Event Ops" },
  },
  {
    id: "trainer",
    label: "Trainer / Coach",
    shortLabel: "Coach",
    color: "#10B981",
    tintBg: "rgba(16, 185, 129, 0.14)",
    tintBorder: "rgba(16, 185, 129, 0.45)",
    elevated: true,
    summary: "Manage training schedules, sessions & curriculum.",
    lockedCta: "Apply (coming soon · #97)",
    canApply: true,
    quickLink: { href: "/kursus", label: "Training" },
  },
  {
    id: "trainee",
    label: "Trainee",
    shortLabel: "Trainee",
    color: "#38BDF8",
    tintBg: "rgba(56, 189, 248, 0.14)",
    tintBorder: "rgba(56, 189, 248, 0.45)",
    elevated: false,
    summary: "View training schedule & past training videos.",
    lockedCta: "Membership required · Apply (#97)",
    canApply: true,
    quickLink: { href: "/kursus", label: "My Courses" },
  },
  {
    id: "normal_user",
    label: "Normal User",
    shortLabel: "User",
    color: "#94A3B8",
    tintBg: "rgba(148, 163, 184, 0.14)",
    tintBorder: "rgba(148, 163, 184, 0.4)",
    elevated: false,
    summary: "Standard signed-in account.",
    lockedCta: "Included with account",
    canApply: false,
  },
  {
    id: "guest",
    label: "Guest",
    shortLabel: "Guest",
    color: "#64748B",
    tintBg: "rgba(100, 116, 139, 0.14)",
    tintBorder: "rgba(100, 116, 139, 0.4)",
    elevated: false,
    summary: "Public read-only view.",
    lockedCta: "Public view",
    canApply: false,
  },
];

const ROLE_MAP: Record<AppRole, RoleMeta> = ROLES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AppRole, RoleMeta>,
);

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

export function getRoleMeta(role: AppRole): RoleMeta {
  return ROLE_MAP[role];
}

export function roleLabel(role: AppRole): string {
  return ROLE_MAP[role].label;
}

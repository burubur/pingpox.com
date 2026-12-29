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
  applyHint: string;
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
    summary: "Akses penuh platform dan tinjauan pengajuan peran.",
    applyHint: "Peran terbatas.",
    canApply: false,
    quickLink: { href: "/kelola", label: "Kelola" },
  },
  {
    id: "event_organizer",
    label: "Event Organizer",
    shortLabel: "EO",
    color: "#F59E0B",
    tintBg: "rgba(245, 158, 11, 0.14)",
    tintBorder: "rgba(245, 158, 11, 0.45)",
    elevated: true,
    summary: "Kelola turnamen, jadwal, dan bagan.",
    applyHint: "Untuk panitia yang menyelenggarakan turnamen.",
    canApply: true,
    quickLink: { href: "/kelola", label: "Kelola event" },
  },
  {
    id: "trainer",
    label: "Trainer / Coach",
    shortLabel: "Coach",
    color: "#10B981",
    tintBg: "rgba(16, 185, 129, 0.14)",
    tintBorder: "rgba(16, 185, 129, 0.45)",
    elevated: true,
    summary: "Kelola jadwal latihan, sesi, dan kurikulum.",
    applyHint: "Untuk pelatih yang mengelola sesi latihan.",
    canApply: true,
    quickLink: { href: "/kursus", label: "Latihan" },
  },
  {
    id: "trainee",
    label: "Trainee",
    shortLabel: "Trainee",
    color: "#38BDF8",
    tintBg: "rgba(56, 189, 248, 0.14)",
    tintBorder: "rgba(56, 189, 248, 0.45)",
    elevated: false,
    summary: "Lihat jadwal latihan dan video latihan sebelumnya.",
    applyHint: "Trainee membutuhkan membership yang disetujui.",
    canApply: true,
    quickLink: { href: "/kursus", label: "Kursus saya" },
  },
  {
    id: "normal_user",
    label: "Normal User",
    shortLabel: "User",
    color: "#94A3B8",
    tintBg: "rgba(148, 163, 184, 0.14)",
    tintBorder: "rgba(148, 163, 184, 0.4)",
    elevated: false,
    summary: "Akun standar yang sudah masuk.",
    applyHint: "Termasuk bersama akun.",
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
    summary: "Tampilan publik hanya-baca.",
    applyHint: "Tampilan publik.",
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

export function roleSummaryKey(role: AppRole): `role.${AppRole}.summary` {
  return `role.${role}.summary`;
}

export function roleApplyHintKey(role: AppRole): `role.${AppRole}.applyHint` {
  return `role.${role}.applyHint`;
}

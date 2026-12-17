"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LIST_HREF } from "@/lib/chrome";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

type Tab = { label: MessageKey; href: string; icon: "home" | "event" | "bell" | "profile"; match: (p: string) => boolean };

const TABS: readonly Tab[] = [
  { label: "tab.home", href: "/", icon: "home", match: (p) => p === "/" },
  {
    label: "tab.event",
    href: LIST_HREF,
    icon: "event",
    match: (p) => p === "/jadwal" || p.startsWith("/turnamen/"),
  },
  { label: "tab.notifications", href: "/notifikasi", icon: "bell", match: (p) => p === "/notifikasi" },
  { label: "tab.profile", href: "/profil", icon: "profile", match: (p) => p === "/profil" },
];

function Icon({ icon }: { icon: Tab["icon"] }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };
  if (icon === "home")
    return (
      <svg {...common}>
        <path d="M3 11 12 3l9 8" />
        <path d="M5 10v10h5v-6h4v6h5V10" />
      </svg>
    );
  if (icon === "event")
    return (
      <svg {...common}>
        <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
        <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8M9 17h6v3H9z" />
      </svg>
    );
  if (icon === "bell")
    return (
      <svg {...common}>
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
    </svg>
  );
}

/** Mobile bottom tab bar: Home, Event, Notifikasi, Profil. Hidden on wide screens, where the top nav is shown. */
export default function BottomTabs() {
  const path = usePathname() ?? "/";
  const { t } = useI18n();
  return (
    <nav className="btabs" aria-label={t("tab.aria")}>
      {TABS.map((tab) => {
        const on = tab.match(path);
        return (
          <Link key={tab.href} href={tab.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            <Icon icon={tab.icon} />
            <span>{t(tab.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

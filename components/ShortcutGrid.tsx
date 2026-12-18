"use client";

import Link from "next/link";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

export type ShortcutIcon = "calendar" | "month" | "people" | "draw" | "whistle" | "chart" | "match" | "info";

export type Shortcut = {
  label: MessageKey;
  href: string;
  icon: ShortcutIcon;
  tone: "blue" | "green" | "orange" | "purple" | "teal" | "red";
  /** Shows a small "Segera hadir" tag: the target is a placeholder page or an empty section. */
  soon?: boolean;
};

const PATHS: Record<ShortcutIcon, JSX.Element> = {
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2" />
    </>
  ),
  month: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <rect x="7" y="13" width="4" height="4" rx="1" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16 14.2c2.8.3 5 2.7 5 5.8" />
    </>
  ),
  draw: (
    <>
      <path d="M3 5h5v6h5M3 19h5v-6" />
      <path d="M13 11h4" />
      <rect x="17" y="8.5" width="4" height="5" rx="1" />
      <path d="M13 11v7h4" />
      <rect x="17" y="15.5" width="4" height="5" rx="1" />
    </>
  ),
  whistle: (
    <>
      <circle cx="9" cy="14" r="6" />
      <path d="M13.5 10.5 21 8v5h-6.2" />
      <circle cx="9" cy="14" r="1.6" />
      <path d="M9 3v3" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
    </>
  ),
  match: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16M3 12h18" />
      <circle cx="7.5" cy="8" r="1.3" />
      <circle cx="16.5" cy="16" r="1.3" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
};

export function ShortcutGlyph({ icon }: { icon: ShortcutIcon }) {
  return (
    <svg
      className="sc-ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[icon]}
    </svg>
  );
}

function Item({ item, label, soon }: { item: Shortcut; label: string; soon: string }) {
  const body = (
    <>
      <ShortcutGlyph icon={item.icon} />
      <span className="sc-label">{label}</span>
      {item.soon ? <span className="sc-soon">{soon}</span> : null}
    </>
  );
  const className = `sc-btn sc-${item.tone}`;
  // Hash links on the same page use a plain anchor so the browser fires hashchange,
  // which the event page's tabs listen to.
  if (item.href.startsWith("#")) {
    return (
      <a
        href={item.href}
        className={className}
        onClick={() => {
          // Same hash again: the browser fires no hashchange, so send one for the tab listener.
          if (window.location.hash === item.href) window.dispatchEvent(new HashChangeEvent("hashchange"));
        }}
      >
        {body}
      </a>
    );
  }
  return (
    <Link href={item.href} className={className}>
      {body}
    </Link>
  );
}

/** 3x2 grid (2x3 on very narrow screens) of colorful shortcut buttons. */
export default function ShortcutGrid({ items, label }: { items: readonly Shortcut[]; label: string }) {
  const { t } = useI18n();
  return (
    <nav className="sc-grid" aria-label={label}>
      {items.map((item) => (
        <Item key={item.label} item={item} label={t(item.label)} soon={t("soon.badge")} />
      ))}
    </nav>
  );
}

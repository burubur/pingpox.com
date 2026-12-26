"use client";

import Link from "next/link";
import { CALENDAR_HREF, featuredEvent, LIST_HREF, type ChromeEvent } from "@/lib/chrome";
import { fmtRange, type DayKey } from "@/lib/tournament";
import { useToday } from "@/lib/use-today";
import { canAccessManage } from "@/lib/role-applications";
import { useActiveRole } from "./ActiveRoleProvider";
import HowItWorks from "./HowItWorks";
import ShortcutGrid, { type Shortcut } from "./ShortcutGrid";
import { useI18n } from "./I18nProvider";

const SHORTCUTS: readonly Shortcut[] = [
  { label: "sc.schedule", href: LIST_HREF, icon: "calendar", tone: "blue" },
  { label: "sc.calendar", href: CALENDAR_HREF, icon: "month", tone: "green" },
  { label: "sc.players", href: "/pemain", icon: "people", tone: "orange" },
  { label: "sc.draw", href: "/undian", icon: "draw", tone: "purple", soon: true },
  { label: "sc.referee", href: "/meja#meja", icon: "whistle", tone: "teal" },
  { label: "sc.resultsRanking", href: "/hasil", icon: "chart", tone: "red" },
  { label: "sc.liveTable", href: "/meja#live-meja", icon: "match", tone: "orange" },
  { label: "sc.manage", href: "/kelola", icon: "draw", tone: "orange" },
];

/** Shortcut-menu home: compact hero, 3x2 shortcuts, and the next tournament from tournaments.json. */
export default function ShortcutHome({
  events,
  buildDay,
  total,
}: {
  events: ChromeEvent[];
  buildDay: DayKey;
  total: number;
}) {
  const today = useToday(buildDay);
  const feature = featuredEvent(events, today);
  const { t, lang } = useI18n();
  const { user, roleReady, heldRoles, isSuperuser } = useActiveRole();
  const shortcuts = SHORTCUTS.filter(
    (item) => item.href !== "/kelola" || (Boolean(user && roleReady) && canAccessManage(heldRoles, isSuperuser)),
  );
  return (
    <main className="sh">
      <section className="home-hero sh-hero" aria-label={t("hero.aria")}>
        <div className="home-hero-bg">
          <div className="home-hero-glow" aria-hidden="true" />
          <div className="wrap sh-hero-in">
            <h1>{t("hero.title")}</h1>
            <p className="lead">{t("hero.lead")}</p>
            <div className="sh-count-row">
              <span className="sh-count">
                <ShortcutCalendar />
                {total === 0 ? t("hero.countNone") : t("hero.count", { n: total })}
              </span>
              <Link className="sh-all" href={LIST_HREF}>
                {t("sh.seeAll")} <span aria-hidden="true">›</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap sh-body">
        <ShortcutGrid items={shortcuts} label={t("sh.menu")} />

        <section className="sh-next" aria-labelledby="sh-next-title">
          <h2 id="sh-next-title" className="sh-next-h">
            <span aria-hidden="true">🔥</span> {t("common.next")}
          </h2>
          {feature ? (
            <NextCard event={feature.event} live={feature.kind === "live"} lang={lang} />
          ) : (
            <p className="sh-next-empty">{t("sh.noNext")}</p>
          )}
        </section>

        <HowItWorks />
      </div>
    </main>
  );
}

function NextCard({ event, live, lang }: { event: ChromeEvent; live: boolean; lang: "id" | "en" }) {
  const { t } = useI18n();
  return (
    <Link className={`sh-card g${event.tone}`} href={event.href}>
      <span className="sh-card-top">
        {live ? <span className="sh-chip">{t("common.live")}</span> : null}
        <span className="sh-date">
          <span aria-hidden="true">◷</span> {fmtRange(event.start, event.end, lang)}
        </span>
      </span>
      <strong className="sh-card-name">{event.name}</strong>
      <span className="sh-place">
        <span aria-hidden="true">⌖</span> {event.place || t("na.location")}
      </span>
      {event.unconfirmed ? <span className="badge b-unconf sh-badge">{t("common.unconfirmed")}</span> : null}
    </Link>
  );
}

function ShortcutCalendar() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

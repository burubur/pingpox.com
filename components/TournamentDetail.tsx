"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { drawHref } from "@/lib/draws";
import { fmtDay, fmtRange, safeUrl, type DayKey, type Tournament } from "@/lib/tournament";
import type { MessageKey } from "@/lib/i18n";
import { isRefereeScoreboardEnabled } from "@/lib/flags";
import { registrationState } from "@/lib/registration";
import { useToday } from "@/lib/use-today";
import { Badges, Deadline, EventDate, Place, RegistrationAction, RegistrationStatus, Side, Val } from "./EventParts";
import ShortcutGrid, { type Shortcut } from "./ShortcutGrid";
import { useI18n } from "./I18nProvider";
import YouTubeEmbed from "./YouTubeEmbed";

// Tab ids double as URL hashes (#ikhtisar, #bagan, ...), so they stay Indonesian in both languages.
const TABS = [
  { id: "ikhtisar", label: "detail.overview" },
  { id: "live", label: "detail.live" },
  { id: "bagan", label: "detail.bracket" },
  { id: "hasil", label: "detail.results" },
  { id: "info", label: "detail.info" },
] as const satisfies readonly { id: string; label: MessageKey }[];

type TabId = (typeof TABS)[number]["id"];

/**
 * Shortcut grid on the event page. Peserta has no page yet, so it opens a "segera hadir" placeholder.
 * Draw & Undian opens the public /undian page for this tournament. Hasil and Info Event open the
 * matching tab on this page; Jadwal opens the overview. Pertandingan opens the referee scoreboard of table 1.
 */
function eventShortcuts(tournamentId: string): readonly Shortcut[] {
  return [
    { label: "ev.players", href: "/peserta", icon: "people", tone: "blue", soon: true },
    { label: "ev.draw", href: drawHref(tournamentId), icon: "draw", tone: "purple" },
    { label: "ev.schedule", href: "#ikhtisar", icon: "calendar", tone: "green" },
    { label: "ev.matches", href: isRefereeScoreboardEnabled() ? "/meja/1/skor" : "/meja", icon: "match", tone: "orange" },
    { label: "ev.results", href: "#hasil", icon: "chart", tone: "red" },
    { label: "ev.info", href: "#info", icon: "info", tone: "teal" },
  ];
}

function scrollPanelIntoView(id: string) {
  const panel = document.getElementById(id);
  if (!panel) return;
  const top = panel.getBoundingClientRect().top;
  const barBottom = document.querySelector(".tabs")?.getBoundingClientRect().bottom ?? 108;
  if (top < barBottom || top > window.innerHeight - 48) {
    panel.scrollIntoView({ block: "start", behavior: "smooth" });
  }
}

/** Known tab hash, the default for an empty hash, or null when the hash is something else. */
function tabFromHash(tabs: readonly { id: TabId }[]): TabId | null {
  const id = window.location.hash.slice(1);
  if (!id) return "ikhtisar";
  return tabs.some((tab) => tab.id === id) ? (id as TabId) : null;
}

export default function TournamentDetail({ t, buildDay }: { t: Tournament; buildDay: DayKey }) {
  const today = useToday(buildDay);
  const { t: tr, lang } = useI18n();
  const [active, setActive] = useState<TabId>("ikhtisar");
  const [ready, setReady] = useState(false);
  const skipPanelScroll = useRef(true);
  const hasVideo = t.liveIds.length + t.videoIds.length > 0;
  // The Live / Video tab exists only when the tournament has at least one valid YouTube id.
  const tabs = hasVideo ? TABS : TABS.filter((tab) => tab.id !== "live");
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  useLayoutEffect(() => {
    const sync = () => {
      const tab = tabFromHash(tabsRef.current);
      if (tab) setActive(tab);
    };
    sync();
    setReady(true);
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    if (skipPanelScroll.current) {
      skipPanelScroll.current = false;
      return;
    }
    scrollPanelIntoView(active);
  }, [active, ready]);

  const selectTab = (id: TabId, push: boolean) => {
    const next = `#${id}`;
    // Hash can be something else (#tentang) while this tab stays active, so
    // scrolling cannot wait for `active` to change.
    if (window.location.hash === next || id === active) scrollPanelIntoView(id);
    if (window.location.hash === next) return;
    const url = `${window.location.pathname}${window.location.search}${next}`;
    if (push) window.history.pushState(window.history.state, "", url);
    else window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };

  const onTabKey = (e: ReactKeyboardEvent<HTMLAnchorElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    const id = tabs[next].id;
    const el = document.getElementById(`tab-${id}`);
    if (el instanceof HTMLAnchorElement) el.focus();
    selectTab(id, false);
  };

  return (
    <main>
      <section className="hero">
        <div className={`band g${t.tone}`}>
          <div>
            <EventDate t={t} />
            <h1>{t.name}</h1>
            <Place t={t} />
            <Badges t={t} today={today} />
          </div>
          <Side t={t} today={today} />
        </div>
      </section>
      <div className="wrap ev-shortcuts">
        <ShortcutGrid items={eventShortcuts(t.id)} label={tr("ev.menu")} />
      </div>
      <div className={`event-shell${ready ? " tabs-ready" : ""}`}>
        <nav className="tabs" role="tablist" aria-label={tr("detail.sections")}>
          <div className="wrap">
            {tabs.map((tab, index) => (
              <a
                key={tab.id}
                id={`tab-${tab.id}`}
                href={`#${tab.id}`}
                role="tab"
                className={ready && active === tab.id ? "on" : undefined}
                aria-selected={active === tab.id}
                aria-controls={tab.id}
                tabIndex={active === tab.id ? 0 : -1}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  selectTab(tab.id, true);
                }}
                onKeyDown={(e) => onTabKey(e, index)}
              >
                {tr(tab.label)}
              </a>
            ))}
          </div>
        </nav>
        <div className="event-panels wrap detail-end">
          <section className={`event-panel sec${ready && active === "ikhtisar" ? " is-on" : ""}`} id="ikhtisar" role="tabpanel" aria-labelledby="tab-ikhtisar">
            <h2>{tr("detail.overview")}</h2>
            <dl className="kv">
              <div>
                <dt>{tr("detail.date")}</dt>
                <dd>{t.start ? fmtRange(t.start, t.end, lang) : <span className="na">{tr("na")}</span>}</dd>
              </div>
              <div>
                <dt>{tr("detail.status")}</dt>
                <dd>{t.unconfirmed ? `⚠ ${tr("common.unconfirmed")}` : `✓ ${tr("common.confirmed")}`}</dd>
              </div>
              <div>
                <dt>{tr("detail.venue")}</dt>
                <dd><Val v={t.venue} /></dd>
              </div>
              <div>
                <dt>{tr("detail.city")}</dt>
                <dd><Val v={t.city || null} /></dd>
              </div>
              <div>
                <dt>{tr("detail.province")}</dt>
                <dd><Val v={t.province || null} /></dd>
              </div>
              <div>
                <dt>{tr("detail.organizer")}</dt>
                <dd><Val v={t.organizer} /></dd>
              </div>
            </dl>
            {t.notes && <p className="notes">{t.notes}</p>}
            <h2 className="sec-sub">{tr("detail.categories")}</h2>
            {t.categories.length ? (
              <div className="dgrid">
                {t.categories.map((c, i) => (
                  <div className="dtile" key={i}>
                    <i aria-hidden="true">{i + 1}</i>
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="na">{tr("na.category")}</p>
            )}
          </section>

          {hasVideo && (
            <section className={`event-panel sec${ready && active === "live" ? " is-on" : ""}`} id="live" role="tabpanel" aria-labelledby="tab-live">
              <h2>{tr("detail.live")}</h2>
              {t.liveIds.length > 0 && (
                <>
                  <h3 className="sec-sub">{tr("video.live")}</h3>
                  <div className="yt-grid">
                    {t.liveIds.map((id) => <YouTubeEmbed key={id} id={id} name={t.name} />)}
                  </div>
                </>
              )}
              {t.videoIds.length > 0 && (
                <>
                  <h3 className="sec-sub">{tr("video.videos")}</h3>
                  <div className="yt-grid">
                    {t.videoIds.map((id) => <YouTubeEmbed key={id} id={id} name={t.name} />)}
                  </div>
                </>
              )}
            </section>
          )}

          <section className={`event-panel sec${ready && active === "bagan" ? " is-on" : ""}`} id="bagan" role="tabpanel" aria-labelledby="tab-bagan">
            <h2>{tr("detail.bracket")}</h2>
            <EmptyTab>{tr("detail.bracketEmpty")}</EmptyTab>
            <p className="dr-detail-link">
              <Link className="btn btn-hot" href={drawHref(t.id)}>
                {tr("draw.open")}
              </Link>
            </p>
          </section>

          <section className={`event-panel sec${ready && active === "hasil" ? " is-on" : ""}`} id="hasil" role="tabpanel" aria-labelledby="tab-hasil">
            <h2>{tr("detail.results")}</h2>
            <EmptyTab>{tr("detail.resultsEmpty")}</EmptyTab>
          </section>

          <section className={`event-panel sec${ready && active === "info" ? " is-on" : ""}`} id="info" role="tabpanel" aria-labelledby="tab-info">
            <h2>{tr("detail.registration")}</h2>
            <RegistrationStatus t={t} today={today} />
            <dl className="kv">
              <div>
                <dt>{tr("detail.fee")}</dt>
                <dd><Val v={t.fee} /></dd>
              </div>
              <div>
                <dt>{tr("detail.deadline")}</dt>
                <dd><Deadline t={t} today={today} /></dd>
              </div>
              <div>
                <dt>{tr("detail.contact")}</dt>
                <dd><Val v={t.contact} /></dd>
              </div>
            </dl>
            {registrationState(t, today) !== "closed" && (
              <div className="actions">
                <RegistrationAction t={t} />
              </div>
            )}
            <h2 className="sec-sub">{tr("detail.sources")}</h2>
            {t.sources.length ? (
              <div className="sources">
                {t.sources.map((u, i) => {
                  const label = t.sources.length > 1 ? tr("common.sourceN", { n: i + 1 }) : tr("common.sourceOne");
                  const href = safeUrl(u);
                  return href ? (
                    <a key={i} className="src" href={href} target="_blank" rel="noopener noreferrer">
                      {label} <span aria-hidden="true">↗</span>
                      <span className="sr">{tr("common.newTab")}</span>
                    </a>
                  ) : (
                    <span key={i} className="src text" title={tr("common.nonWebSource")}>
                      {label}: {u}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="na">{tr("na")}</p>
            )}
            {t.dateFound && <div className="found">{tr("detail.found", { date: fmtDay(t.dateFound, lang) })}</div>}
          </section>
        </div>
      </div>
    </main>
  );
}

function EmptyTab({ children }: { children: string }) {
  const { t: tr } = useI18n();
  return (
    <div className="empty-state">
      <h3>{tr("detail.unavailable")}</h3>
      <p>{children}</p>
    </div>
  );
}

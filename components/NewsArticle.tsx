"use client";

import Link from "next/link";
import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { NewsStory } from "@/lib/news";
import { useToday } from "@/lib/use-today";
import { fmtDay, fmtRange, type DayKey } from "@/lib/tournament";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

const TABS = [
  { id: "isi", label: "news.tabContent" },
  { id: "sumber", label: "news.tabSource" },
] as const satisfies readonly { id: string; label: MessageKey }[];

type TabId = (typeof TABS)[number]["id"];

export function NewsArticleView({
  story,
  buildDay,
  start,
  last,
}: {
  story: NewsStory;
  buildDay: DayKey;
  start: DayKey | null;
  last: DayKey | null;
}) {
  const [tab, setTab] = useState<TabId>("isi");
  const today = useToday(buildDay);
  const { t, lang } = useI18n();
  const kicker =
    start && last
      ? start <= today && last >= today
        ? t("news.ongoing")
        : t("news.notices")
      : t("news.title");
  const when = story.notice ? fmtRange(story.notice.start, story.notice.end, lang) : story.when;
  const paragraphs = story.notice
    ? [
        t("news.noticeLine1", { title: story.title }),
        t("news.noticeLine2", { when: when ?? "" }),
        t("news.noticeLine3", { city: story.city ?? t("news.noticeCityNa") }),
      ]
    : story.paragraphs;

  const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    const id = TABS[next].id;
    setTab(id);
    const el = document.getElementById(`tab-${id}`);
    if (el instanceof HTMLButtonElement) el.focus();
  };

  return (
    <>
      <div className="backbar">
        <div className="wrap">
          <Link href="/berita">{t("news.backList")}</Link>
        </div>
      </div>
      <header className="hero player-hero">
        <div className="band">
          <p className="lbl">{kicker}</p>
          <h1>{story.title}</h1>
          <p className="player-meta">
            {story.published ? fmtDay(story.published, lang) : t("news.dateNotSet")}
            {story.city ? ` · ${story.city}` : ""}
            {when ? ` · ${when}` : ""}
          </p>
        </div>
      </header>
      <div className="tabs">
        <div className="wrap" role="tablist" aria-label={t("news.sections")}>
          {TABS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={item.id}
              tabIndex={tab === item.id ? 0 : -1}
              className={tab === item.id ? "on" : undefined}
              onClick={() => setTab(item.id)}
              onKeyDown={(e) => onTabKey(e, index)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>
      <main className="wrap detail-end">
        <div id="isi" role="tabpanel" aria-labelledby="tab-isi" hidden={tab !== "isi"}>
          {paragraphs.length === 0 ? (
            <div className="empty-state">
              <h2>{t("news.noBodyTitle")}</h2>
              <p>{t("news.noBodyText")}</p>
            </div>
          ) : (
            <div className="news-body">
              {paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {story.eventHref ? (
                <p>
                  <Link href={story.eventHref}>{t("news.viewInSchedule")}</Link>
                </p>
              ) : null}
            </div>
          )}
        </div>
        <div id="sumber" role="tabpanel" aria-labelledby="tab-sumber" hidden={tab !== "sumber"}>
          {story.source ? (
            <p className="news-source">
              <a href={story.source} rel="noreferrer">
                {story.source}
              </a>
            </p>
          ) : (
            <div className="empty-state">
              <h2>{t("news.noSource")}</h2>
            </div>
          )}
        </div>
      </main>
    </>
  );
}

"use client";

import Link from "next/link";
import type { NewsArticle, ScheduleNotice } from "@/lib/news";
import { useToday } from "@/lib/use-today";
import { fmtDay, fmtRange, type DayKey } from "@/lib/tournament";
import { MONTHS_SHORT } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

function visibleNotices(notices: ScheduleNotice[], today: DayKey): ScheduleNotice[] {
  return notices
    .filter((notice) => notice.last >= today)
    .map((notice) => ({ ...notice, live: notice.start <= today && notice.last >= today }));
}

function DateMark({ day }: { day: string | null }) {
  const { t, lang } = useI18n();
  if (!day) {
    return (
      <div className="hub-date">
        <b>—</b>
        <span>{t("news.date")}</span>
      </div>
    );
  }
  const [, month, date] = day.split("-");
  const months = MONTHS_SHORT[lang];
  return (
    <div className="hub-date">
      <b>{Number(date)}</b>
      <span>{months[Number(month) - 1]}</span>
      <small>{day.slice(0, 4)}</small>
    </div>
  );
}

export function NewsList({
  articles,
  notices,
  buildDay,
}: {
  articles: NewsArticle[];
  notices: ScheduleNotice[];
  buildDay: DayKey;
}) {
  const today = useToday(buildDay);
  const { t, lang } = useI18n();
  const shown = visibleNotices(notices, today);
  return (
    <div className="hub" id="berita">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("news.kicker")}</p>
            <h1 className="page-title">{t("news.title")}</h1>
          </div>
          <p className="hub-count">{articles.length === 0 ? t("news.none") : t("news.count", { n: articles.length })}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        {articles.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h2>{t("news.none")}</h2>
            <p>
              {shown.length === 0 ? t("news.emptyNoNotices") : t("news.emptyWithNotices")}
            </p>
          </div>
        ) : (
          <ul className="hub-list news-list">
            {articles.map((article) => (
              <li key={article.slug}>
                <article className="hub-card">
                  <DateMark day={article.published} />
                  <div className="hub-body">
                    <p className="lbl">{t("news.title")}</p>
                    <h2>
                      <Link className="hub-name" href={`/berita/${encodeURIComponent(article.slug)}`}>
                        {article.title}
                      </Link>
                    </h2>
                    {article.summary ? <p className="hub-when">{article.summary}</p> : null}
                    {article.published ? <p className="hub-where">{fmtDay(article.published, lang)}</p> : null}
                    <span className="hub-go">{t("news.read")}</span>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
        {shown.length > 0 ? (
          <section className="news-notices" aria-labelledby="pengumuman-jadwal">
            <h2 id="pengumuman-jadwal">{t("news.notices")}</h2>
            <ul className="hub-list news-list">
              {shown.map((notice) => (
                <li key={notice.slug}>
                  <article className="hub-card">
                    <DateMark day={notice.published} />
                    <div className="hub-body">
                      <p className="lbl">{notice.live ? t("news.ongoing") : t("news.upcoming")}</p>
                      <h3>
                        <Link className="hub-name" href={`/berita/${encodeURIComponent(notice.slug)}`}>
                          {notice.title}
                        </Link>
                      </h3>
                      <p className="hub-where">{notice.city ?? t("news.cityNa")}</p>
                      <p className="hub-when">{fmtRange(notice.start, notice.end, lang)}</p>
                      <span className="hub-go">{t("news.readNotice")}</span>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}

import type { Metadata } from "next";
import { T } from "@/components/I18nProvider";
import { getRankings } from "@/lib/rankings";

const TITLE = "Peringkat";
const DESCRIPTION = "Peringkat pemain tenis meja di Indonesia. Data peringkat segera hadir.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/peringkat" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/peringkat" },
};

export default function RankingsPage() {
  const { entries, source, updatedAt } = getRankings();
  return (
    <div className="hub" id="peringkat">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl"><T k="rankings.kicker" /></p>
            <h1 className="page-title"><T k="rankings.title" /></h1>
          </div>
          <p className="hub-count">{entries.length === 0 ? <T k="common.noData" /> : <T k="rankings.count" v={{ n: entries.length }} />}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        {entries.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h3><T k="rankings.emptyTitle" /></h3>
            <p><T k="rankings.emptyText" /></p>
          </div>
        ) : (
          <>
            <ol className="kursus-list">
              {entries.map((e, i) => (
                <li key={`${e.rank}-${i}`}>
                  <article className="kursus-card">
                    <div className="kursus-body">
                      <p className="lbl">#{e.rank}</p>
                      <h3>{e.name}</h3>
                      {e.points !== null ? (
                        <p className="kursus-meta">
                          <T k="rankings.points" v={{ n: e.points }} />
                        </p>
                      ) : null}
                    </div>
                  </article>
                </li>
              ))}
            </ol>
            <p className="hub-where">
              {source ? <T k="common.source" v={{ source }} /> : <T k="common.sourceMissing" />}
              {updatedAt ? <T k="common.updated" v={{ date: updatedAt }} /> : null}
            </p>
          </>
        )}
      </main>
    </div>
  );
}

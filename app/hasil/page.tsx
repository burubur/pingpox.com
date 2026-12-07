import type { Metadata } from "next";
import { T } from "@/components/I18nProvider";
import { getResults } from "@/lib/results";

const TITLE = "Hasil";
const DESCRIPTION = "Hasil pertandingan turnamen tenis meja di Indonesia. Data hasil segera hadir.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/hasil" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/hasil" },
};

export default function ResultsPage() {
  const { matches, source, updatedAt } = getResults();
  return (
    <div className="hub" id="hasil">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl"><T k="results.kicker" /></p>
            <h1 className="page-title"><T k="results.title" /></h1>
          </div>
          <p className="hub-count">{matches.length === 0 ? <T k="common.noData" /> : <T k="results.count" v={{ n: matches.length }} />}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        {matches.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h3><T k="results.emptyTitle" /></h3>
            <p><T k="results.emptyText" /></p>
          </div>
        ) : (
          <>
            <ol className="kursus-list">
              {matches.map((m) => (
                <li key={m.id}>
                  <article className="kursus-card">
                    <div className="kursus-body">
                      <p className="lbl">{m.round ?? <T k="results.match" />}</p>
                      <h3>
                        {m.sideA} vs {m.sideB}
                      </h3>
                      {m.score ? <p className="kursus-meta">{m.score}</p> : null}
                      <p className="kursus-where">{[m.tournament, m.division, m.date].filter(Boolean).join(" · ")}</p>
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

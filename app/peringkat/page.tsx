import type { Metadata } from "next";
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
            <p className="lbl">Kompetisi</p>
            <h1 className="page-title">Peringkat</h1>
          </div>
          <p className="hub-count">{entries.length === 0 ? "Belum ada data" : `${entries.length} pemain`}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        {entries.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🏓</div>
            <h3>Data peringkat segera hadir</h3>
            <p>Peringkat hanya ditampilkan dari sumber resmi yang dicantumkan.</p>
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
                      {e.points !== null ? <p className="kursus-meta">{e.points} poin</p> : null}
                    </div>
                  </article>
                </li>
              ))}
            </ol>
            <p className="hub-where">
              {source ? `Sumber: ${source}` : "Sumber belum dicantumkan"}
              {updatedAt ? ` · diperbarui ${updatedAt}` : ""}
            </p>
          </>
        )}
      </main>
    </div>
  );
}

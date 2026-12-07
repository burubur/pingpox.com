import type { Metadata } from "next";
import { T } from "@/components/I18nProvider";
import { DEFAULT_EVALUATION_NAME, getCourses } from "@/lib/courses";

const TITLE = "Kursus";
const DESCRIPTION = "Paket kursus tenis meja dan layanan evaluasi pemain. Segera hadir.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/kursus" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/kursus" },
};

export default function CoursesPage() {
  const { packages, evaluation, bookingUrl } = getCourses();
  return (
    <div className="hub" id="kursus">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl"><T k="courses.kicker" /></p>
            <h1 className="page-title"><T k="courses.title" /></h1>
          </div>
          <p className="hub-count">{packages.length === 0 ? <T k="common.soon" /> : <T k="courses.count" v={{ n: packages.length }} />}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        <section aria-labelledby="paket-kursus">
          <h2 id="paket-kursus"><T k="courses.packages" /></h2>
          {packages.length === 0 ? (
            <div className="empty-state">
              <div className="big" aria-hidden="true">🏓</div>
              <h3><T k="courses.emptyTitle" /></h3>
              <p><T k="courses.emptyText" /></p>
            </div>
          ) : (
            <ul className="kursus-list">
              {packages.map((pkg) => (
                <li key={pkg.id}>
                  <article className="kursus-card">
                    <div className="kursus-body">
                      <p className="lbl"><T k="courses.package" /></p>
                      <h3 className="kursus-name">{pkg.name}</h3>
                      {pkg.description ? <p className="kursus-meta">{pkg.description}</p> : null}
                      <p className="kursus-where">{pkg.location ?? <T k="na.location" />}</p>
                      <p className="kursus-meta">{pkg.price ?? <T k="courses.priceNa" />}</p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="evaluasi-pemain">
          <h2 id="evaluasi-pemain">
            {evaluation.name === DEFAULT_EVALUATION_NAME ? <T k="courses.evalName" /> : evaluation.name}
          </h2>
          {evaluation.comingSoon ? (
            <div className="empty-state">
              <h3><T k="courses.evalSoonTitle" /></h3>
              <p><T k="courses.evalSoonText" /></p>
            </div>
          ) : (
            <p className="hub-when">{evaluation.description ?? <T k="courses.evalNa" />}</p>
          )}
        </section>
        <section aria-labelledby="pemesanan">
          <h2 id="pemesanan"><T k="courses.booking" /></h2>
          <p className="hub-when"><T k="courses.bookingNote" /></p>
          {bookingUrl ? (
            <a className="btn btn-hot" href={bookingUrl} rel="noopener noreferrer">
              <T k="courses.bookingCta" />
            </a>
          ) : (
            <p className="hub-where"><T k="courses.bookingSoon" /></p>
          )}
        </section>
      </main>
    </div>
  );
}

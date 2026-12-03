import type { Metadata } from "next";
import { getCourses } from "@/lib/courses";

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
            <p className="lbl">Latihan</p>
            <h1 className="page-title">Kursus</h1>
          </div>
          <p className="hub-count">{packages.length === 0 ? "Segera hadir" : `${packages.length} paket`}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        <section aria-labelledby="paket-kursus">
          <h2 id="paket-kursus">Paket kursus</h2>
          {packages.length === 0 ? (
            <div className="empty-state">
              <div className="big" aria-hidden="true">🏓</div>
              <h3>Paket kursus segera hadir</h3>
              <p>Detail paket, harga, dan lokasi akan diumumkan di sini.</p>
            </div>
          ) : (
            <ul className="kursus-list">
              {packages.map((pkg) => (
                <li key={pkg.id}>
                  <article className="kursus-card">
                    <div className="kursus-body">
                      <p className="lbl">Paket</p>
                      <h3 className="kursus-name">{pkg.name}</h3>
                      {pkg.description ? <p className="kursus-meta">{pkg.description}</p> : null}
                      <p className="kursus-where">{pkg.location ?? "Lokasi belum diumumkan"}</p>
                      <p className="kursus-meta">{pkg.price ?? "Harga belum diumumkan"}</p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="evaluasi-pemain">
          <h2 id="evaluasi-pemain">{evaluation.name}</h2>
          {evaluation.comingSoon ? (
            <div className="empty-state">
              <h3>Layanan evaluasi pemain segera hadir</h3>
              <p>Informasi layanan akan diumumkan di sini.</p>
            </div>
          ) : (
            <p className="hub-when">{evaluation.description ?? "Informasi layanan belum diumumkan."}</p>
          )}
        </section>
        <section aria-labelledby="pemesanan">
          <h2 id="pemesanan">Pemesanan</h2>
          <p className="hub-when">Pemesanan lewat kontak, tanpa pembayaran online di situs ini.</p>
          {bookingUrl ? (
            <a className="btn btn-hot" href={bookingUrl} rel="noopener noreferrer">
              Hubungi untuk pesan
            </a>
          ) : (
            <p className="hub-where">Kontak pemesanan segera hadir.</p>
          )}
        </section>
      </main>
    </div>
  );
}

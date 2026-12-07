import Link from "next/link";
import { T } from "@/components/I18nProvider";

export default function NewsNotFound() {
  return (
    <>
      <div className="backbar">
        <div className="wrap">
          <Link href="/berita"><T k="news.backList" /></Link>
        </div>
      </div>
      <main className="wrap detail-end">
        <div className="empty-state">
          <div className="big" aria-hidden="true">🏓</div>
          <h2><T k="notfound.news.title" /></h2>
          <p><T k="notfound.news.text" /></p>
          <Link className="btn btn-hot" href="/berita">
            <T k="notfound.news.cta" />
          </Link>
        </div>
      </main>
    </>
  );
}

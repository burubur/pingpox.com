import Link from "next/link";
import { T } from "@/components/I18nProvider";
import { LIST_HREF } from "@/lib/chrome";

export default function NotFound() {
  return (
    <>
      <div className="backbar">
        <div className="wrap">
          <Link href="/"><T k="common.back" /></Link>
        </div>
      </div>
      <main className="wrap detail-end">
        <div className="empty-state">
          <div className="big">🏓</div>
          <h3><T k="notfound.event.title" /></h3>
          <p><T k="notfound.event.text" /></p>
          <Link className="btn btn-hot" href={LIST_HREF}>
            <T k="notfound.event.cta" />
          </Link>
        </div>
      </main>
    </>
  );
}

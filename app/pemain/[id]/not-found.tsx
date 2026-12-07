import Link from "next/link";
import { T } from "@/components/I18nProvider";

export default function PlayerNotFound() {
  return (
    <>
      <div className="backbar">
        <div className="wrap">
          <Link href="/pemain"><T k="player.back" /></Link>
        </div>
      </div>
      <main className="wrap detail-end">
        <div className="empty-state">
          <div className="big" aria-hidden="true">🏓</div>
          <h2><T k="notfound.player.title" /></h2>
          <p><T k="notfound.player.text" /></p>
          <Link className="btn btn-hot" href="/pemain">
            <T k="notfound.player.cta" />
          </Link>
        </div>
      </main>
    </>
  );
}

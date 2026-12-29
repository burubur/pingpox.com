"use client";

import Link from "next/link";
import { useI18n } from "./I18nProvider";

/** Fallback when `NEXT_PUBLIC_ENABLE_REFEREE_SCOREBOARD` is off. */
export default function ScoreboardOff({ court }: { court: number }) {
  const { t } = useI18n();
  return (
    <div className="sb-shell">
    <main className="sb" id="skor-off">
      <div className="sb-top">
        <Link className="sb-back" href="/meja">
          {t("sb.back")}
        </Link>
      </div>
      <div className="empty-state">
        <div className="big" aria-hidden="true">
          🏓
        </div>
        <h1 className="sb-empty-title">{t("sb.offTitle", { n: court })}</h1>
        <p>{t("sb.offText")}</p>
      </div>
    </main>
    </div>
  );
}

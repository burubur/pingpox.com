"use client";

import Link from "next/link";
import type { MessageKey } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

/** Placeholder page for a section that does not exist yet. */
export default function ComingSoon({ title, text }: { title: MessageKey; text: MessageKey }) {
  const { t } = useI18n();
  return (
    <main className="wrap detail-end">
      <div className="empty-state soon-page">
        <span className="badge b-sample">{t("soon.badge")}</span>
        <h1 className="soon-title">{t(title)}</h1>
        <p>{t(text)}</p>
        <Link className="btn btn-hot" href="/">
          {t("soon.backHome")}
        </Link>
      </div>
    </main>
  );
}

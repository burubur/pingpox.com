"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LIST_HREF } from "@/lib/chrome";
import { LIST_URL_KEY } from "@/lib/tournament";
import { useI18n } from "./I18nProvider";

/** "‹ Kembali" to the list, restoring the filters the visitor last used there. */
export default function BackLink() {
  const { t } = useI18n();
  const [href, setHref] = useState(LIST_HREF);
  useEffect(() => {
    const saved = sessionStorage.getItem(LIST_URL_KEY);
    if (!saved || !saved.startsWith("/") || saved.startsWith("//")) return;
    // Sessions from before the list moved to /jadwal saved "/" or "/?…" / "/#jadwal": send those to /jadwal.
    if (saved === "/" || saved.startsWith("/?") || saved.startsWith("/#")) {
      setHref(`/jadwal${saved.slice(1)}`);
      return;
    }
    setHref(saved);
  }, []);
  return (
    <div className="backbar">
      <div className="wrap">
        <Link href={href}>{t("common.back")}</Link>
      </div>
    </div>
  );
}

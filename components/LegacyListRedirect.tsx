"use client";

import { useEffect } from "react";

const LIST_PARAMS = ["tampilan", "q", "lokasi", "bulan", "konfirmasi", "daftar", "lewat", "kal"];

/**
 * Before the shortcut home, the schedule list lived at "/". Old links such as "/#jadwal",
 * "/?tampilan=kalender" or "/?q=…" now go on to /jadwal with the same query and hash.
 */
export default function LegacyListRedirect() {
  useEffect(() => {
    const go = () => {
      const params = new URLSearchParams(window.location.search);
      const wantsList = window.location.hash === "#jadwal" || LIST_PARAMS.some((k) => params.has(k));
      if (!wantsList) return;
      window.location.replace(`/jadwal${window.location.search}${window.location.hash}`);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  return null;
}

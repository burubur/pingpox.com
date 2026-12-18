import type { Metadata } from "next";
import { Suspense } from "react";
import { TournamentBrowserStatic, TournamentBrowserWithParams } from "@/components/TournamentBrowser";
import { getSiteData } from "@/lib/data";
import { todayKey } from "@/lib/tournament";

const TITLE = "Jadwal & kalender turnamen";
const DESCRIPTION =
  "Daftar dan kalender turnamen tenis meja di Indonesia, dengan pencarian dan filter kota, provinsi, dan bulan.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/jadwal" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/jadwal" },
};

export default function SchedulePage() {
  const { tournaments } = getSiteData();
  const props = {
    tournaments,
    buildDay: todayKey("Asia/Jakarta"),
    hasSample: tournaments.some((t) => t.sample),
  };
  // Static HTML carries the unfiltered list; the client then applies filters from the URL.
  return (
    <Suspense fallback={<TournamentBrowserStatic {...props} />}>
      <TournamentBrowserWithParams {...props} />
    </Suspense>
  );
}

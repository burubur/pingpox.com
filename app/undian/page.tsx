import type { Metadata } from "next";
import { Suspense } from "react";
import { DrawBrowserStatic, DrawBrowserWithParams } from "@/components/DrawBrowser";
import { getSiteData } from "@/lib/data";
import { drawTournamentOptions, getDrawCatalog } from "@/lib/draws";

const TITLE = "Draw & Undian";
const DESCRIPTION =
  "Undian kualifikasi (pool / grup) dan bagan utama turnamen tenis meja. Pilih turnamen dan divisi untuk melihat draw yang sudah dipublikasikan.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/undian" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/undian" },
};

export default function DrawPage() {
  const catalog = getDrawCatalog();
  const props = {
    tournaments: drawTournamentOptions(getSiteData().tournaments),
    catalog,
  };
  return (
    <Suspense fallback={<DrawBrowserStatic {...props} />}>
      <DrawBrowserWithParams {...props} />
    </Suspense>
  );
}

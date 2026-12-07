import type { Metadata } from "next";
import PosterMaker from "@/components/PosterMaker";
import { getSiteData } from "@/lib/data";
import { compareByStart } from "@/lib/tournament";

const TITLE = "Poster turnamen";
const DESCRIPTION = "Buat poster turnamen tenis meja untuk dibagikan di media sosial, dari data jadwal PingpoX.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/poster" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/poster" },
};

export default function PosterPage() {
  const tournaments = getSiteData()
    .tournaments.filter((t) => !t.sample)
    .sort(compareByStart);
  return <PosterMaker tournaments={tournaments} />;
}

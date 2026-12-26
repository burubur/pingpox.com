import type { Metadata } from "next";
import LiveList from "@/components/LiveList";
import LiveTableGrid from "@/components/LiveTableGrid";
import { getCourtBoard } from "@/lib/courts";
import { getSiteData } from "@/lib/data";
import { isRefereeScoreboardEnabled } from "@/lib/flags";
import { compareByStart, todayKey } from "@/lib/tournament";

const TITLE = "Live & video";
const DESCRIPTION = "Siaran langsung YouTube dari turnamen tenis meja di Indonesia yang sedang atau akan berlangsung.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/live" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/live" },
};

export default function LivePage() {
  const tournaments = getSiteData()
    .tournaments.filter((t) => !t.sample)
    .sort(compareByStart);
  return (
    <>
      {isRefereeScoreboardEnabled() ? <LiveTableGrid data={getCourtBoard()} /> : null}
      <LiveList tournaments={tournaments} buildDay={todayKey("Asia/Jakarta")} />
    </>
  );
}

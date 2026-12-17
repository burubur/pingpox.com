import LegacyListRedirect from "@/components/LegacyListRedirect";
import ShortcutHome from "@/components/ShortcutHome";
import { chromeCandidates } from "@/lib/chrome";
import { getSiteData } from "@/lib/data";
import { todayKey } from "@/lib/tournament";

export default function Home() {
  const { tournaments } = getSiteData();
  const buildDay = todayKey("Asia/Jakarta");
  const events = chromeCandidates(tournaments);
  return (
    <>
      <LegacyListRedirect />
      <ShortcutHome events={events} buildDay={buildDay} total={tournaments.length} />
    </>
  );
}

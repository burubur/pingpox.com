import type { Metadata } from "next";
import CourtBoard from "@/components/CourtBoard";
import LiveTableGrid from "@/components/LiveTableGrid";
import { getCourtBoard } from "@/lib/courts";

const TITLE = "Meja & court";
const DESCRIPTION =
  "Papan manajemen event: status setiap meja, skor game berjalan, wasit, dan antrian pertandingan. Tampilan contoh dengan data contoh.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/meja" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/meja" },
};

export default function CourtsPage() {
  const data = getCourtBoard();
  return (
    <>
      <LiveTableGrid data={data} />
      <CourtBoard data={data} />
    </>
  );
}

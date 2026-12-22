import type { Metadata } from "next";
import MatchManagement from "@/components/MatchManagement";

const TITLE = "Kelola Pertandingan";
const DESCRIPTION =
  "Uji coba kelola pertandingan: pendaftaran peserta, database pemain bersama, pengaturan pool, seeding, dan undian. Data uji coba hanya disimpan di browser ini.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/kelola" },
  robots: { index: false },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/kelola" },
};

export default function Page() {
  return <MatchManagement />;
}

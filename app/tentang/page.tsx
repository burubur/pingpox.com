import type { Metadata } from "next";
import { AboutPage } from "@/components/AboutPage";

const TITLE = "Tentang";
const DESCRIPTION =
  "Tentang PingpoX: jadwal turnamen, latihan, venue, dan komunitas tenis meja di Indonesia.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/tentang" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/tentang" },
};

export default function TentangPage() {
  return <AboutPage />;
}

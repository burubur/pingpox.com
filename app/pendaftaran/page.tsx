import type { Metadata } from "next";
import RegistrationList from "@/components/RegistrationList";
import { getSiteData } from "@/lib/data";
import { compareByStart, todayKey } from "@/lib/tournament";

const TITLE = "Pendaftaran dibuka";
const DESCRIPTION = "Turnamen tenis meja di Indonesia yang batas pendaftarannya belum lewat, lengkap dengan biaya, kategori, dan saluran pendaftaran organizer.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pendaftaran" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/pendaftaran" },
};

export default function RegistrationPage() {
  const tournaments = getSiteData()
    .tournaments.filter((t) => !t.sample)
    .sort(compareByStart);
  return <RegistrationList tournaments={tournaments} buildDay={todayKey("Asia/Jakarta")} />;
}

import type { Metadata } from "next";
import { ProfileView } from "@/components/ProfileView";

export const metadata: Metadata = {
  title: "Profil",
  robots: { index: false },
};

export default function Page({ searchParams }: { searchParams: { masuk?: string } }) {
  return <ProfileView signInFailed={searchParams.masuk === "gagal"} />;
}

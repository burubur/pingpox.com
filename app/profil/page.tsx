import type { Metadata } from "next";
import { ProfileView } from "@/components/ProfileView";

export const metadata: Metadata = {
  title: "Profil",
  robots: { index: false },
};

// Static page: ProfileView reads ?masuk=gagal in the browser, so this route is
// prerendered at build time instead of running as a serverless function.
export default function Page() {
  return <ProfileView />;
}

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ProfileView } from "@/components/ProfileView";
import { PASSWORD_RECOVERY_COOKIE } from "@/lib/supabase/recovery-cookie";

export const metadata: Metadata = {
  title: "Profil",
  robots: { index: false },
};

export default function Page() {
  const recoveryVerified = cookies().get(PASSWORD_RECOVERY_COOKIE)?.value === "1";
  return <ProfileView recoveryVerified={recoveryVerified} />;
}

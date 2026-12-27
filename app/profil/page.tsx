import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ProfileView } from "@/components/ProfileView";
import { PASSWORD_RECOVERY_COOKIE } from "@/lib/supabase/recovery-cookie";

export const metadata: Metadata = {
  title: "Profil",
  robots: { index: false },
};

export default function Page() {
  const recoveryUserId = cookies().get(PASSWORD_RECOVERY_COOKIE)?.value ?? "";
  return <ProfileView recoveryUserId={recoveryUserId} />;
}

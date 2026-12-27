import { NextResponse } from "next/server";
import { PASSWORD_RECOVERY_COOKIE, passwordRecoveryCookieOptions } from "@/lib/supabase/recovery-cookie";

/** Clears the one-time password-recovery cookie after the new password is saved or the form is dismissed. */
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.headers.set("Cache-Control", "private, no-store");
  response.cookies.set(PASSWORD_RECOVERY_COOKIE, "", passwordRecoveryCookieOptions(0));
  return response;
}

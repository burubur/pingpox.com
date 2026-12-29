import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  PASSWORD_RECOVERY_COOKIE,
  PASSWORD_RECOVERY_MAX_AGE,
  passwordRecoveryCookieOptions,
} from "@/lib/supabase/recovery-cookie";
import { createClient } from "@/lib/supabase/server";
import { isSafeHost, safeNextPath } from "@/lib/supabase/redirect";

const EMAIL_OTP_TYPES = new Set(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return Boolean(value && EMAIL_OTP_TYPES.has(value));
}

function redirectTo(request: Request, path: string) {
  const { origin } = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";

  if (!isLocal && forwardedHost && isSafeHost(forwardedHost)) {
    return NextResponse.redirect(`https://${forwardedHost}${path}`);
  }
  return NextResponse.redirect(`${origin}${path}`);
}

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function clearRecoveryCookie(response: NextResponse) {
  response.cookies.set(PASSWORD_RECOVERY_COOKIE, "", passwordRecoveryCookieOptions(0));
  return response;
}

function isRecoveryRequest(type: string | null, flow: string | null, nextParam: string | null) {
  return type === "recovery" || flow === "recovery" || (nextParam ?? "").includes("reset=1");
}

/**
 * Completes Google OAuth (`code` + PKCE) and email links.
 * `token_hash` + `type` works across browsers. PKCE `code` needs the
 * browser that started the flow; failures never continue as a recovery session.
 */
export async function completeAuthCallback(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const flow = searchParams.get("flow");
  const nextParam = searchParams.get("next");
  const recovery = isRecoveryRequest(type, flow, nextParam);
  const next = recovery ? "/profil?reset=1" : safeNextPath(nextParam);
  const failPath = recovery
    ? "/profil?auth_error=recovery_link_expired"
    : "/profil?auth_error=link_expired_or_different_browser";

  const supabase = createClient();
  if (supabase && ((tokenHash && isEmailOtpType(type)) || code)) {
    const result =
      tokenHash && isEmailOtpType(type)
        ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
        : await supabase.auth.exchangeCodeForSession(code as string);
    if (!result.error) {
      const response = noStore(redirectTo(request, next));
      if (recovery) {
        const recoveryUserId = result.data.user?.id ?? result.data.session?.user.id;
        if (recoveryUserId) {
          response.cookies.set(
            PASSWORD_RECOVERY_COOKIE,
            recoveryUserId,
            passwordRecoveryCookieOptions(PASSWORD_RECOVERY_MAX_AGE),
          );
        }
      } else {
        clearRecoveryCookie(response);
      }
      return response;
    }
  }

  // Keep an existing recovery cookie. A reused or expired link must not erase
  // the cookie from an earlier successful exchange; the error redirect has no
  // reset=1, and the cookie still expires or is cleared on sign-out / finish.
  return noStore(redirectTo(request, failPath));
}

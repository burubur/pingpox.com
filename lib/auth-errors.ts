import type { MessageKey } from "./i18n";

export const MIN_PASSWORD_LENGTH = 6;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function authCallbackUrl(origin: string, nextPath: string, flow?: "recovery"): string {
  const params = new URLSearchParams();
  params.set("next", nextPath);
  if (flow) params.set("flow", flow);
  return `${origin}/auth/callback?${params.toString()}`;
}

export type AuthCallbackError = "link_expired_or_different_browser" | "recovery_link_expired";

export function parseAuthCallbackError(value: string | null): AuthCallbackError | null {
  if (value === "link_expired_or_different_browser" || value === "recovery_link_expired") return value;
  return null;
}

type AuthErrorLike = {
  message?: string;
  status?: number;
  code?: string;
} | null | undefined;

/** Maps common Supabase Auth failures to bilingual UI message keys. */
export function authErrorKey(error: AuthErrorLike): MessageKey {
  if (!error) return "auth.errGeneric";
  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  const status = error.status ?? 0;

  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials") ||
    message.includes("invalid credentials")
  ) {
    return "auth.errInvalidCredentials";
  }
  if (
    code === "weak_password" ||
    message.includes("password should be at least") ||
    message.includes("password is known to be weak") ||
    message.includes("weak password")
  ) {
    return "auth.errWeakPassword";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("already registered") ||
    message.includes("already been registered") ||
    message.includes("user already exists")
  ) {
    return "auth.errEmailTaken";
  }
  if (
    status === 429 ||
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit" ||
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("email rate limit")
  ) {
    return "auth.errRateLimit";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "auth.errUnconfirmed";
  }
  return "auth.errGeneric";
}

export function isPasswordRecoveryLocation(search: string, hash: string): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  return params.get("reset") === "1" || params.get("type") === "recovery" || hashParams.get("type") === "recovery";
}

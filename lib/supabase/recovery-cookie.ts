export const PASSWORD_RECOVERY_COOKIE = "pingpox-password-recovery";
export const PASSWORD_RECOVERY_MAX_AGE = 15 * 60;

export function passwordRecoveryCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

/** Ask the server to delete the HttpOnly recovery cookie. Await this before redirects or reloads. */
export async function clearPasswordRecoveryCookie(): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch("/auth/recovery", {
        method: "POST",
        keepalive: true,
        cache: "no-store",
      });
      if (response.ok) return true;
    } catch {
      // Retry once; cookie expiry still ends the recovery window if both attempts fail.
    }
  }
  return false;
}

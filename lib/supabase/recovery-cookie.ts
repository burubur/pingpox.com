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

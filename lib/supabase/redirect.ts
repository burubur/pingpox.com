const DEFAULT_NEXT = "/profil";

/** Allow only same-origin relative paths: must start with `/` and must not start with `//`. */
export function safeNextPath(value: string | null | undefined, fallback = DEFAULT_NEXT): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || value.includes("://")) return fallback;
  return value;
}

export function isSafeHost(host: string): boolean {
  return /^[A-Za-z0-9.-]+(?::\d+)?$/.test(host);
}

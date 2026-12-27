import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSafeHost, safeNextPath } from "@/lib/supabase/redirect";

function redirectTo(request: Request, path: string) {
  const { origin } = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";

  if (!isLocal && forwardedHost && isSafeHost(forwardedHost)) {
    return NextResponse.redirect(`https://${forwardedHost}${path}`);
  }
  return NextResponse.redirect(`${origin}${path}`);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const nextParam = searchParams.get("next");
  const recovery = type === "recovery" || (nextParam ?? "").includes("reset=1");
  const next = recovery ? "/profil?reset=1" : safeNextPath(nextParam);

  if (code) {
    const supabase = createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const response = redirectTo(request, next);
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
    }
  }

  const failed = redirectTo(request, recovery ? "/profil?masuk=gagal&reset=1" : "/profil?masuk=gagal");
  failed.headers.set("Cache-Control", "private, no-store");
  return failed;
}

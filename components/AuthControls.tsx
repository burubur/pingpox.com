"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { avatarUrlFromUser, displayNameFromUser, initialsFromName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/supabase/redirect";
import { useI18n } from "./I18nProvider";

type AuthState = { status: "loading" } | { status: "ready"; user: User | null };

function Avatar({ user, name }: { user: User; name: string }) {
  const src = avatarUrlFromUser(user);
  if (src) {
    // Plain <img>: a remote Google avatar, loaded without a referrer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="nav-avatar" src={src} alt="" width={32} height={32} referrerPolicy="no-referrer" />;
  }
  return (
    <span className="nav-avatar nav-avatar-fallback" aria-hidden="true">
      {initialsFromName(name)}
    </span>
  );
}

export function AuthControls({
  variant,
  onNavigate,
}: {
  variant: "bar" | "menu";
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const [auth, setAuth] = useState<AuthState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      setAuth({ status: "ready", user: null });
      return;
    }

    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setAuth({ status: "ready", user: data.user ?? null });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth({ status: "ready", user: session?.user ?? null });
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async () => {
    const supabase = createClient();
    if (!supabase || busy) return;
    setBusy(true);
    const next = safeNextPath("/profil");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) setBusy(false);
  };

  const signOut = async () => {
    const supabase = createClient();
    if (!supabase || busy) return;
    setBusy(true);
    await supabase.auth.signOut({ scope: "local" });
    setBusy(false);
    onNavigate?.();
    window.location.assign("/");
  };

  const className = variant === "menu" ? "nav-auth nav-auth-menu" : "nav-auth nav-auth-bar";

  if (auth.status === "loading") {
    return <div className={className} aria-hidden="true" />;
  }

  if (!auth.user) {
    return (
      <div className={className}>
        <button type="button" className="nav-auth-btn" onClick={signIn} disabled={busy || !configured}>
          {busy ? t("auth.signingIn") : variant === "bar" ? t("auth.signInShort") : t("auth.signIn")}
        </button>
      </div>
    );
  }

  const name = displayNameFromUser(auth.user) || t("auth.account");

  return (
    <div className={className}>
      <a className="nav-user" href="/profil" onClick={onNavigate}>
        <Avatar user={auth.user} name={name} />
        <span className="nav-user-name">{name}</span>
      </a>
      <button type="button" className="nav-auth-out" onClick={signOut} disabled={busy}>
        {t("auth.signOut")}
      </button>
    </div>
  );
}

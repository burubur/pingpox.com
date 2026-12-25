"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  avatarUrlFromUser,
  displayNameFromUser,
  initialsFromName,
  isProfileRole,
  roleLabel,
  type ProfileRole,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "./I18nProvider";

type ProfileState =
  | { status: "loading" }
  | { status: "anon"; configured: boolean; error: boolean }
  | { status: "user"; user: User; role: ProfileRole | null; roleReady: boolean };

export function ProfileView() {
  const { t } = useI18n();
  const [state, setState] = useState<ProfileState>({ status: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Read ?masuk=gagal here so the page itself stays static.
    const signInFailed = new URLSearchParams(window.location.search).get("masuk") === "gagal";
    const supabase = createClient();
    if (!supabase) {
      setState({ status: "anon", configured: false, error: signInFailed });
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const user = data.user;
        if (cancelled) return;
        if (!user) {
          setState({ status: "anon", configured: true, error: signInFailed });
          return;
        }

        setState({ status: "user", user, role: null, roleReady: false });
        // A missing row or a failed query (RLS, network) just leaves the role unknown.
        let role: ProfileRole | null = null;
        try {
          const { data: profile, error } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .maybeSingle();
          if (!error && isProfileRole(profile?.role)) role = profile.role;
        } catch {
          role = null;
        }
        if (cancelled) return;
        setState({ status: "user", user, role, roleReady: true });
      } catch {
        if (!cancelled) setState({ status: "anon", configured: true, error: signInFailed });
      }
    };

    void load();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setState({ status: "anon", configured: true, error: false });
      }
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
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/profil")}`;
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
    setState({ status: "anon", configured: true, error: false });
  };

  if (state.status === "loading") {
    return (
      <main className="wrap detail-end">
        <div className="profile-card">
          <p className="profile-muted">{t("auth.loading")}</p>
        </div>
      </main>
    );
  }

  if (state.status === "anon") {
    return (
      <main className="wrap detail-end">
        <div className="profile-card profile-card-signin">
          <p className="lbl">{t("profile.kicker")}</p>
          <h1 className="profile-title">{t("profile.title")}</h1>
          <p>{t("profile.lead")}</p>
          {state.error ? <p className="profile-error">{t("auth.error")}</p> : null}
          {!state.configured ? <p className="profile-muted">{t("auth.unconfigured")}</p> : null}
          <button type="button" className="btn btn-hot" onClick={signIn} disabled={busy || !state.configured}>
            {busy ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        </div>
      </main>
    );
  }

  const name = displayNameFromUser(state.user) || t("auth.account");
  const avatar = avatarUrlFromUser(state.user);
  const roleText = !state.roleReady
    ? t("profile.roleLoading")
    : state.role
      ? roleLabel(state.role)
      : t("profile.roleUnknown");

  return (
    <main className="wrap detail-end">
      <div className="profile-card">
        <p className="lbl">{t("profile.kicker")}</p>
        <div className="profile-head">
          {avatar ? (
            // Plain <img>: a remote Google avatar, loaded without a referrer.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="profile-avatar" src={avatar} alt="" width={72} height={72} referrerPolicy="no-referrer" />
          ) : (
            <span className="profile-avatar profile-avatar-fallback" aria-hidden="true">
              {initialsFromName(name)}
            </span>
          )}
          <div>
            <h1 className="profile-title">{name}</h1>
            <p className="profile-email">{state.user.email ?? t("profile.emailMissing")}</p>
            <span className={`badge profile-role${state.role ? ` role-${state.role}` : ""}`}>{roleText}</span>
          </div>
        </div>
        <dl className="profile-facts">
          <div>
            <dt>{t("profile.email")}</dt>
            <dd>{state.user.email ?? t("profile.emailMissing")}</dd>
          </div>
          <div>
            <dt>{t("profile.role")}</dt>
            <dd>{roleText}</dd>
          </div>
        </dl>
        <button type="button" className="btn btn-hot" onClick={signOut} disabled={busy}>
          {t("auth.signOut")}
        </button>
      </div>
    </main>
  );
}

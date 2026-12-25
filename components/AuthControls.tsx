"use client";

import type { User } from "@supabase/supabase-js";
import { avatarUrlFromUser, displayNameFromUser, initialsFromName } from "@/lib/auth";
import { useActiveRole } from "./ActiveRoleProvider";
import { useI18n } from "./I18nProvider";
import { RoleSwitcherNav } from "./RoleSwitcherNav";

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
  const { status, configured, user, signIn, signOut, authBusy } = useActiveRole();

  const className = variant === "menu" ? "nav-auth nav-auth-menu" : "nav-auth nav-auth-bar";

  if (status === "loading") {
    return <div className={className} aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className={className}>
        <button
          type="button"
          className="nav-auth-btn"
          onClick={() => void signIn("/profil")}
          disabled={authBusy || !configured}
        >
          {authBusy ? t("auth.signingIn") : variant === "bar" ? t("auth.signInShort") : t("auth.signIn")}
        </button>
      </div>
    );
  }

  const name = displayNameFromUser(user) || t("auth.account");

  return (
    <div className={className}>
      {variant === "bar" ? <RoleSwitcherNav onNavigate={onNavigate} /> : null}
      <a className="nav-user" href="/profil" onClick={onNavigate}>
        <Avatar user={user} name={name} />
        <span className="nav-user-name">{name}</span>
      </a>
      <button
        type="button"
        className="nav-auth-out"
        onClick={() => {
          onNavigate?.();
          void signOut(true);
        }}
        disabled={authBusy}
      >
        {t("auth.signOut")}
      </button>
    </div>
  );
}

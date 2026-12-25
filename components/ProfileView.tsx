"use client";

import { useEffect, useState } from "react";
import { avatarUrlFromUser, displayNameFromUser, initialsFromName } from "@/lib/auth";
import { getRoleMeta, roleLabel } from "@/lib/roles";
import { useActiveRole } from "./ActiveRoleProvider";
import { useI18n } from "./I18nProvider";
import { RoleSwitcherCards } from "./RoleSwitcherCards";

export function ProfileView() {
  const { t } = useI18n();
  const {
    status,
    configured,
    user,
    primaryRole,
    activeRole,
    roleReady,
    signIn,
    signOut,
    authBusy,
  } = useActiveRole();
  const [signInFailed, setSignInFailed] = useState(false);

  useEffect(() => {
    // Read ?masuk=gagal here so the page itself stays static.
    setSignInFailed(new URLSearchParams(window.location.search).get("masuk") === "gagal");
  }, []);

  if (status === "loading") {
    return (
      <main className="wrap detail-end">
        <div className="profile-card">
          <p className="profile-muted">{t("auth.loading")}</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="wrap detail-end">
        <div className="profile-card profile-card-signin">
          <p className="lbl">{t("profile.kicker")}</p>
          <h1 className="profile-title">{t("profile.title")}</h1>
          <p>{t("profile.lead")}</p>
          {signInFailed ? <p className="profile-error">{t("auth.error")}</p> : null}
          {!configured ? <p className="profile-muted">{t("auth.unconfigured")}</p> : null}
          <button
            type="button"
            className="btn btn-hot"
            onClick={() => void signIn("/profil")}
            disabled={authBusy || !configured}
          >
            {authBusy ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        </div>
      </main>
    );
  }

  const name = displayNameFromUser(user) || t("auth.account");
  const avatar = avatarUrlFromUser(user);
  const activeMeta = getRoleMeta(activeRole);
  const primaryText = !roleReady
    ? t("profile.roleLoading")
    : primaryRole
      ? roleLabel(primaryRole)
      : t("profile.roleUnknown");

  return (
    <main className="wrap detail-end">
      <div className="max-w-[960px] mx-auto">
        <div className="profile-card" style={{ maxWidth: "none" }}>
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
            <div className="min-w-0">
              <h1 className="profile-title">{name}</h1>
              <p className="profile-email">{user.email ?? t("profile.emailMissing")}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge profile-role${primaryRole ? ` role-${primaryRole}` : ""}`}>
                  {primaryText}
                </span>
                {roleReady ? (
                  <span
                    className="badge"
                    style={{
                      backgroundColor: activeMeta.tintBg,
                      color: activeMeta.color,
                      border: `1px solid ${activeMeta.tintBorder}`,
                    }}
                  >
                    Active: {activeMeta.label}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <dl className="profile-facts">
            <div>
              <dt>{t("profile.email")}</dt>
              <dd>{user.email ?? t("profile.emailMissing")}</dd>
            </div>
            <div>
              <dt>{t("profile.role")}</dt>
              <dd>{primaryText}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="btn btn-hot"
            onClick={() => void signOut(false)}
            disabled={authBusy}
          >
            {t("auth.signOut")}
          </button>
        </div>

        <RoleSwitcherCards />
      </div>
    </main>
  );
}

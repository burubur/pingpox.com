"use client";

import type { AppRole } from "@/lib/roles";
import { useActiveRole } from "./ActiveRoleProvider";
import { useI18n } from "./I18nProvider";

export function RoleGate({
  anyOf,
  children,
}: {
  anyOf: readonly AppRole[];
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const { status, user, roleReady, hasAccess, signIn, authBusy, configured } = useActiveRole();

  if (status === "loading" || (user && !roleReady)) {
    return (
      <main className="wrap detail-end">
        <p className="profile-muted">{t("auth.loading")}</p>
      </main>
    );
  }

  const allowed = Boolean(user) && anyOf.some((role) => hasAccess(role));
  if (allowed) return <>{children}</>;

  return (
    <main className="wrap detail-end">
      <div className="profile-card profile-card-signin">
        <p className="lbl">{t("gate.kicker")}</p>
        <h1 className="profile-title">{t("gate.title")}</h1>
        <p>{user ? t("gate.needRole") : t("gate.needSignIn")}</p>
        {user ? (
          <a className="btn btn-hot" href="/profil">
            {t("gate.openProfile")}
          </a>
        ) : (
          <button
            type="button"
            className="btn btn-hot"
            onClick={() => void signIn("/kelola")}
            disabled={authBusy || !configured}
          >
            {authBusy ? t("auth.signingIn") : t("auth.signIn")}
          </button>
        )}
      </div>
    </main>
  );
}

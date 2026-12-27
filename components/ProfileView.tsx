"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { avatarUrlFromUser, displayNameFromUser, initialsFromName } from "@/lib/auth";
import {
  isPasswordRecoveryLocation,
  parseAuthCallbackError,
  type AuthCallbackError,
} from "@/lib/auth-errors";
import {
  extraHeldTabs,
  heldAccountRoles,
  latestApplicationForRole,
  parseRoleApplication,
  type ApplicationDraft,
  type ApplyableRole,
  type RoleApplication,
  APPLYABLE_ROLES,
} from "@/lib/role-applications";
import { getRoleMeta, roleApplyHintKey, roleSummaryKey, type AppRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { clearPasswordRecoveryCookie } from "@/lib/supabase/recovery-cookie";
import { useActiveRole } from "./ActiveRoleProvider";
import { AuthPanel, SetNewPasswordForm } from "./AuthPanel";
import { useI18n } from "./I18nProvider";
import { RoleApplyModal } from "./RoleApplyModal";
import { SuperuserReviewPanel } from "./SuperuserReviewPanel";

type ProfileTab = "account" | AppRole;

const TOOLS: Record<Exclude<AppRole, "normal_user" | "guest">, { href: string; labelKey: "profile.toolManage" | "profile.toolPoster" | "profile.toolCourts" | "profile.toolCourses" }[]> = {
  superuser: [
    { href: "/kelola", labelKey: "profile.toolManage" },
    { href: "/poster", labelKey: "profile.toolPoster" },
    { href: "/kursus", labelKey: "profile.toolCourses" },
  ],
  event_organizer: [
    { href: "/kelola", labelKey: "profile.toolManage" },
    { href: "/meja", labelKey: "profile.toolCourts" },
    { href: "/poster", labelKey: "profile.toolPoster" },
  ],
  trainer: [{ href: "/kursus", labelKey: "profile.toolCourses" }],
  trainee: [{ href: "/kursus", labelKey: "profile.toolCourses" }],
};

export function ProfileView({ recoveryUserId = "" }: { recoveryUserId?: string }) {
  const { t } = useI18n();
  const {
    status,
    configured,
    user,
    heldRoles,
    clubName,
    roleReady,
    isSuperuser,
    refreshAccount,
    signOut,
    authBusy,
    passwordRecovery,
    clearPasswordRecovery,
  } = useActiveRole();
  const [signInFailed, setSignInFailed] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const [authError, setAuthError] = useState<AuthCallbackError | null>(null);
  const [recoveryCookieUserId, setRecoveryCookieUserId] = useState(recoveryUserId);
  const [tab, setTab] = useState<ProfileTab>("account");
  const [applications, setApplications] = useState<RoleApplication[]>([]);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [accordionOpen, setAccordionOpen] = useState(false);
  const [applyRole, setApplyRole] = useState<ApplyableRole | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const approvalRefreshAttempts = useRef<Map<string, number>>(new Map());
  const approvalRefreshInFlight = useRef(false);
  const [approvalRetryTick, setApprovalRetryTick] = useState(0);

  useEffect(() => {
    approvalRefreshAttempts.current = new Map();
    approvalRefreshInFlight.current = false;
    setTab("account");
  }, [user?.id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSignInFailed(params.get("masuk") === "gagal");
    setResetRequested(isPasswordRecoveryLocation(window.location.search, window.location.hash));
    setAuthError(parseAuthCallbackError(params.get("auth_error")));
  }, []);

  const clearRecoveryAfterNormalAuth = useCallback(() => {
    setRecoveryCookieUserId("");
    clearPasswordRecovery();
  }, [clearPasswordRecovery]);

  const finishRecovery = useCallback(async () => {
    clearPasswordRecovery();
    setResetRequested(false);
    setRecoveryCookieUserId("");
    await clearPasswordRecoveryCookie();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("reset");
      url.searchParams.delete("type");
      url.searchParams.delete("masuk");
      url.searchParams.delete("auth_error");
      const search = url.searchParams.toString();
      window.history.replaceState(window.history.state, "", `${url.pathname}${search ? `?${search}` : ""}`);
    } catch {
      // Ignore URL rewrite failures; the in-memory recovery flag is already cleared.
    }
  }, [clearPasswordRecovery]);

  const loadApplications = useCallback(async () => {
    if (!user) {
      setApplications([]);
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    const { data, error } = await supabase
      .from("role_applications")
      .select(
        "id, user_id, requested_role, club_name, note, public_contact, status, reviewed_by, reviewed_at, review_note, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (error) {
      setAppsError(error.message || t("apply.loadError"));
      return;
    }
    setAppsError(null);
    const next = (data ?? []).map(parseRoleApplication).filter((row): row is RoleApplication => row !== null);
    setApplications(next);
    const missingApproved = next.filter(
      (row) =>
        row.status === "approved" &&
        !heldRoles.includes(row.requested_role) &&
        (approvalRefreshAttempts.current.get(row.id) ?? 0) < 3,
    );
    if (missingApproved.length === 0 || approvalRefreshInFlight.current) return;
    approvalRefreshInFlight.current = true;
    for (const row of missingApproved) {
      approvalRefreshAttempts.current.set(row.id, (approvalRefreshAttempts.current.get(row.id) ?? 0) + 1);
    }
    void refreshAccount().then((ok) => {
      approvalRefreshInFlight.current = false;
      if (ok) {
        for (const row of missingApproved) approvalRefreshAttempts.current.set(row.id, 3);
        return;
      }
      setApprovalRetryTick((tick) => tick + 1);
    });
  }, [heldRoles, refreshAccount, t, user]);

  useEffect(() => {
    void loadApplications();
  }, [approvalRetryTick, loadApplications]);

  const chips = useMemo(
    () => heldAccountRoles(heldRoles, isSuperuser),
    [heldRoles, isSuperuser],
  );
  const extraTabs = useMemo(
    () => extraHeldTabs(heldRoles, isSuperuser),
    [heldRoles, isSuperuser],
  );

  useEffect(() => {
    if (!roleReady) return;
    if (tab !== "account" && !extraTabs.includes(tab)) setTab("account");
  }, [extraTabs, roleReady, tab]);

  const activeTab: ProfileTab =
    tab !== "account" && roleReady && extraTabs.includes(tab) ? tab : "account";

  const unheldApplyRoles = useMemo(() => {
    if (!roleReady || isSuperuser) return [] as ApplyableRole[];
    return APPLYABLE_ROLES.filter((role) => !heldRoles.includes(role));
  }, [heldRoles, isSuperuser, roleReady]);

  const pendingCount = unheldApplyRoles.filter((role) => latestApplicationForRole(applications, role)?.status === "pending").length;
  const availableCount = unheldApplyRoles.filter((role) => latestApplicationForRole(applications, role)?.status !== "pending").length;

  const closeApplyModal = useCallback(() => {
    if (!applyBusy) setApplyRole(null);
  }, [applyBusy]);

  const submitApplication = async (draft: ApplicationDraft) => {
    const supabase = createClient();
    if (!supabase || !user || applyBusy) return;
    setApplyBusy(true);
    setApplyError(null);
    const payload = {
      user_id: user.id,
      requested_role: draft.requestedRole,
      club_name: draft.clubName.trim(),
      note: draft.note.trim(),
      public_contact:
        draft.requestedRole === "event_organizer" ? draft.publicContact.trim() || null : null,
      status: "pending",
    };
    const { data, error } = await supabase
      .from("role_applications")
      .insert(payload)
      .select(
        "id, user_id, requested_role, club_name, note, public_contact, status, reviewed_by, reviewed_at, review_note, created_at, updated_at",
      )
      .maybeSingle();
    setApplyBusy(false);
    if (error) {
      setApplyError(
        error.message.includes("role_already_held")
          ? t("apply.alreadyHeld")
          : error.code === "23505"
            ? t("apply.duplicate")
            : error.message || t("apply.submitError"),
      );
      return;
    }
    const parsed = parseRoleApplication(data);
    if (parsed) {
      setApplications((current) => [parsed, ...current.filter((row) => row.id !== parsed.id)]);
    } else {
      await loadApplications();
    }
    setApplyRole(null);
    setAccordionOpen(true);
  };

  if (status === "loading") {
    return (
      <main className="profil-page">
        <div className="wrap">
          <p className="text-sm text-slate-400">{t("auth.loading")}</p>
        </div>
      </main>
    );
  }

  const recoveryCookieActive = Boolean(user?.id) && recoveryCookieUserId === user?.id;
  const recoveryReady = Boolean(user) && (passwordRecovery || recoveryCookieActive);
  const showResetUi =
    recoveryReady || resetRequested || passwordRecovery || authError === "recovery_link_expired";

  if (showResetUi) {
    const resetBlocked = !recoveryReady;
    return (
      <main className="profil-page">
        <div className="wrap">
          <div className="mx-auto max-w-[520px] rounded-2xl border border-[#1E293B] bg-[#0F172A] p-6 text-slate-100">
            <p className="m-0 text-center text-[11px] font-bold uppercase tracking-widest text-[#F97316]">{t("profile.kicker")}</p>
            <h1 className="mt-2 mb-3 text-center text-3xl font-extrabold text-white">{t("auth.resetTitle")}</h1>
            {resetBlocked ? (
              <p className="text-center text-sm font-semibold text-red-300">
                {authError === "recovery_link_expired" ? t("auth.resetFailed") : t("auth.resetInvalid")}
              </p>
            ) : null}
            <SetNewPasswordForm configured={configured} recoveryReady={recoveryReady} onDone={finishRecovery} />
            {resetBlocked ? (
              <p className="mt-4 mb-0 text-center">
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-sm font-semibold text-[#F97316] cursor-pointer"
                  onClick={finishRecovery}
                >
                  {t("auth.backToSignIn")}
                </button>
              </p>
            ) : null}
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="profil-page">
        <div className="wrap">
          <div className="mx-auto max-w-[520px] rounded-2xl border border-[#1E293B] bg-[#0F172A] p-6 text-slate-100">
            <p className="m-0 text-center text-[11px] font-bold uppercase tracking-widest text-[#F97316]">{t("profile.kicker")}</p>
            <h1 className="mt-2 mb-3 text-center text-3xl font-extrabold text-white">{t("profile.title")}</h1>
            <p className="mt-0 mb-4 text-center text-sm text-slate-300">{t("profile.lead")}</p>
            <AuthPanel
              configured={configured}
              signInFailed={signInFailed}
              authError={authError}
              onAuthenticated={clearRecoveryAfterNormalAuth}
            />
          </div>
        </div>
      </main>
    );
  }

  const name = displayNameFromUser(user) || t("auth.account");
  const avatar = avatarUrlFromUser(user);

  return (
    <main className="profil-page">
      <div className="wrap">
        <div className="mx-auto max-w-[880px]">
          {authError === "link_expired_or_different_browser" ? (
            <p className="mb-4 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-200">
              {t("auth.errLinkExpired")}
            </p>
          ) : null}
          <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-5 sm:p-6 text-slate-100">
            <div className="flex items-start gap-4">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="h-[72px] w-[72px] rounded-full object-cover border border-[#334155] bg-[#0B1120]"
                  src={avatar}
                  alt=""
                  width={72}
                  height={72}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="inline-flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#F97316] text-xl font-extrabold text-[#0B1120]">
                  {initialsFromName(name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[11px] font-bold uppercase tracking-widest text-[#F97316]">{t("profile.kicker")}</p>
                <h1 className="m-0 mt-1 text-3xl font-extrabold leading-none text-white">{name}</h1>
                {clubName ? <p className="m-0 mt-2 text-sm text-slate-300">{clubName}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!roleReady ? (
                    <span className="text-xs text-slate-400">{t("profile.roleLoading")}</span>
                  ) : (
                    chips.map((role) => {
                      const meta = getRoleMeta(role);
                      return (
                        <span
                          key={role}
                          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: meta.tintBg,
                            color: meta.color,
                            borderColor: meta.tintBorder,
                          }}
                        >
                          {meta.label}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </section>

          {extraTabs.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={t("profile.tabsAria")}>
              <TabButton
                active={activeTab === "account"}
                onClick={() => setTab("account")}
                label={t("profile.tabAccount")}
              />
              {extraTabs.map((role) => (
                <TabButton
                  key={role}
                  active={activeTab === role}
                  onClick={() => setTab(role)}
                  label={getRoleMeta(role).label}
                />
              ))}
            </div>
          ) : null}

          <section className="mt-4 rounded-2xl border border-[#1E293B] bg-[#0F172A] p-5 sm:p-6 text-slate-100">
            {activeTab === "account" ? (
              <div>
                <h2 className="m-0 text-base font-bold text-white">{t("profile.tabAccount")}</h2>
                <dl className="mt-4 grid gap-3">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t("profile.email")}</dt>
                    <dd className="m-0 mt-1 text-sm font-semibold text-slate-100">{user.email ?? t("profile.emailMissing")}</dd>
                  </div>
                  {clubName ? (
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t("profile.club")}</dt>
                      <dd className="m-0 mt-1 text-sm font-semibold text-slate-100">{clubName}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className="mt-4 mb-0 text-sm text-slate-400">{t("profile.activityLead")}</p>
                <button
                  type="button"
                  className="mt-5 min-h-[42px] rounded-xl border border-[#334155] bg-[#0B1120] px-4 py-2 text-sm font-bold text-slate-100 cursor-pointer"
                  onClick={() => void signOut(false)}
                  disabled={authBusy}
                >
                  {t("auth.signOut")}
                </button>
              </div>
            ) : activeTab === "superuser" ? (
              <SuperuserReviewPanel
                onReviewed={() => {
                  void refreshAccount();
                }}
              />
            ) : (
              <RoleTools tab={activeTab} />
            )}
          </section>

          {unheldApplyRoles.length > 0 ? (
            <section className="mt-4 rounded-2xl border border-[#1E293B] bg-[#0F172A] text-slate-100">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 border-0 bg-transparent px-5 py-4 text-left cursor-pointer"
                aria-expanded={accordionOpen}
                onClick={() => setAccordionOpen((open) => !open)}
              >
                <span className="text-sm font-semibold text-slate-200">
                  {t("apply.accordion")}
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  {pendingCount > 0
                    ? t("apply.pendingCount", { n: pendingCount })
                    : t("apply.availableCount", { n: availableCount })}
                </span>
              </button>
              {accordionOpen ? (
                <ul className="m-0 list-none border-t border-[#1E293B] p-0">
                  {unheldApplyRoles.map((role) => {
                    const meta = getRoleMeta(role);
                    const latest = latestApplicationForRole(applications, role);
                    const pending = latest?.status === "pending";
                    const rejected = latest?.status === "rejected";
                    return (
                      <li
                        key={role}
                        className="flex flex-col gap-2 border-b border-[#1E293B] px-5 py-3 last:border-b-0 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span
                            className="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: meta.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="m-0 text-sm font-semibold text-white">{meta.label}</p>
                            <p className="m-0 text-xs text-slate-400">{t(roleApplyHintKey(role))}</p>
                            {rejected ? (
                              <p className="m-0 mt-1 text-xs font-semibold text-amber-300">
                                {t("apply.rejected")}
                                {latest?.review_note ? ` · ${latest.review_note}` : ""}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        {pending ? (
                          <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                            {t("apply.pending")}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="min-h-[36px] shrink-0 rounded-lg border-0 bg-[#F97316] px-3 py-1.5 text-xs font-bold text-[#0B1120] cursor-pointer"
                            onClick={() => {
                              setApplyError(null);
                              setApplyRole(role);
                            }}
                          >
                            {rejected ? t("apply.reapply") : t("apply.cta")}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {appsError ? (
                <p className="m-0 border-t border-[#1E293B] px-5 py-3 text-xs text-red-300">{appsError}</p>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>

      {applyRole ? (
        <RoleApplyModal
          role={applyRole}
          defaultClub={clubName ?? ""}
          busy={applyBusy}
          error={applyError}
          onClose={closeApplyModal}
          onSubmit={submitApplication}
        />
      ) : null}
    </main>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer ${
        active
          ? "border-[#F97316] bg-[#F97316] text-[#0B1120]"
          : "border-[#334155] bg-[#0F172A] text-slate-200"
      }`}
    >
      {label}
    </button>
  );
}

function RoleTools({ tab }: { tab: AppRole }) {
  const { t } = useI18n();
  if (tab === "normal_user" || tab === "guest") return null;
  const meta = getRoleMeta(tab);
  const tools = TOOLS[tab];
  return (
    <div>
      <h2 className="m-0 text-base font-bold text-white">{meta.label}</h2>
      <p className="mt-2 mb-4 text-sm text-slate-400">{t(roleSummaryKey(tab))}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {tools.map((tool) => (
          <li key={tool.href}>
            <a
              href={tool.href}
              className="flex items-center justify-between rounded-xl border border-[#334155] bg-[#0B1120] px-4 py-3 text-sm font-semibold text-slate-100 no-underline hover:border-[#F97316]"
            >
              <span>{t(tool.labelKey)}</span>
              <span aria-hidden="true">→</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

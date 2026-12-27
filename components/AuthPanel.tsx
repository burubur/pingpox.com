"use client";

import { useId, useState } from "react";
import {
  MIN_PASSWORD_LENGTH,
  authCallbackUrl,
  authErrorKey,
  isValidEmail,
} from "@/lib/auth-errors";
import { createClient } from "@/lib/supabase/client";
import { useActiveRole } from "./ActiveRoleProvider";
import { useI18n } from "./I18nProvider";

type AuthMode = "signin" | "signup" | "forgot";

const fieldClass =
  "rounded-xl border border-[#334155] bg-[#0B1120] px-3 py-2.5 text-sm text-white outline-none focus:border-[#F97316]";
const primaryBtnClass =
  "min-h-[44px] w-full rounded-xl border-0 bg-[#F97316] px-4 py-2.5 text-sm font-bold text-[#0B1120] cursor-pointer disabled:opacity-60";
const ghostBtnClass =
  "border-0 bg-transparent p-0 text-sm font-semibold text-[#F97316] cursor-pointer underline-offset-2 hover:underline";

export function AuthPanel({
  configured,
  signInFailed,
  authError,
  onAuthenticated,
}: {
  configured: boolean;
  signInFailed: boolean;
  authError?: "link_expired_or_different_browser" | "recovery_link_expired" | null;
  onAuthenticated?: () => void;
}) {
  const { t } = useI18n();
  const { signIn, authBusy } = useActiveRole();
  const emailId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const nameId = useId();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const locked = busy || authBusy;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
    setPassword("");
    setConfirm("");
  };

  const validateEmail = (): string | null => {
    if (!email.trim()) return t("auth.errEmailRequired");
    if (!isValidEmail(email)) return t("auth.errEmailInvalid");
    return null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locked) return;
    setError(null);
    setInfo(null);

    if (!configured) {
      setError(t("auth.unconfigured"));
      return;
    }

    const emailError = validateEmail();
    if (emailError) {
      setError(emailError);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError(t("auth.unconfigured"));
      return;
    }

    const origin = window.location.origin;
    setBusy(true);

    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: authCallbackUrl(origin, "/profil", "recovery"),
        });
        if (resetError) {
          setError(t(authErrorKey(resetError)));
          return;
        }
        setInfo(t("auth.resetSent"));
        return;
      }

      if (!password) {
        setError(t("auth.errPasswordRequired"));
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        setError(t("auth.errWeakPassword"));
        return;
      }

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(t(authErrorKey(signInError)));
          return;
        }
        void fetch("/auth/recovery", { method: "POST" }).catch(() => {
          // A leftover recovery cookie must not survive a normal password sign-in.
        });
        onAuthenticated?.();
        return;
      }

      if (password !== confirm) {
        setError(t("auth.errPasswordMismatch"));
        return;
      }

      const fullName = displayName.trim();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: authCallbackUrl(origin, "/profil"),
          data: fullName ? { full_name: fullName } : undefined,
        },
      });
      if (signUpError) {
        setError(t(authErrorKey(signUpError)));
        return;
      }
      if (data.session) {
        void fetch("/auth/recovery", { method: "POST" }).catch(() => {
          // A leftover recovery cookie must not survive a normal sign-up session.
        });
        onAuthenticated?.();
        setInfo(t("auth.signUpReady"));
        return;
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError(t("auth.errEmailTaken"));
        return;
      }
      setInfo(t("auth.signUpConfirm"));
    } catch {
      setError(t("auth.errGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-left">
      {signInFailed ? <p className="mt-0 mb-3 text-center text-sm font-semibold text-red-300">{t("auth.error")}</p> : null}
      {authError === "link_expired_or_different_browser" ? (
        <p className="mt-0 mb-3 text-center text-sm font-semibold text-red-300">{t("auth.errLinkExpired")}</p>
      ) : null}
      {authError === "recovery_link_expired" ? (
        <p className="mt-0 mb-3 text-center text-sm font-semibold text-red-300">{t("auth.resetFailed")}</p>
      ) : null}
      {!configured ? <p className="mt-0 mb-3 text-center text-sm text-slate-400">{t("auth.unconfigured")}</p> : null}

      <button
        type="button"
        className={primaryBtnClass}
        onClick={() => void signIn("/profil")}
        disabled={locked || !configured}
      >
        {authBusy ? t("auth.signingIn") : t("auth.signIn")}
      </button>

      <div className="my-4 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-[#334155]" />
        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{t("auth.orEmail")}</span>
        <span className="h-px flex-1 bg-[#334155]" />
      </div>

      {mode !== "forgot" ? (
        <div className="mb-4 flex gap-2" role="tablist" aria-label={t("auth.tabsAria")}>
          <ModeTab active={mode === "signin"} onClick={() => switchMode("signin")} label={t("auth.tabSignIn")} />
          <ModeTab active={mode === "signup"} onClick={() => switchMode("signup")} label={t("auth.tabSignUp")} />
        </div>
      ) : (
        <p className="mt-0 mb-3 text-sm text-slate-300">{t("auth.forgotLead")}</p>
      )}

      <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
        {mode === "signup" ? (
          <label className="flex flex-col gap-1.5" htmlFor={nameId}>
            <span className="text-sm font-semibold text-slate-200">{t("auth.displayName")}</span>
            <input
              id={nameId}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              autoComplete="name"
              className={fieldClass}
              disabled={locked}
            />
          </label>
        ) : null}

        <label className="flex flex-col gap-1.5" htmlFor={emailId}>
          <span className="text-sm font-semibold text-slate-200">{t("auth.email")}</span>
          <input
            id={emailId}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete={mode === "signin" ? "username" : "email"}
            inputMode="email"
            required
            className={fieldClass}
            disabled={locked}
          />
        </label>

        {mode !== "forgot" ? (
          <label className="flex flex-col gap-1.5" htmlFor={passwordId}>
            <span className="text-sm font-semibold text-slate-200">{t("auth.password")}</span>
            <input
              id={passwordId}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={MIN_PASSWORD_LENGTH}
              required
              className={fieldClass}
              disabled={locked}
            />
          </label>
        ) : null}

        {mode === "signup" ? (
          <label className="flex flex-col gap-1.5" htmlFor={confirmId}>
            <span className="text-sm font-semibold text-slate-200">{t("auth.passwordConfirm")}</span>
            <input
              id={confirmId}
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
              className={fieldClass}
              disabled={locked}
            />
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="m-0 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        ) : null}
        {info ? (
          <p role="status" className="m-0 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {info}
          </p>
        ) : null}

        <button type="submit" className={primaryBtnClass} disabled={locked || !configured}>
          {busy
            ? t("auth.working")
            : mode === "signup"
              ? t("auth.submitSignUp")
              : mode === "forgot"
                ? t("auth.submitForgot")
                : t("auth.submitSignIn")}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {mode === "signin" ? (
          <button type="button" className={ghostBtnClass} onClick={() => switchMode("forgot")} disabled={busy}>
            {t("auth.forgot")}
          </button>
        ) : (
          <button type="button" className={ghostBtnClass} onClick={() => switchMode("signin")} disabled={busy}>
            {t("auth.backToSignIn")}
          </button>
        )}
      </div>
    </div>
  );
}

function ModeTab({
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
      className={`flex-1 rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer ${
        active ? "border-[#F97316] bg-[#F97316] text-[#0B1120]" : "border-[#334155] bg-[#0B1120] text-slate-200"
      }`}
    >
      {label}
    </button>
  );
}

export function SetNewPasswordForm({
  configured,
  recoveryReady,
  onDone,
}: {
  configured: boolean;
  recoveryReady: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const passwordId = useId();
  const confirmId = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (!configured) {
      setError(t("auth.unconfigured"));
      return;
    }
    if (!recoveryReady) {
      setError(t("auth.resetNeedSession"));
      return;
    }
    if (!password) {
      setError(t("auth.errPasswordRequired"));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t("auth.errWeakPassword"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.errPasswordMismatch"));
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError(t("auth.unconfigured"));
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(t(authErrorKey(updateError)));
        return;
      }
      setDone(true);
      try {
        await fetch("/auth/recovery", { method: "POST" });
      } catch {
        // The password is already updated; cookie expiry still ends the recovery window.
      }
      onDone();
    } catch {
      setError(t("auth.errGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-left">
      <p className="mt-0 mb-4 text-sm text-slate-300">{t("auth.resetLead")}</p>
      {!configured ? <p className="mt-0 mb-3 text-sm text-slate-400">{t("auth.unconfigured")}</p> : null}
      {!recoveryReady ? <p className="mt-0 mb-3 text-sm font-semibold text-red-300">{t("auth.resetNeedSession")}</p> : null}

      <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
        <label className="flex flex-col gap-1.5" htmlFor={passwordId}>
          <span className="text-sm font-semibold text-slate-200">{t("auth.password")}</span>
          <input
            id={passwordId}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            className={fieldClass}
            disabled={busy || !configured || !recoveryReady}
          />
        </label>
        <label className="flex flex-col gap-1.5" htmlFor={confirmId}>
          <span className="text-sm font-semibold text-slate-200">{t("auth.passwordConfirm")}</span>
          <input
            id={confirmId}
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            className={fieldClass}
            disabled={busy || !configured || !recoveryReady}
          />
        </label>
        {error ? (
          <p role="alert" className="m-0 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        ) : null}
        {done ? (
          <p role="status" className="m-0 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {t("auth.resetDone")}
          </p>
        ) : null}
        <button type="submit" className={primaryBtnClass} disabled={busy || !configured || !recoveryReady}>
          {busy ? t("auth.working") : t("auth.resetSubmit")}
        </button>
      </form>
    </div>
  );
}

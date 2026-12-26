"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  validateApplicationDraft,
  type ApplicationDraft,
  type ApplicationFieldErrors,
  type ApplyableRole,
} from "@/lib/role-applications";
import { getRoleMeta } from "@/lib/roles";
import { useI18n } from "./I18nProvider";

export function RoleApplyModal({
  role,
  defaultClub,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  role: ApplyableRole;
  defaultClub: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: ApplicationDraft) => Promise<void>;
}) {
  const { t } = useI18n();
  const meta = getRoleMeta(role);
  const titleId = useId();
  const clubId = useId();
  const noteId = useId();
  const contactId = useId();
  const clubRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  const [clubName, setClubName] = useState(defaultClub);
  const [note, setNote] = useState("");
  const [publicContact, setPublicContact] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ApplicationFieldErrors>({});

  onCloseRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    clubRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft: ApplicationDraft = {
      requestedRole: role,
      clubName,
      note,
      publicContact,
    };
    const nextErrors = validateApplicationDraft(draft, {
      clubRequired: t("apply.errClubRequired"),
      clubLength: t("apply.errClubLength"),
      noteRequired: t("apply.errNoteRequired"),
      noteLength: t("apply.errNoteLength"),
      contactLength: t("apply.errContactLength"),
      contactPhone: t("apply.errContactPhone"),
    });
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    await onSubmit(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020617]/80 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full sm:max-w-[480px] rounded-t-2xl sm:rounded-2xl border border-[#334155] bg-[#0F172A] p-5 text-slate-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="m-0 text-[11px] font-bold uppercase tracking-widest text-slate-400">
              {t("apply.kicker")}
            </p>
            <h2 id={titleId} className="m-0 mt-1 text-xl font-bold text-white">
              {t("apply.title", { role: meta.label })}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-[#334155] bg-[#0B1120] px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {t("apply.close")}
          </button>
        </div>

        {role === "trainee" ? (
          <p className="m-0 mb-4 rounded-xl border border-[#334155] bg-[#0B1120] px-3 py-2 text-sm text-slate-300">
            {t("apply.traineeNote")}
          </p>
        ) : null}

        <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
          <label className="flex flex-col gap-1.5" htmlFor={clubId}>
            <span className="text-sm font-semibold text-slate-200">{t("apply.club")}</span>
            <input
              ref={clubRef}
              id={clubId}
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              maxLength={80}
              required
              autoComplete="organization"
              className="rounded-xl border border-[#334155] bg-[#0B1120] px-3 py-2.5 text-sm text-white outline-none focus:border-[#F97316]"
            />
            {fieldErrors.clubName ? (
              <span className="text-xs font-semibold text-red-300">{fieldErrors.clubName}</span>
            ) : null}
          </label>

          <label className="flex flex-col gap-1.5" htmlFor={noteId}>
            <span className="text-sm font-semibold text-slate-200">{t("apply.note")}</span>
            <textarea
              id={noteId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={800}
              required
              rows={4}
              className="rounded-xl border border-[#334155] bg-[#0B1120] px-3 py-2.5 text-sm text-white outline-none focus:border-[#F97316] resize-y min-h-[96px]"
            />
            {fieldErrors.note ? (
              <span className="text-xs font-semibold text-red-300">{fieldErrors.note}</span>
            ) : null}
          </label>

          {role === "event_organizer" ? (
            <label className="flex flex-col gap-1.5" htmlFor={contactId}>
              <span className="text-sm font-semibold text-slate-200">{t("apply.contact")}</span>
              <input
                id={contactId}
                value={publicContact}
                onChange={(e) => setPublicContact(e.target.value)}
                maxLength={120}
                className="rounded-xl border border-[#334155] bg-[#0B1120] px-3 py-2.5 text-sm text-white outline-none focus:border-[#F97316]"
              />
              {fieldErrors.publicContact ? (
                <span className="text-xs font-semibold text-red-300">{fieldErrors.publicContact}</span>
              ) : (
                <span className="text-xs text-slate-400">{t("apply.contactHint")}</span>
              )}
            </label>
          ) : null}

          {error ? (
            <p role="alert" className="m-0 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-1 min-h-[44px] rounded-xl border-0 bg-[#F97316] px-4 py-2.5 text-sm font-bold text-[#0B1120] cursor-pointer disabled:opacity-60"
          >
            {busy ? t("apply.submitting") : t("apply.submit")}
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { parseRoleApplication, type RoleApplication } from "@/lib/role-applications";
import { getRoleMeta } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "./I18nProvider";

interface ApplicantInfo {
  name: string;
  club: string | null;
}

export function SuperuserReviewPanel({ onReviewed }: { onReviewed?: () => void }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<RoleApplication[]>([]);
  const [people, setPeople] = useState<Record<string, ApplicantInfo>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const { data, error: queryError } = await supabase
      .from("role_applications")
      .select(
        "id, user_id, requested_role, club_name, note, public_contact, status, reviewed_by, reviewed_at, review_note, created_at, updated_at",
      )
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    if (queryError) {
      setError(queryError.message || t("review.loadError"));
      setRows([]);
      setLoading(false);
      return;
    }

    const parsed = (data ?? []).map(parseRoleApplication).filter((row): row is RoleApplication => row !== null);
    setRows(parsed);

    const ids = Array.from(new Set(parsed.map((row) => row.user_id)));
    if (ids.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, club_name")
        .in("id", ids);
      const next: Record<string, ApplicantInfo> = {};
      for (const profile of profiles ?? []) {
        if (typeof profile.id !== "string") continue;
        next[profile.id] = {
          name: typeof profile.full_name === "string" && profile.full_name.trim()
            ? profile.full_name.trim()
            : t("review.unknownApplicant"),
          club: typeof profile.club_name === "string" && profile.club_name.trim()
            ? profile.club_name.trim()
            : null,
        };
      }
      setPeople(next);
    } else {
      setPeople({});
    }
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = async (id: string, decision: "approved" | "rejected") => {
    const supabase = createClient();
    if (!supabase || busyId) return;
    setBusyId(id);
    setError(null);
    const { error: rpcError } = await supabase.rpc("review_role_application", {
      p_application_id: id,
      p_decision: decision,
      p_review_note: notes[id]?.trim() || null,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message || t("review.actionError"));
      return;
    }
    setRows((current) => current.filter((row) => row.id !== id));
    onReviewed?.();
  };

  return (
    <section aria-labelledby="review-heading" className="mt-1">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-heading" className="m-0 text-base font-bold text-white">
          {t("review.title")}
        </h2>
        <span className="text-xs text-slate-400">{t("review.lead")}</span>
      </div>

      {error ? (
        <p role="alert" className="mb-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="m-0 text-sm text-slate-400">{t("auth.loading")}</p>
      ) : rows.length === 0 ? (
        <p className="m-0 rounded-xl border border-[#1E293B] bg-[#0B1120] px-4 py-3 text-sm text-slate-400">
          {t("review.empty")}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((row) => {
            const meta = getRoleMeta(row.requested_role);
            const person = people[row.user_id];
            return (
              <li
                key={row.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B1120] p-4"
              >
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <strong className="text-sm text-white">{meta.label}</strong>
                  <span className="text-xs text-slate-400">
                    {person?.name ?? t("review.unknownApplicant")}
                    {row.club_name ? ` · ${row.club_name}` : ""}
                  </span>
                </div>
                <p className="m-0 text-sm text-slate-300">{row.note}</p>
                {row.public_contact ? (
                  <p className="m-0 mt-1 text-xs text-slate-400">
                    {t("review.contact")}: {row.public_contact}
                  </p>
                ) : null}
                <label className="mt-3 flex flex-col gap-1">
                  <span className="text-xs font-semibold text-slate-400">{t("review.note")}</span>
                  <input
                    value={notes[row.id] ?? ""}
                    onChange={(e) =>
                      setNotes((current) => ({ ...current, [row.id]: e.target.value }))
                    }
                    maxLength={400}
                    className="rounded-lg border border-[#334155] bg-[#0F172A] px-3 py-2 text-sm text-white outline-none focus:border-[#F97316]"
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void review(row.id, "approved")}
                    className="min-h-[38px] rounded-lg border-0 bg-[#F97316] px-3 py-2 text-xs font-bold text-[#0B1120] cursor-pointer disabled:opacity-60"
                  >
                    {t("review.approve")}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void review(row.id, "rejected")}
                    className="min-h-[38px] rounded-lg border border-[#334155] bg-[#0F172A] px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-60"
                  >
                    {t("review.reject")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

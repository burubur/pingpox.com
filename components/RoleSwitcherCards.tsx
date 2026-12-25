"use client";

import { getRoleMeta, ROLES } from "@/lib/roles";
import { useActiveRole } from "./ActiveRoleProvider";
import { CheckIcon, LockIcon, RoleIcon } from "./RoleIcon";

/**
 * /profil Role Control Center
 * - Active Mode Banner at top
 * - Mobile (< 640px): 1-column stacked cards (active pinned top, locked bottom)
 * - iPad (640px–1024px): 2-column card grid (3 rows)
 * - Desktop (> 1024px): 3-column card grid (2 rows showing all 6 roles at once)
 */
export function RoleSwitcherCards() {
  const {
    user,
    roleReady,
    activeRole,
    isSuperuser,
    switchingRole,
    error,
    canSwitchTo,
    switchRole,
  } = useActiveRole();

  if (!user) return null;

  const activeMeta = getRoleMeta(activeRole);
  const isPreviewing = isSuperuser && activeRole !== "superuser";

  return (
    <section
      id="role-control-center"
      aria-labelledby="role-control-heading"
      className="mt-6 rounded-[18px] border border-slate-800 bg-[#0B1120] p-5 sm:p-6 text-slate-100 shadow-xl"
    >
      {/* Active Mode Banner */}
      <div
        className="rounded-xl border bg-[#111A2E] p-4 mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        style={{ borderColor: activeMeta.tintBorder }}
      >
        <div className="flex items-start gap-3">
          <span
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
            style={{ backgroundColor: activeMeta.tintBg, color: activeMeta.color }}
          >
            <RoleIcon role={activeMeta.id} size={20} color={activeMeta.color} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Active Session Mode
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0B1120]"
                style={{ backgroundColor: activeMeta.color }}
              >
                <CheckIcon size={11} /> Active
              </span>
              {isPreviewing ? (
                <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-[#F97316]/15 text-[#F97316]">
                  SU Preview
                </span>
              ) : null}
            </div>
            <h2 id="role-control-heading" className="m-0 mt-1 text-xl font-bold text-white leading-tight">
              {roleReady ? activeMeta.label : "Loading role…"}
            </h2>
            <p className="m-0 mt-0.5 text-sm text-slate-300">{activeMeta.summary}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPreviewing ? (
            <button
              type="button"
              disabled={Boolean(switchingRole)}
              onClick={() => void switchRole("superuser")}
              className="rounded-lg border border-[#F97316]/50 bg-[#F97316]/15 px-3 py-2 text-xs font-bold text-[#F97316] hover:bg-[#F97316]/25 cursor-pointer transition-colors"
            >
              Return to Superuser
            </button>
          ) : null}
          {activeMeta.quickLink ? (
            <a
              href={activeMeta.quickLink.href}
              className="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:text-white no-underline transition-colors"
            >
              {activeMeta.quickLink.label} →
            </a>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200"
        >
          {error}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="m-0 text-sm font-bold uppercase tracking-wider text-slate-300">
          Role Control Center
        </h3>
        <span className="text-xs text-slate-400">
          {isSuperuser
            ? "Superuser can switch into any of the 6 roles"
            : "Switch between roles you hold, or apply for new ones"}
        </span>
      </div>

      {/* Responsive 6-Role Card Grid: Mobile 1-col | iPad 2-col | Desktop 3-col */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {ROLES.map((role) => {
          const isActive = role.id === activeRole;
          const unlocked = canSwitchTo(role.id);
          const isSwitching = switchingRole === role.id;

          // Mobile pins active card to top and locked cards to bottom; iPad/Desktop keep canonical 6-role grid order.
          const mobileOrder = isActive
            ? "order-first sm:order-none"
            : !unlocked
              ? "order-last sm:order-none"
              : "";

          return (
            <div
              key={role.id}
              className={`${mobileOrder} flex flex-col justify-between rounded-xl p-4 transition-colors ${
                isActive
                  ? "border-2 bg-[#131E35]"
                  : unlocked
                    ? "border border-slate-700/80 bg-[#0F172A] hover:border-slate-500"
                    : "border border-slate-800 bg-[#0D1424] opacity-75"
              }`}
              style={isActive ? { borderColor: role.color } : undefined}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <span
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg shrink-0"
                    style={{ backgroundColor: role.tintBg, color: role.color }}
                  >
                    <RoleIcon role={role.id} size={18} color={role.color} />
                  </span>
                  {isActive ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0B1120]"
                      style={{ backgroundColor: role.color }}
                    >
                      <CheckIcon size={11} /> Active
                    </span>
                  ) : unlocked ? (
                    <span className="inline-flex items-center rounded-full border border-slate-700 bg-[#0B1120] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                      {role.shortLabel}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-[#0B1120] px-2 py-0.5 text-[11px] font-semibold text-slate-400">
                      <LockIcon size={11} /> Locked
                    </span>
                  )}
                </div>

                <h4 className="m-0 text-base font-bold text-white leading-snug">{role.label}</h4>
                <p className="m-0 mt-1 text-xs leading-relaxed text-slate-400">{role.summary}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80">
                {isActive ? (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-default"
                    style={{
                      backgroundColor: role.tintBg,
                      borderColor: role.tintBorder,
                      color: role.color,
                    }}
                  >
                    <CheckIcon size={14} /> Active Role
                  </button>
                ) : unlocked ? (
                  <button
                    type="button"
                    disabled={Boolean(switchingRole)}
                    onClick={() => void switchRole(role.id)}
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 bg-[#17223B] px-3 py-2 text-xs font-bold text-white hover:bg-[#1E2C4D] hover:border-slate-400 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {isSwitching ? (
                      <>
                        <span className="h-3.5 w-3.5 rounded-full border-2 border-slate-400 border-t-white animate-spin" />
                        Switching…
                      </>
                    ) : (
                      `Switch to ${role.label}`
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Role application flow tracked in GitHub issue #97"
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-700 bg-transparent px-3 py-2 text-xs font-semibold text-slate-400 cursor-not-allowed"
                  >
                    <LockIcon size={13} />
                    <span>{role.lockedCta}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

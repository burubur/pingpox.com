"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getRoleMeta, ROLES, type AppRole } from "@/lib/roles";
import { useActiveRole } from "./ActiveRoleProvider";
import { CheckIcon, ChevronDownIcon, LockIcon, RoleIcon } from "./RoleIcon";

/** Subtle 2px top accent bar in the active role's color when in an elevated mode. */
export function RoleAccentBar() {
  const { user, roleReady, activeRole } = useActiveRole();
  if (!user || !roleReady) return null;
  const meta = getRoleMeta(activeRole);
  if (!meta.elevated) return null;
  return (
    <div
      className="w-full h-[2px]"
      style={{ backgroundColor: meta.color }}
      aria-hidden="true"
    />
  );
}

/** Floating toast feedback shown on any page when active_role switches. */
export function RoleSwitchToast() {
  const { toast, dismissToast } = useActiveRole();
  if (!toast) return null;
  const meta = getRoleMeta(toast.role);
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 right-4 z-50 flex items-center gap-2.5 rounded-xl border bg-[#0B1120] px-4 py-2.5 text-sm font-medium text-slate-100 shadow-2xl"
      style={{ borderColor: meta.tintBorder }}
    >
      <span
        className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.color }}
        aria-hidden="true"
      />
      <span>{toast.message}</span>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="ml-1 rounded px-1 text-slate-400 hover:text-white bg-transparent border-0 cursor-pointer"
      >
        ×
      </button>
    </div>
  );
}

/**
 * Top-nav Quick Switcher:
 * - Mobile (< 640px): compact role pill opening a thumb-friendly bottom sheet (48px rows)
 * - iPad & Desktop (>= 640px): persistent top-right Role Pill opening a 280px anchored popover
 */
export function RoleSwitcherNav({ onNavigate }: { onNavigate?: () => void }) {
  const {
    user,
    roleReady,
    activeRole,
    isSuperuser,
    switchingRole,
    canSwitchTo,
    switchRole,
  } = useActiveRole();

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const desktopBtnRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const popoverId = useId();
  const sheetId = useId();

  useEffect(() => {
    if (!popoverOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPopoverOpen(false);
        desktopBtnRef.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = menuItemsRef.current.filter((el): el is HTMLButtonElement => el !== null && !el.disabled);
        if (items.length === 0) return;
        e.preventDefault();
        const idx = items.indexOf(document.activeElement as HTMLButtonElement);
        const nextIdx =
          e.key === "ArrowDown"
            ? (idx + 1) % items.length
            : (idx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [popoverOpen]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  if (!user) return null;

  const activeMeta = getRoleMeta(activeRole);
  const isPreviewing = isSuperuser && activeRole !== "superuser";
  const switchableRoles = ROLES.filter((r) => canSwitchTo(r.id));
  const lockedRoles = ROLES.filter((r) => !canSwitchTo(r.id));

  const handleSelect = async (role: AppRole) => {
    if (role === activeRole) {
      setPopoverOpen(false);
      setSheetOpen(false);
      return;
    }
    const ok = await switchRole(role);
    if (ok) {
      setPopoverOpen(false);
      setSheetOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      {/* Mobile (< 640px) compact role pill */}
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        aria-controls={sheetId}
        aria-label={`Active role: ${activeMeta.label}. Switch role`}
        className="sm:hidden inline-flex items-center gap-1.5 rounded-full border bg-[#0B1120] px-2.5 py-1 text-xs font-semibold text-slate-100 cursor-pointer whitespace-nowrap min-h-[32px]"
        style={{ borderColor: activeMeta.tintBorder }}
      >
        <span
          className="inline-block h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: activeMeta.color }}
          aria-hidden="true"
        />
        <span>
          {!roleReady
            ? "…"
            : isPreviewing
              ? `SU → ${activeMeta.shortLabel}`
              : activeMeta.shortLabel}
        </span>
      </button>

      {/* iPad & Desktop (>= 640px) persistent Role Pill */}
      <button
        ref={desktopBtnRef}
        type="button"
        onClick={() => setPopoverOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={popoverOpen}
        aria-controls={popoverId}
        className="hidden sm:inline-flex items-center gap-2 rounded-full border bg-[#0B1120] px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-[#131C31] transition-colors cursor-pointer whitespace-nowrap min-h-[34px]"
        style={{ borderColor: activeMeta.tintBorder }}
      >
        <span
          className="inline-block h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: activeMeta.color }}
          aria-hidden="true"
        />
        {isPreviewing ? (
          <span className="inline-flex items-center gap-1">
            <span className="text-[#F97316] font-bold">SU</span>
            <span className="text-slate-400">→</span>
            <span>{activeMeta.label}</span>
          </span>
        ) : (
          <span>{roleReady ? activeMeta.label : "Loading…"}</span>
        )}
        <ChevronDownIcon size={13} className="text-slate-400" />
      </button>

      {/* iPad & Desktop Anchored Popover (280px) */}
      {popoverOpen ? (
        <div
          id={popoverId}
          role="menu"
          aria-label="Switch active role"
          className="hidden sm:block absolute right-0 top-[calc(100%+8px)] z-50 w-[280px] rounded-xl border border-slate-700/80 bg-[#0B1120] p-2 text-slate-100 shadow-2xl"
        >
          <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-800 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active Session Role
            </span>
            {isPreviewing ? (
              <span className="text-[10px] font-bold uppercase tracking-wider rounded-full px-2 py-0.5 bg-[#F97316]/15 text-[#F97316]">
                SU Preview
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-0.5">
            {switchableRoles.map((role, idx) => {
              const isActive = role.id === activeRole;
              const isSwitching = switchingRole === role.id;
              return (
                <button
                  key={role.id}
                  ref={(el) => {
                    menuItemsRef.current[idx] = el;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  disabled={Boolean(switchingRole)}
                  onClick={() => void handleSelect(role.id)}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors border-0 cursor-pointer ${
                    isActive
                      ? "bg-[#152038] text-white"
                      : "bg-transparent text-slate-200 hover:bg-[#131C31]"
                  }`}
                >
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
                    style={{ backgroundColor: role.tintBg, color: role.color }}
                  >
                    <RoleIcon role={role.id} size={15} color={role.color} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight truncate">{role.label}</span>
                    <span className="block text-[11px] text-slate-400 truncate">{role.summary}</span>
                  </span>
                  {isSwitching ? (
                    <span className="h-4 w-4 rounded-full border-2 border-slate-500 border-t-white animate-spin shrink-0" />
                  ) : isActive ? (
                    <span style={{ color: role.color }} className="shrink-0">
                      <CheckIcon size={15} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {lockedRoles.length > 0 ? (
            <>
              <div className="my-1.5 border-t border-slate-800" />
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Locked Roles
              </div>
              <div className="flex flex-col gap-0.5">
                {lockedRoles.map((role) => (
                  <a
                    key={role.id}
                    href="/profil#role-control-center"
                    onClick={() => {
                      setPopoverOpen(false);
                      onNavigate?.();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-400 hover:bg-[#131C31] hover:text-slate-200 no-underline opacity-80"
                  >
                    <LockIcon size={13} className="text-slate-500 shrink-0" />
                    <span className="flex-1 truncate">{role.label}</span>
                    {role.canApply ? (
                      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold border border-slate-700 text-slate-300">
                        Apply
                      </span>
                    ) : null}
                  </a>
                ))}
              </div>
            </>
          ) : null}

          <div className="mt-1.5 border-t border-slate-800 pt-1.5 flex items-center justify-between px-2">
            <a
              href="/profil#role-control-center"
              onClick={() => {
                setPopoverOpen(false);
                onNavigate?.();
              }}
              className="text-xs font-semibold text-slate-300 hover:text-white no-underline"
            >
              Role Control Center →
            </a>
            {activeMeta.quickLink ? (
              <a
                href={activeMeta.quickLink.href}
                onClick={() => {
                  setPopoverOpen(false);
                  onNavigate?.();
                }}
                className="text-xs font-semibold no-underline"
                style={{ color: activeMeta.color }}
              >
                {activeMeta.quickLink.label}
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Mobile (< 640px) Thumb-Friendly Bottom Sheet */}
      {sheetOpen ? (
        <div
          id={sheetId}
          role="dialog"
          aria-modal="true"
          aria-label="Switch active role"
          className="sm:hidden fixed inset-0 z-50 flex items-end bg-slate-950/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false);
          }}
        >
          <div className="w-full max-h-[82vh] overflow-y-auto rounded-t-2xl border-t border-slate-700/80 bg-[#0B1120] px-4 pt-3 pb-6 text-slate-100 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-600" aria-hidden="true" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="m-0 text-base font-bold text-white">Switch Active Role</h2>
                <p className="m-0 text-xs text-slate-400">
                  One active role per session{isPreviewing ? " · Superuser previewing" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close role switcher"
                className="rounded-lg border border-slate-700 bg-[#131C31] px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {switchableRoles.map((role) => {
                const isActive = role.id === activeRole;
                const isSwitching = switchingRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    disabled={Boolean(switchingRole)}
                    onClick={() => void handleSelect(role.id)}
                    className={`w-full min-h-[48px] flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left cursor-pointer transition-colors ${
                      isActive ? "bg-[#152038] text-white" : "bg-[#0F172A] border-slate-800 text-slate-200"
                    }`}
                    style={isActive ? { borderColor: role.color } : undefined}
                  >
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
                      style={{ backgroundColor: role.tintBg, color: role.color }}
                    >
                      <RoleIcon role={role.id} size={17} color={role.color} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-tight">{role.label}</span>
                      <span className="block text-xs text-slate-400 truncate">{role.summary}</span>
                    </span>
                    {isSwitching ? (
                      <span className="h-4 w-4 rounded-full border-2 border-slate-500 border-t-white animate-spin shrink-0" />
                    ) : isActive ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-[#0B1120] shrink-0"
                        style={{ backgroundColor: role.color }}
                      >
                        <CheckIcon size={12} /> Active
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {lockedRoles.length > 0 ? (
              <>
                <div className="my-3 border-t border-slate-800" />
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Locked Roles
                </div>
                <div className="flex flex-col gap-1.5">
                  {lockedRoles.map((role) => (
                    <a
                      key={role.id}
                      href="/profil#role-control-center"
                      onClick={() => {
                        setSheetOpen(false);
                        onNavigate?.();
                      }}
                      className="w-full min-h-[48px] flex items-center gap-3 rounded-xl border border-dashed border-slate-800 bg-[#0F172A] px-3 py-2.5 text-left text-slate-400 no-underline opacity-75"
                    >
                      <LockIcon size={16} className="text-slate-500 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-300 leading-tight">
                          {role.label}
                        </span>
                        <span className="block text-xs text-slate-500 truncate">{role.lockedCta}</span>
                      </span>
                      {role.canApply ? (
                        <span className="rounded-md border border-slate-700 px-2 py-1 text-xs font-semibold text-slate-300 shrink-0">
                          Apply
                        </span>
                      ) : null}
                    </a>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

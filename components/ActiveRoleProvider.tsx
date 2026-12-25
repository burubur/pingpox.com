"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getRoleMeta, isAppRole, type AppRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/supabase/redirect";

export interface RoleToast {
  role: AppRole;
  message: string;
}

interface ActiveRoleContextValue {
  status: "loading" | "ready";
  configured: boolean;
  user: User | null;
  primaryRole: AppRole | null;
  activeRole: AppRole;
  heldRoles: AppRole[];
  roleReady: boolean;
  isSuperuser: boolean;
  switchingRole: AppRole | null;
  toast: RoleToast | null;
  error: string | null;
  canSwitchTo: (role: AppRole) => boolean;
  switchRole: (role: AppRole) => Promise<boolean>;
  dismissToast: () => void;
  signIn: (nextPath?: string) => Promise<void>;
  signOut: (redirectToHome?: boolean) => Promise<void>;
  authBusy: boolean;
}

const ActiveRoleContext = createContext<ActiveRoleContextValue | null>(null);

export function ActiveRoleProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [user, setUser] = useState<User | null>(null);
  const [primaryRole, setPrimaryRole] = useState<AppRole | null>(null);
  const [activeRole, setActiveRole] = useState<AppRole>("guest");
  const [heldRoles, setHeldRoles] = useState<AppRole[]>([]);
  const [roleReady, setRoleReady] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<AppRole | null>(null);
  const [toast, setToast] = useState<RoleToast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearToastTimer = () => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
  };

  const showToast = useCallback((next: RoleToast) => {
    clearToastTimer();
    setToast(next);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, []);

  const resetAnon = useCallback(() => {
    setUser(null);
    setPrimaryRole(null);
    setActiveRole("guest");
    setHeldRoles([]);
    setRoleReady(true);
    setError(null);
    setStatus("ready");
  }, []);

  const loadRolesForUser = useCallback(async (u: User, cancelledRef: { current: boolean }) => {
    const supabase = createClient();
    if (!supabase) return;

    setUser(u);
    setStatus("ready");
    setRoleReady(false);
    setError(null);

    let nextPrimary: AppRole | null = null;
    let nextActive: AppRole = "normal_user";
    const heldSet = new Set<AppRole>(["normal_user"]);

    try {
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("role, active_role").eq("id", u.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.id),
      ]);

      if (!profileRes.error && profileRes.data) {
        if (isAppRole(profileRes.data.role)) {
          nextPrimary = profileRes.data.role;
          heldSet.add(profileRes.data.role);
        }
        if (isAppRole(profileRes.data.active_role)) {
          nextActive = profileRes.data.active_role;
        } else if (nextPrimary) {
          nextActive = nextPrimary;
        }
      }

      if (!rolesRes.error && Array.isArray(rolesRes.data)) {
        for (const row of rolesRes.data) {
          if (isAppRole(row.role)) heldSet.add(row.role);
        }
      }
    } catch {
      // Keep safe defaults on transient network error
    }

    if (cancelledRef.current) return;
    setPrimaryRole(nextPrimary);
    setActiveRole(nextActive);
    setHeldRoles(Array.from(heldSet));
    setRoleReady(true);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      resetAnon();
      return;
    }

    const cancelledRef = { current: false };

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelledRef.current) return;
        if (!data.user) {
          resetAnon();
        } else {
          void loadRolesForUser(data.user, cancelledRef);
        }
      })
      .catch(() => {
        if (!cancelledRef.current) resetAnon();
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelledRef.current) return;
      if (!session?.user) {
        resetAnon();
      } else {
        void loadRolesForUser(session.user, cancelledRef);
      }
    });

    return () => {
      cancelledRef.current = true;
      clearToastTimer();
      subscription.unsubscribe();
    };
  }, [loadRolesForUser, resetAnon]);

  const isSuperuser = useMemo(
    () => primaryRole === "superuser" || heldRoles.includes("superuser"),
    [primaryRole, heldRoles],
  );

  const canSwitchTo = useCallback(
    (role: AppRole): boolean => {
      if (!user) return role === "guest";
      if (isSuperuser) return true;
      if (role === "guest") return true;
      return heldRoles.includes(role);
    },
    [user, isSuperuser, heldRoles],
  );

  const switchRole = useCallback(
    async (role: AppRole): Promise<boolean> => {
      const supabase = createClient();
      if (!supabase || !user || switchingRole) return false;
      if (role === activeRole) return true;
      if (!canSwitchTo(role)) {
        setError("You do not hold this role yet.");
        return false;
      }

      setSwitchingRole(role);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc("switch_active_role", {
          p_role: role,
        });
        if (rpcError) {
          setError(rpcError.message || "Could not switch role. Please try again.");
          return false;
        }
        const confirmed: AppRole = isAppRole(data) ? data : role;
        setActiveRole(confirmed);
        showToast({
          role: confirmed,
          message: `Switched to ${getRoleMeta(confirmed).label} mode`,
        });
        return true;
      } catch {
        setError("Network error while switching role.");
        return false;
      } finally {
        setSwitchingRole(null);
      }
    },
    [user, switchingRole, activeRole, canSwitchTo, showToast],
  );

  const signIn = useCallback(
    async (nextPath = "/profil") => {
      const supabase = createClient();
      if (!supabase || authBusy) return;
      setAuthBusy(true);
      const next = safeNextPath(nextPath);
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (signInError) setAuthBusy(false);
    },
    [authBusy],
  );

  const signOut = useCallback(
    async (redirectToHome = false) => {
      const supabase = createClient();
      if (!supabase || authBusy) return;
      setAuthBusy(true);
      await supabase.auth.signOut({ scope: "local" });
      setAuthBusy(false);
      resetAnon();
      if (redirectToHome) {
        window.location.assign("/");
      }
    },
    [authBusy, resetAnon],
  );

  const value = useMemo<ActiveRoleContextValue>(
    () => ({
      status,
      configured,
      user,
      primaryRole,
      activeRole,
      heldRoles,
      roleReady,
      isSuperuser,
      switchingRole,
      toast,
      error,
      canSwitchTo,
      switchRole,
      dismissToast,
      signIn,
      signOut,
      authBusy,
    }),
    [
      status,
      configured,
      user,
      primaryRole,
      activeRole,
      heldRoles,
      roleReady,
      isSuperuser,
      switchingRole,
      toast,
      error,
      canSwitchTo,
      switchRole,
      dismissToast,
      signIn,
      signOut,
      authBusy,
    ],
  );

  return <ActiveRoleContext.Provider value={value}>{children}</ActiveRoleContext.Provider>;
}

export function useActiveRole(): ActiveRoleContextValue {
  const ctx = useContext(ActiveRoleContext);
  if (!ctx) {
    throw new Error("useActiveRole must be used within ActiveRoleProvider");
  }
  return ctx;
}

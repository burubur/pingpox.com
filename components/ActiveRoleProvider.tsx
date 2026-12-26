"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isAppRole, type AppRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/supabase/redirect";

interface ActiveRoleContextValue {
  status: "loading" | "ready";
  configured: boolean;
  user: User | null;
  primaryRole: AppRole | null;
  heldRoles: AppRole[];
  clubName: string | null;
  roleReady: boolean;
  isSuperuser: boolean;
  hasAccess: (role: AppRole) => boolean;
  refreshAccount: () => Promise<void>;
  signIn: (nextPath?: string) => Promise<void>;
  signOut: (redirectToHome?: boolean) => Promise<void>;
  authBusy: boolean;
}

interface RoleLoadOptions {
  cancelledRef?: { current: boolean };
  quiet?: boolean;
  epoch?: number;
}

const ActiveRoleContext = createContext<ActiveRoleContextValue | null>(null);

export function ActiveRoleProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [user, setUser] = useState<User | null>(null);
  const [primaryRole, setPrimaryRole] = useState<AppRole | null>(null);
  const [heldRoles, setHeldRoles] = useState<AppRole[]>([]);
  const [clubName, setClubName] = useState<string | null>(null);
  const [roleReady, setRoleReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const sessionEpochRef = useRef(0);
  const loadSeqRef = useRef(0);
  const loadedUserIdRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);

  const resetAnon = useCallback(() => {
    sessionEpochRef.current += 1;
    loadSeqRef.current += 1;
    loadedUserIdRef.current = null;
    userRef.current = null;
    setUser(null);
    setPrimaryRole(null);
    setHeldRoles([]);
    setClubName(null);
    setRoleReady(true);
    setStatus("ready");
  }, []);

  const loadRolesForUser = useCallback(async (u: User, options?: RoleLoadOptions) => {
    const supabase = createClient();
    if (!supabase) return;

    const epoch = options?.epoch ?? sessionEpochRef.current;
    if (options?.cancelledRef?.current || epoch !== sessionEpochRef.current) return;

    const seq = ++loadSeqRef.current;
    const quiet = options?.quiet === true;
    const sameUserLoaded = loadedUserIdRef.current === u.id;

    userRef.current = u;
    setUser(u);
    setStatus("ready");
    if (loadedUserIdRef.current && loadedUserIdRef.current !== u.id) {
      loadedUserIdRef.current = null;
      setPrimaryRole(null);
      setHeldRoles([]);
      setClubName(null);
      setRoleReady(false);
    } else if (!quiet && !sameUserLoaded) {
      setRoleReady(false);
    }

    let nextPrimary: AppRole | null = null;
    let nextClub: string | null = null;
    const heldSet = new Set<AppRole>(["normal_user"]);
    let failed = false;

    try {
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("role, club_name").eq("id", u.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.id),
      ]);

      if (profileRes.error || rolesRes.error) {
        failed = true;
      } else {
        if (profileRes.data) {
          if (isAppRole(profileRes.data.role)) {
            nextPrimary = profileRes.data.role;
            heldSet.add(profileRes.data.role);
          }
          if (typeof profileRes.data.club_name === "string" && profileRes.data.club_name.trim()) {
            nextClub = profileRes.data.club_name.trim();
          }
        }

        if (Array.isArray(rolesRes.data)) {
          for (const row of rolesRes.data) {
            if (isAppRole(row.role)) heldSet.add(row.role);
          }
        }
      }
    } catch {
      failed = true;
    }

    if (options?.cancelledRef?.current) return;
    if (epoch !== sessionEpochRef.current || seq !== loadSeqRef.current) return;

    if (failed) {
      if (loadedUserIdRef.current === u.id) {
        setRoleReady(true);
        return;
      }
      setPrimaryRole(null);
      setHeldRoles(["normal_user"]);
      setClubName(null);
      setRoleReady(true);
      return;
    }

    setPrimaryRole(nextPrimary);
    setHeldRoles(Array.from(heldSet));
    setClubName(nextClub);
    setRoleReady(true);
    loadedUserIdRef.current = u.id;
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      resetAnon();
      return;
    }

    const cancelledRef = { current: false };
    const epoch = sessionEpochRef.current;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelledRef.current || epoch !== sessionEpochRef.current) return;
        if (!data.user) {
          resetAnon();
        } else {
          void loadRolesForUser(data.user, { cancelledRef, epoch });
        }
      })
      .catch(() => {
        if (!cancelledRef.current && epoch === sessionEpochRef.current) resetAnon();
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelledRef.current) return;
      if (!session?.user) {
        resetAnon();
      } else {
        const quiet = loadedUserIdRef.current === session.user.id;
        void loadRolesForUser(session.user, {
          cancelledRef,
          quiet,
          epoch: sessionEpochRef.current,
        });
      }
    });

    const refreshIfVisible = () => {
      if (document.visibilityState !== "visible") return;
      const refreshEpoch = sessionEpochRef.current;
      void supabase.auth.getUser().then(({ data }) => {
        if (cancelledRef.current || refreshEpoch !== sessionEpochRef.current || !data.user) return;
        void loadRolesForUser(data.user, { cancelledRef, quiet: true, epoch: refreshEpoch });
      });
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);

    return () => {
      cancelledRef.current = true;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [loadRolesForUser, resetAnon]);

  const isSuperuser = useMemo(
    () => primaryRole === "superuser" || heldRoles.includes("superuser"),
    [primaryRole, heldRoles],
  );

  const hasAccess = useCallback(
    (role: AppRole): boolean => {
      if (!user) return role === "guest";
      if (isSuperuser) return true;
      if (role === "guest" || role === "normal_user") return true;
      return heldRoles.includes(role);
    },
    [user, isSuperuser, heldRoles],
  );

  const refreshAccount = useCallback(async () => {
    const current = userRef.current;
    if (!current) return;
    const epoch = sessionEpochRef.current;
    await loadRolesForUser(current, { quiet: true, epoch });
  }, [loadRolesForUser]);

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
      heldRoles,
      clubName,
      roleReady,
      isSuperuser,
      hasAccess,
      refreshAccount,
      signIn,
      signOut,
      authBusy,
    }),
    [
      status,
      configured,
      user,
      primaryRole,
      heldRoles,
      clubName,
      roleReady,
      isSuperuser,
      hasAccess,
      refreshAccount,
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

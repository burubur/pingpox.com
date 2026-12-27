"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isAppRole, type AppRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { clearPasswordRecoveryCookie } from "@/lib/supabase/recovery-cookie";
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
  refreshAccount: () => Promise<boolean>;
  signIn: (nextPath?: string) => Promise<void>;
  signOut: (redirectToHome?: boolean) => Promise<void>;
  authBusy: boolean;
  passwordRecovery: boolean;
  clearPasswordRecovery: () => void;
}

interface RoleLoadOptions {
  cancelledRef?: { current: boolean };
  quiet?: boolean;
  epoch?: number;
}

interface InFlightRoleLoad {
  seq: number;
  epoch: number;
  cancelledRef?: { current: boolean };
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
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const sessionEpochRef = useRef(0);
  const loadSeqRef = useRef(0);
  const committedSeqRef = useRef(0);
  const inFlightLoadsRef = useRef<InFlightRoleLoad[]>([]);
  const loadedUserIdRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);
  const primaryRoleRef = useRef<AppRole | null>(null);
  const heldRolesRef = useRef<AppRole[]>([]);
  const clubNameRef = useRef<string | null>(null);
  const sessionResolvingRef = useRef(false);

  const resetAnon = useCallback(() => {
    sessionEpochRef.current += 1;
    loadSeqRef.current += 1;
    committedSeqRef.current = 0;
    loadedUserIdRef.current = null;
    userRef.current = null;
    primaryRoleRef.current = null;
    heldRolesRef.current = [];
    clubNameRef.current = null;
    setUser(null);
    setPrimaryRole(null);
    setHeldRoles([]);
    setClubName(null);
    setRoleReady(true);
    setStatus("ready");
  }, []);

  const loadRolesForUser = useCallback(async (u: User, options?: RoleLoadOptions): Promise<boolean> => {
    const supabase = createClient();
    if (!supabase) return false;

    const epoch = options?.epoch ?? sessionEpochRef.current;
    if (options?.cancelledRef?.current || epoch !== sessionEpochRef.current) return false;

    const seq = ++loadSeqRef.current;
    const quiet = options?.quiet === true;
    const sameUserLoaded = loadedUserIdRef.current === u.id;

    userRef.current = u;
    setUser(u);
    setStatus("ready");
    if (loadedUserIdRef.current && loadedUserIdRef.current !== u.id) {
      loadedUserIdRef.current = null;
      committedSeqRef.current = 0;
      primaryRoleRef.current = null;
      heldRolesRef.current = [];
      clubNameRef.current = null;
      setPrimaryRole(null);
      setHeldRoles([]);
      setClubName(null);
      setRoleReady(false);
    } else if (!quiet && !sameUserLoaded) {
      setRoleReady(false);
    }

    inFlightLoadsRef.current.push({ seq, epoch, cancelledRef: options?.cancelledRef });
    let profileOk = false;
    let rolesOk = false;
    let nextPrimary: AppRole | null = null;
    let nextClub: string | null = null;
    const roleRows: AppRole[] = [];

    try {
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("role, club_name").eq("id", u.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.id),
      ]);

      if (!profileRes.error) {
        profileOk = true;
        if (profileRes.data) {
          if (isAppRole(profileRes.data.role)) nextPrimary = profileRes.data.role;
          if (typeof profileRes.data.club_name === "string" && profileRes.data.club_name.trim()) {
            nextClub = profileRes.data.club_name.trim();
          }
        }
      }

      if (!rolesRes.error && Array.isArray(rolesRes.data)) {
        rolesOk = true;
        for (const row of rolesRes.data) {
          if (isAppRole(row.role)) roleRows.push(row.role);
        }
      }
    } catch {
      profileOk = false;
      rolesOk = false;
    } finally {
      inFlightLoadsRef.current = inFlightLoadsRef.current.filter((load) => load.seq !== seq);
    }

    if (options?.cancelledRef?.current || epoch !== sessionEpochRef.current) {
      const current = userRef.current;
      const currentLoadRunning = inFlightLoadsRef.current.some(
        (load) => load.epoch === sessionEpochRef.current && !load.cancelledRef?.current,
      );
      if (
        current &&
        !sessionResolvingRef.current &&
        loadedUserIdRef.current !== current.id &&
        !currentLoadRunning
      ) {
        primaryRoleRef.current = null;
        heldRolesRef.current = ["normal_user"];
        clubNameRef.current = null;
        setPrimaryRole(null);
        setHeldRoles(["normal_user"]);
        setClubName(null);
        setRoleReady(true);
      }
      return false;
    }
    if (seq < committedSeqRef.current) return loadedUserIdRef.current === u.id && rolesOk;

    const loadedSameUser = loadedUserIdRef.current === u.id;
    if (!profileOk && !rolesOk) {
      const waitingForCurrentLoad = inFlightLoadsRef.current.some(
        (load) =>
          load.epoch === sessionEpochRef.current &&
          !load.cancelledRef?.current,
      );
      if (waitingForCurrentLoad) return false;
      if (loadedSameUser) {
        setRoleReady(true);
        return false;
      }
      primaryRoleRef.current = null;
      heldRolesRef.current = ["normal_user"];
      clubNameRef.current = null;
      setPrimaryRole(null);
      setHeldRoles(["normal_user"]);
      setClubName(null);
      setRoleReady(true);
      return false;
    }

    const heldSet = new Set<AppRole>(["normal_user"]);
    if (rolesOk) {
      for (const role of roleRows) heldSet.add(role);
    } else if (loadedSameUser) {
      for (const role of heldRolesRef.current) heldSet.add(role);
    }
    if (profileOk && nextPrimary) heldSet.add(nextPrimary);
    else if (!profileOk && loadedSameUser && primaryRoleRef.current) heldSet.add(primaryRoleRef.current);

    const committedPrimary = profileOk ? nextPrimary : primaryRoleRef.current;
    const committedClub = profileOk ? nextClub : clubNameRef.current;
    const committedHeld = Array.from(heldSet);
    primaryRoleRef.current = committedPrimary;
    heldRolesRef.current = committedHeld;
    clubNameRef.current = committedClub;
    setPrimaryRole(committedPrimary);
    setHeldRoles(committedHeld);
    setClubName(committedClub);
    setRoleReady(true);
    loadedUserIdRef.current = u.id;
    committedSeqRef.current = seq;
    return rolesOk;
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      resetAnon();
      return;
    }

    const cancelledRef = { current: false };
    const epoch = sessionEpochRef.current;
    sessionResolvingRef.current = true;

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
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelledRef.current) return;
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
      if (!session?.user) {
        setPasswordRecovery(false);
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
      sessionResolvingRef.current = false;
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
    if (!current) return false;
    const epoch = sessionEpochRef.current;
    return loadRolesForUser(current, { quiet: true, epoch });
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
      try {
        await clearPasswordRecoveryCookie();
      } catch {
        // Sign-out still finishes if the recovery cookie clear is offline.
      }
      setAuthBusy(false);
      resetAnon();
      setPasswordRecovery(false);
      if (redirectToHome) {
        window.location.assign("/");
      }
    },
    [authBusy, resetAnon],
  );

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecovery(false);
  }, []);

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
      passwordRecovery,
      clearPasswordRecovery,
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
      passwordRecovery,
      clearPasswordRecovery,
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

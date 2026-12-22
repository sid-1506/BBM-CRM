"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/toast";
import { indexAttendance, type Rules } from "./attendance";
import { isAdminRole, type PublicUser, type Scope } from "./types";

export interface AppState {
  scope: Scope;
  me: PublicUser;
  rules: Rules;
  isAdmin: boolean;
  isSuper: boolean;
  userName: (id?: string) => string;
  /** Runs a data action, shows a toast, and resolves true on success. */
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used inside the app shell");
  return c;
}

export function AppProvider({ scope, children }: { scope: Scope; children: React.ReactNode }) {
  const toast = useToast();
  const run = useCallback<AppState["run"]>(
    async (fn, success) => {
      try {
        await fn();
        if (success) toast.success(success);
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
        return false;
      }
    },
    [toast]
  );
  const value = useMemo<AppState>(() => {
    const names = new Map(scope.users.map((u) => [u.id, u.name]));
    return {
      scope,
      me: scope.me,
      rules: {
        index: indexAttendance(scope.attendance),
        leaves: scope.leaves,
        holidays: scope.holidays,
        settings: scope.settings,
        trackedFrom: scope.trackedFrom,
      },
      isAdmin: isAdminRole(scope.me.role),
      isSuper: scope.me.role === "super_admin",
      userName: (id) => (id && names.get(id)) || "Admin",
      run,
    };
  }, [scope, run]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Current time, refreshed on an interval, for live clocks. */
export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { backendApi, loadSession, saveSession, toSession, type Session } from "./api";
import { useStore } from "@/data/store";

const LOCAL_DEMO: Record<Session["role"], Omit<Session, "backend">> = {
  ADMIN: { role: "ADMIN", name: "Dr. A. Sharma", email: "admin.demo@example.com", userId: "local-admin" },
  CITIZEN: { role: "CITIZEN", name: "Ravi Patel", email: "citizen.demo@example.com", userId: "local-citizen" },
  RESCUE_TEAM: { role: "RESCUE_TEAM", name: "NDRF Team Lead", email: "rescue.demo@example.com", userId: "local-rescue" },
};

interface SessionCtx {
  session: Session | null;
  backendStatus: "checking" | "connected" | "unavailable";
  signIn: (email: string, password: string) => Promise<Session>;
  signUp: (body: Parameters<typeof backendApi.register>[0]) => Promise<Session>;
  demoSignIn: (role: Session["role"]) => Promise<Session>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [backendStatus, setBackendStatus] = useState<SessionCtx["backendStatus"]>("checking");
  const { actions } = useStore();

  useEffect(() => {
    let alive = true;
    const check = () =>
      backendApi.health().then(
        (h) => alive && setBackendStatus(h.database.status === "healthy" ? "connected" : "unavailable"),
        () => alive && setBackendStatus("unavailable"),
      );
    check();
    const t = setInterval(check, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (session) actions.setActor(session.name);
  }, [session, actions]);

  const commit = useCallback((s: Session) => {
    saveSession(s);
    setSession(s);
    return s;
  }, []);

  const value: SessionCtx = {
    session,
    backendStatus,
    signIn: async (email, password) => commit(toSession(await backendApi.login(email, password))),
    signUp: async (body) => commit(toSession(await backendApi.register(body))),
    demoSignIn: async (role) => {
      try {
        return commit(toSession(await backendApi.demoLogin(role)));
      } catch {
        // Backend unavailable: clearly-flagged local demonstration session, no server authority.
        return commit({ ...LOCAL_DEMO[role], backend: false });
      }
    },
    signOut: async () => {
      if (session?.backend) await backendApi.logout(session.refreshToken).catch(() => undefined);
      saveSession(null);
      setSession(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}

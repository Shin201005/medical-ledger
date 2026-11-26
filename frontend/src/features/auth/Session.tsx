import React, { createContext, useContext, useEffect, useState } from "react";
import { api, bootCsrf, setCsrf } from "../../services/api";
export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  wallet: string | null;
  organizationId: string | null;
  ekycStatus: string;
};
type Session = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  endSession: () => void;
};
const Context = createContext<Session>(null!);
export const useSession = () => useContext(Context);
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true);
  async function reload() {
    setUser(await api("/auth/me"));
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setCsrf("");
    await bootCsrf().catch(() => {});
  }

  useEffect(() => {
    (async () => {
      try {
        await bootCsrf();
        const r = await api<{ user: User; csrfToken: string }>(
          "/auth/refresh",
          { method: "POST" },
        );
        setCsrf(r.csrfToken);
        setUser(r.user);
      } catch {
      } finally {
        setLoading(false);
      }
    })();
    const expired = () => setUser(null);
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  async function login(email: string, password: string) {
    await bootCsrf();
    const r = await api<{ user: User; csrfToken: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setCsrf(r.csrfToken);
    setUser(r.user);
  }
  return (
    <Context.Provider
      value={{
        user,
        loading,
        login,
        logout,
        reload,
        endSession: () => setUser(null),
      }}
    >
      {children}
    </Context.Provider>
  );
}

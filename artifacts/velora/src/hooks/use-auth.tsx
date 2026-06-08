import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { queryClient } from "@/lib/query-client";

interface AuthUser { id: number; username: string; email: string | null; role: string; profilePhoto?: string | null; hasRecoveryCode?: boolean; }
interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, email?: string) => Promise<{ recoveryCode?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    try {
      const r = await fetch("/api/auth/me", { credentials: "include" });
      if (r.ok) {
        const data = await r.json();
        setUser(data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  };

  useEffect(() => {
    fetchMe().finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const r = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password }),
    });
    if (!r.ok) { const e = await r.json(); throw new Error(e.error ?? "Login failed"); }
    const data = await r.json();
    setUser(data);
    try {
      const existing = JSON.parse(localStorage.getItem("velora_saved_accounts") ?? "[]") as any[];
      const filtered = existing.filter((a: any) => a.id !== data.id);
      const updated = [{ id: data.id, username: data.username, email: data.email, savedAt: Date.now() }, ...filtered].slice(0, 5);
      localStorage.setItem("velora_saved_accounts", JSON.stringify(updated));
    } catch {}
  };

  const register = async (username: string, password: string, email?: string): Promise<{ recoveryCode?: string }> => {
    const r = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password, email }),
    });
    if (!r.ok) { const e = await r.json(); throw new Error(e.error ?? "Register failed"); }
    const data = await r.json();
    setUser(data);
    return { recoveryCode: data.recoveryCode };
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    queryClient.clear();
    setUser(null);
  };

  const refreshUser = async () => {
    await fetchMe();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

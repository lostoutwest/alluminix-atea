import { useEffect, useState } from "react";
import type { AuthMode } from "../auth.types";
import { AuthContext, type AuthUser } from "./auth-context";

const STORAGE_KEY = "atea-user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  }, []);

  function login(email: string, remember: boolean, role: AuthMode = "homeowner") {
    const u = { email, role, installerSignedOff: false };

    setUser(u);

    if (remember) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
    }
  }

  function signOffInstallation() {
    setUser((current) => {
      if (!current || current.role !== "installer") return current;

      const next = { ...current, installerSignedOff: true };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  function logout() {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        signOffInstallation,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

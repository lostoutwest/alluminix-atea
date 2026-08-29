import { createContext } from "react";
import type { AuthMode } from "../auth.types";

export type AuthUser = {
  email: string;
  role: AuthMode;
  installerSignedOff: boolean;
};

export type AuthContextValue = {
  user: AuthUser | null;
  login: (email: string, remember: boolean, role?: AuthMode) => void;
  signOffInstallation: () => void;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

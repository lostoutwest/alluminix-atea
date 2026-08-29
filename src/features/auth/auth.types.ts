export type AuthMode = "homeowner" | "installer" | "demo";

export type LoginCredentials = {
  email: string;
  password: string;
};

export type AuthSession = {
  mode: AuthMode;
  name: string;
  startedAt: string;
  installerSignedOff: boolean;
};

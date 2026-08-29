import type { AuthSession, LoginCredentials } from "./auth.types";

const createSession = (
  name: string,
  mode: AuthSession["mode"],
): AuthSession => ({
  mode,
  name,
  startedAt: new Date().toISOString(),
  installerSignedOff: false,
});

export async function login(
  credentials: LoginCredentials,
): Promise<AuthSession> {
  await new Promise((resolve) => window.setTimeout(resolve, 450));

  return createSession(credentials.email ? "Matthew" : "Guest", "homeowner");
}

export async function startDemoMode(): Promise<AuthSession> {
  await new Promise((resolve) => window.setTimeout(resolve, 220));

  return createSession("Matthew", "demo");
}

export async function startInstallerMode(): Promise<AuthSession> {
  await new Promise((resolve) => window.setTimeout(resolve, 220));

  return createSession("Installer", "installer");
}

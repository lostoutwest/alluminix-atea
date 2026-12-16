import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { createClient, type User } from "@supabase/supabase-js";

export type AteaRole = "installer" | "admin" | "homeowner";

export type AteaProfile = {
  id: string;
  name: string;
  role: AteaRole;
  tenantId?: string | null;
  approved?: boolean;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !Capacitor.isNativePlatform(),
      },
    })
  : null;

const requireClient = () => {
  if (!supabase) {
    throw new Error("Cloud accounts are not connected in this build yet.");
  }
  return supabase;
};

const nativeAuthCallback = "com.mgboo.atea://auth/callback";

function authRedirect(path: "callback" | "reset" = "callback") {
  if (Capacitor.isNativePlatform()) {
    return path === "reset" ? "com.mgboo.atea://auth/reset" : nativeAuthCallback;
  }
  return `${window.location.origin}/auth/${path}`;
}

export async function getCurrentUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.message !== "Auth session missing!") throw error;
  return data.user;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await requireClient().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function signInAsGuest() {
  const { data, error } = await requireClient().auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

export async function registerAccount(email: string, password: string, name: string) {
  const { data, error } = await requireClient().auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name.trim() },
      emailRedirectTo: authRedirect(),
    },
  });
  if (error) throw error;
  return data;
}

export async function loadProfile(user: User): Promise<AteaProfile> {
  const client = requireClient();
  const { data, error } = await client
    .from("profiles")
    .select("id,name,role,tenant_id,approved")
    .eq("id", user.id)
    .single();
  if (error?.code === "PGRST116") {
    const { data: created, error: createError } = await client
      .from("profiles")
      .insert({ id: user.id, name: user.user_metadata?.display_name || user.email?.split("@")[0] || "Homeowner", role: "homeowner", approved: false })
      .select("id,name,role,tenant_id,approved")
      .single();
    if (createError) throw new Error("Your account is registered, but its Atea access profile is not ready yet.");
    return { id: created.id, name: created.name, role: created.role, tenantId: created.tenant_id, approved: created.approved };
  }
  if (error) throw new Error("Your account is registered, but its Atea access profile is not ready yet.");
  return {
    id: data.id,
    name: data.name || user.user_metadata?.display_name || user.email?.split("@")[0] || "Atea user",
    role: data.role,
    tenantId: data.tenant_id,
    approved: data.approved,
  };
}

export async function sendPasswordReset(email: string) {
  const redirectTo = authRedirect("reset");
  const { error } = await requireClient().auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const client = requireClient();
  const native = Capacitor.isNativePlatform();
  const redirectTo = authRedirect();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: native },
  });
  if (error) throw error;
  if (!native) return null;
  if (!data.url) throw new Error("Google did not return a sign-in URL.");

  let removeListener: (() => Promise<void>) | undefined;
  const callback = new Promise<string>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error("Google sign-in timed out.")), 120_000);
    void App.addListener("appUrlOpen", ({ url }) => {
      if (!url.startsWith(redirectTo)) return;
      window.clearTimeout(timeout);
      resolve(url);
    }).then(handle => { removeListener = () => handle.remove(); }, reject);
  });
  await Browser.open({ url: data.url });
  try {
    const callbackUrl = await callback;
    const code = new URL(callbackUrl).searchParams.get("code");
    if (!code) throw new Error("Google returned without an authorization code.");
    const { data: sessionData, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    return sessionData.user;
  } finally {
    await Browser.close();
    await removeListener?.();
  }
}

export async function handleAuthCallbackUrl(url: string) {
  const client = requireClient();
  const callbackUrl = new URL(url);
  const code = callbackUrl.searchParams.get("code");
  if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return getCurrentUser();
  }
  const errorDescription = callbackUrl.searchParams.get("error_description");
  if (errorDescription) throw new Error(errorDescription.replace(/\+/g, " "));
  return getCurrentUser();
}

export async function signOut() {
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}

export function onAuthStateChange(callback: (user: User | null) => void) {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session?.user ?? null));
  return () => data.subscription.unsubscribe();
}

export async function requestMqttSession(deviceId?: string) {
  const { data, error } = await requireClient().functions.invoke('mqtt-session', { body: { deviceId } });
  if (error) throw new Error('Unable to authorize this controller. Sign in with an approved account and check its membership.');
  return data;
}

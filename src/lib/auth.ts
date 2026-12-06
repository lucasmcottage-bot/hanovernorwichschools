import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Supabase publishable keys are designed to be public in browser apps.
const SUPABASE_ANON_KEY = 'sb_publishable_RbScKTvgbIN0mc_5kPTXgA_CcAchinM';

export const authClient =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

export function authAvailable(): boolean {
  return authClient !== null;
}

export async function getSessionEmail(): Promise<string | null> {
  if (!authClient) return null;
  const { data } = await authClient.auth.getSession();
  return data.session?.user?.email ?? null;
}

export type AuthResult = { ok: true; email: string } | { ok: false; message: string };

export async function signInEmail(email: string, password: string): Promise<AuthResult> {
  if (!authClient) return { ok: false, message: 'Accounts are not set up yet.' };
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: friendlyAuthError(error.message) };
  return { ok: true, email: data.user?.email ?? email };
}

export async function signUpEmail(email: string, password: string): Promise<AuthResult> {
  if (!authClient) return { ok: false, message: 'Accounts are not set up yet.' };
  const { data, error } = await authClient.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` },
  });
  if (error) return { ok: false, message: friendlyAuthError(error.message) };
  if (!data.session) {
    return { ok: false, message: 'Confirmation requested. Check your inbox and spam folder. If no email arrives, the project owner may need to configure a custom email sender.' };
  }
  return { ok: true, email: data.user?.email ?? email };
}

export async function resendSignupConfirmation(email: string): Promise<AuthResult> {
  if (!authClient) return { ok: false, message: 'Accounts are not set up yet.' };
  const { error } = await authClient.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` },
  });
  if (error) return { ok: false, message: friendlyAuthError(error.message) };
  return { ok: true, email };
}

export async function signOutEmail(): Promise<void> {
  await authClient?.auth.signOut();
}

export async function deleteAccount(): Promise<{ ok: boolean; message?: string }> {
  if (!authClient || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, message: 'Accounts are not set up yet.' };
  }
  const { data } = await authClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, message: 'You are not signed in.' };

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY },
    });
    if (!res.ok) {
      let msg = 'Could not delete the account right now. Try again later.';
      try {
        const body = await res.json();
        if (body?.error) msg = body.error;
      } catch {
        // non-JSON error body
      }
      return { ok: false, message: msg };
    }
  } catch {
    return { ok: false, message: 'Could not reach the server. Check your connection and try again.' };
  }
  await authClient.auth.signOut();
  return { ok: true };
}

function friendlyAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Wrong email or password. Try again.';
  if (m.includes('already registered') || m.includes('already exists')) {
    return 'An account with this email already exists — sign in instead.';
  }
  if (m.includes('password should be') || m.includes('password must')) {
    return 'Password must be at least 6 characters.';
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'Too many attempts. Wait a minute and try again.';
  }
  if (m.includes('valid email')) return 'That does not look like a valid email address.';
  if (m.includes('email_address_not_authorized')) return 'Supabase default email can only send to approved team addresses. The site owner must set up custom SMTP to send confirmations to everyone.';
  if (m.includes('not confirmed')) return 'Check your inbox for a confirmation link, then sign in.';
  return msg;
}

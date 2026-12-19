import type { Session } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { logError } from '@/lib/logger';
import { supabase } from '@/services/supabase';

/**
 * Accounts, deferred (plan §8): the first launch signs in anonymously so the
 * learner never meets a login wall, and progress syncs from the first card.
 * "İlerlemeni kaydet" later attaches an email to that same user, so nothing
 * moves; if the email already has an account, the device signs in to it and
 * the sync merges this device's progress into it.
 */

type AuthState = { known: boolean; session: Session | null };

let state: AuthState = { known: supabase === null, session: null };
const listeners = new Set<() => void>();

function setSession(session: Session | null): void {
  state = { known: true, session };
  for (const listener of listeners) {
    listener();
  }
}

if (supabase) {
  // Fires INITIAL_SESSION first, then every sign-in, refresh and sign-out.
  // Nothing but bookkeeping in here: Supabase holds a lock during the callback.
  supabase.auth.onAuthStateChange((_event, session) => setSession(session));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `known` is false until the stored session has been read. */
export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, () => state);
}

export function currentSession(): Session | null {
  return state.session;
}

export type AccountKind = 'none' | 'anonymous' | 'email';

export function accountKind(session: Session | null): AccountKind {
  if (!session) {
    return 'none';
  }
  return session.user.is_anonymous ? 'anonymous' : 'email';
}

/** Makes sure there is a user to sync to; resolves null when offline or unconfigured. */
export async function ensureSession(): Promise<Session | null> {
  if (!supabase) {
    return null;
  }
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    return data.session;
  }
  const { data: signedIn, error } = await supabase.auth.signInAnonymously();
  if (error) {
    // Offline, or anonymous sign-ins switched off in the dashboard: the app
    // keeps working locally and tries again next launch.
    logError(error, { where: 'auth.signInAnonymously' });
    return null;
  }
  return signedIn.session;
}

/** How a code sent by email is to be checked. */
export type EmailFlow = 'link' | 'sign-in';

export class AuthFlowError extends Error {
  constructor(
    readonly kind: 'unconfigured' | 'invalid-email' | 'rate-limited' | 'invalid-code' | 'network' | 'unknown',
    message: string,
  ) {
    super(message);
    this.name = 'AuthFlowError';
  }
}

function toFlowError(error: { message: string; code?: string; status?: number }): AuthFlowError {
  const code = error.code ?? '';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error.status === 429) {
    return new AuthFlowError('rate-limited', 'Çok sık denendi. Birkaç dakika sonra tekrar dene.');
  }
  if (code === 'otp_expired' || code === 'invalid_credentials' || /token|otp|expired/i.test(error.message)) {
    return new AuthFlowError('invalid-code', 'Kod yanlış ya da süresi dolmuş. Yeni kod iste.');
  }
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return new AuthFlowError('invalid-email', 'Bu e-posta adresi geçerli görünmüyor.');
  }
  if (error.status === 0 || /network|fetch/i.test(error.message)) {
    return new AuthFlowError('network', 'Bağlantı kurulamadı. İnternetini kontrol et.');
  }
  return new AuthFlowError('unknown', 'Bir şeyler ters gitti. Tekrar dene.');
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sends a 6-digit code. An anonymous user gets the email attached (same user
 * id, nothing to merge); if the email already belongs to an account, the code
 * signs in to that account instead.
 */
export async function sendEmailCode(rawEmail: string): Promise<EmailFlow> {
  if (!supabase) {
    throw new AuthFlowError('unconfigured', 'Hesap özelliği bu sürümde kapalı.');
  }
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new AuthFlowError('invalid-email', 'Bu e-posta adresi geçerli görünmüyor.');
  }
  const session = (await supabase.auth.getSession()).data.session;
  if (session?.user.is_anonymous) {
    const { error } = await supabase.auth.updateUser({ email });
    if (!error) {
      return 'link';
    }
    if (error.code !== 'email_exists' && !/already/i.test(error.message)) {
      throw toFlowError(error);
    }
  }
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) {
    throw toFlowError(error);
  }
  return 'sign-in';
}

export async function verifyEmailCode(rawEmail: string, code: string, flow: EmailFlow): Promise<void> {
  if (!supabase) {
    throw new AuthFlowError('unconfigured', 'Hesap özelliği bu sürümde kapalı.');
  }
  const email = rawEmail.trim().toLowerCase();
  const token = code.replace(/\s/g, '');
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: flow === 'link' ? 'email_change' : 'email',
  });
  if (error) {
    throw toFlowError(error);
  }
}

/** Signs out of this device; the caller wipes local progress afterwards. */
export async function signOut(): Promise<void> {
  if (!supabase) {
    return;
  }
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) {
    logError(error, { where: 'auth.signOut' });
  }
}

/** Deletes the account and every row it owns on the server (App Store rule 5.1.1(v)). */
export async function deleteAccount(): Promise<void> {
  if (!supabase) {
    return;
  }
  const { error } = await supabase.rpc('delete_account');
  if (error) {
    throw toFlowError(error);
  }
  await supabase.auth.signOut({ scope: 'local' });
}

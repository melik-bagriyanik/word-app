import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';

/**
 * The Supabase client, or null when the app was built without a backend.
 * Everything that talks to the server checks for null first: with no
 * EXPO_PUBLIC_SUPABASE_URL the app is a complete offline app, with stories
 * from the built-in mock and no account features.
 *
 * Only the anon key belongs here. It is public by design; Row Level Security
 * (supabase/migrations) is what protects each learner's rows.
 */

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * The session (two tokens and the user) goes in the Keychain/Keystore, not
 * AsyncStorage. SecureStore is meant for small values, so longer ones are
 * split: the key holds "chunks:N" and the parts live under key.0 … key.N-1.
 */
const CHUNK = 1800;
const CHUNKED = /^chunks:(\d+)$/;
const OPTIONS: SecureStore.SecureStoreOptions = {
  // Readable while the phone is locked after the first unlock, so a token
  // refresh started just before the screen locks can still save its result.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

/** SecureStore keys may only contain letters, digits, ".", "-" and "_". */
function safeKey(key: string): string {
  return key.replace(/[^\w.-]/g, '_');
}

async function chunkCount(key: string): Promise<{ head: string | null; parts: number }> {
  const head = await SecureStore.getItemAsync(key, OPTIONS);
  const match = head === null ? null : CHUNKED.exec(head);
  return { head, parts: match ? Number(match[1]) : 0 };
}

export const secureSessionStorage: SupportedStorage = {
  async getItem(rawKey) {
    const key = safeKey(rawKey);
    const { head, parts } = await chunkCount(key);
    if (head === null || parts === 0) {
      return head;
    }
    let value = '';
    for (let i = 0; i < parts; i += 1) {
      const part = await SecureStore.getItemAsync(`${key}.${i}`, OPTIONS);
      if (part === null) {
        return null; // half-written: treat as signed out rather than parse garbage
      }
      value += part;
    }
    return value;
  },

  async setItem(rawKey, value) {
    const key = safeKey(rawKey);
    await secureSessionStorage.removeItem(rawKey);
    if (value.length <= CHUNK) {
      await SecureStore.setItemAsync(key, value, OPTIONS);
      return;
    }
    const parts = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < parts; i += 1) {
      await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), OPTIONS);
    }
    // The head goes last, so a crash midway leaves the old value or nothing.
    await SecureStore.setItemAsync(key, `chunks:${parts}`, OPTIONS);
  },

  async removeItem(rawKey) {
    const key = safeKey(rawKey);
    const { parts } = await chunkCount(key);
    await SecureStore.deleteItemAsync(key, OPTIONS);
    for (let i = 0; i < parts; i += 1) {
      await SecureStore.deleteItemAsync(`${key}.${i}`, OPTIONS);
    }
  },
};

export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: secureSessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export const isBackendConfigured = supabase !== null;

if (supabase) {
  // Supabase refreshes tokens on a timer, which iOS and Android freeze in the
  // background; run it only while the app is in front.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}

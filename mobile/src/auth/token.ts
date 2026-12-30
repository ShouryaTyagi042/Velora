import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * The session token: in the Keychain/Keystore via SecureStore (never AsyncStorage, which is a
 * plain file), cached in memory so every request doesn't hit the keychain.
 * SecureStore has no web version: there it lives in sessionStorage, so a reload keeps you signed
 * in and closing the browser tab forgets it.
 */
const KEY = 'velora.session';
let token: string | null = null;
const web = Platform.OS === 'web';
let onUnauthorized: (() => void) | null = null;

export async function loadToken(): Promise<string | null> {
  try {
    token = web ? sessionStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  } catch {
    token = null;
  }
  return token;
}

export function getToken(): string | null {
  return token;
}

export async function setToken(t: string | null): Promise<void> {
  token = t;
  try {
    if (web) {
      if (t) sessionStorage.setItem(KEY, t);
      else sessionStorage.removeItem(KEY);
    } else if (t) await SecureStore.setItemAsync(KEY, t);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // keychain unavailable: the in-memory token still works for this run
  }
}

/** Headers for anything that fetches from the server: API calls, the player, images. */
export function authHeaders(): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** The AuthProvider registers here; the client calls it on any 401. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export function notifyUnauthorized() {
  onUnauthorized?.();
}

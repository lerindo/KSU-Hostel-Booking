import { auth, signOutFirebase } from './firebase.ts';

const PORTAL_TOKEN_STORAGE_KEY = 'ksu_portal_token';

function readStoredToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(PORTAL_TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

let inMemoryPortalToken: string | null = readStoredToken();

export function setPortalToken(token: string | null) {
  inMemoryPortalToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.sessionStorage.setItem(PORTAL_TOKEN_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(PORTAL_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getPortalToken(): string | null {
  return inMemoryPortalToken;
}

export async function clearAllAuthSessions() {
  setPortalToken(null);
  try {
    if (auth.currentUser) {
      await signOutFirebase();
    }
  } catch {
    // Ignore Firebase sign-out errors
  }
}

const PUBLIC_AUTH_PATHS = new Set([
  '/api/bootstrap-status',
  '/api/auth/login',
  '/api/auth/activate-account',
  '/api/auth/claim-officer',
]);

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  if (!PUBLIC_AUTH_PATHS.has(path)) {
    if (inMemoryPortalToken) {
      headers.set('Authorization', `Bearer ${inMemoryPortalToken}`);
    } else {
      try {
        await auth.authStateReady();
        if (auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          headers.set('Authorization', `Bearer ${idToken}`);
        }
      } catch {
        // Ignore Firebase token lookup failures so callers receive clean API status
      }
    }
  }

  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errMsg =
      (parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : null) || `Request failed (${response.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

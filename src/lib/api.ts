import { auth, signOutFirebase } from './firebase.ts';

let inMemoryPortalToken: string | null = null;

export function setPortalToken(token: string | null) {
  inMemoryPortalToken = token;
}

export function getPortalToken(): string | null {
  return inMemoryPortalToken;
}

export async function clearAllAuthSessions() {
  inMemoryPortalToken = null;
  if (auth.currentUser) {
    await signOutFirebase();
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  if (inMemoryPortalToken) {
    headers.set('Authorization', `Bearer ${inMemoryPortalToken}`);
  } else {
    await auth.authStateReady();
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      headers.set('Authorization', `Bearer ${idToken}`);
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

/** API client: JWT in localStorage with automatic refresh (same pattern as the Recipe App). */

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8010';

function get(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function set(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}
function remove(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export const tokens = {
  access: () => get('access_token'),
  refresh: () => get('refresh_token'),
  save(access: string, refresh?: string) {
    set('access_token', access);
    if (refresh) set('refresh_token', refresh);
  },
  clear() {
    remove('access_token');
    remove('refresh_token');
  },
};

export class AuthError extends Error {}

let onLoggedOut: () => void = () => {};
export function setLoggedOutHandler(fn: () => void) { onLoggedOut = fn; }

async function refreshAccess(): Promise<string | null> {
  const refresh = tokens.refresh();
  if (!refresh) return null;
  const res = await fetch(`${API_URL}/api/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return null;
  const { access } = await res.json();
  tokens.save(access);
  return access;
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const doFetch = (token: string | null) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

  let res = await doFetch(tokens.access());
  if (res.status === 401) {
    const access = await refreshAccess();
    if (access) res = await doFetch(access);
    if (!access || res.status === 401) {
      tokens.clear();
      onLoggedOut();
      throw new AuthError('Signed out');
    }
  }
  return res;
}

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, options);
  if (!res.ok) throw new Error(`${options.method ?? 'GET'} ${path} failed (${res.status})`);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const send = (method: string, path: string, body?: unknown) =>
  apiJson(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Login / sign-up don't need a token. Returns the parsed body or throws with the server's message. */
export async function publicPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.detail || 'Something went wrong. Please try again.');
  return data as T;
}

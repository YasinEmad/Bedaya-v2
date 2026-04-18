export const ACCESS_TOKEN_KEY = 'bedaya_access_token';

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export function getAccessToken(): string | null {
  try {
    return sessionStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    else sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const res = await fetch('/api/v1/auth/refresh', {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return null;
  const j = (await res.json()) as { data?: { accessToken?: string } };
  const t = j.data?.accessToken;
  return typeof t === 'string' ? t : null;
}

const SKIP_AUTH_RETRY = ['/api/v1/auth/refresh', '/api/v1/auth/login', '/api/v1/auth/bootstrap'];

function shouldRetryAuth(url: string) {
  return !SKIP_AUTH_RETRY.some((p) => url.startsWith(p) || url.includes(p));
}

/** Authenticated fetch: Bearer access token, cookies for refresh, one 401 → refresh → retry. */
export async function apiFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = typeof input === 'string' ? input : String(input);

  const doFetch = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(url, { ...init, headers, credentials: 'include' });
  };

  const token = getAccessToken();
  let res = await doFetch(token);

  if (res.status === 401 && shouldRetryAuth(url)) {
    const newTok = await refreshAccessToken();
    if (newTok) {
      setAccessToken(newTok);
      res = await doFetch(newTok);
    } else {
      onUnauthorized?.();
    }
  }

  return res;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  body?: unknown;

  constructor(status: number, message: string, details?: unknown, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.body = body;
  }
}

export async function apiFetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(url, init);
  if (!res.ok) {
    let msg = `Request failed: ${res.status}`;
    let details: unknown;
    let body: unknown;
    try {
      const text = await res.text();
      const json = JSON.parse(text);
      body = json;
      if (typeof json.message === 'string') msg = json.message;
      if (json.details !== undefined) details = json.details;
    } catch {
      /* response wasn't JSON — keep default message */
    }
    throw new ApiError(res.status, msg, details, body);
  }
  return res.json() as Promise<T>;
}

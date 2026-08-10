/**
 * Thin API client for Cremería POS Mobile.
 *
 * The API server uses express-session (cookie-based auth).
 * React Native's native networking layer (URLSession / OkHttp) maintains
 * a cookie jar automatically when `credentials: 'include'` is passed,
 * so session cookies are stored and resent transparently.
 */

let _baseUrl = '';

export function setApiBaseUrl(url: string): void {
  _baseUrl = url.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  return _baseUrl;
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers as HeadersInit | undefined);

  if (options.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const response = await fetch(`${_baseUrl}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let msg = `HTTP ${response.status}`;
    try {
      const data = (await response.json()) as Record<string, unknown>;
      if (typeof data?.error === 'string') msg = data.error;
      else if (typeof data?.message === 'string') msg = data.message;
    } catch {
      // ignore parse error
    }
    throw new ApiError(msg, response.status);
  }

  if (response.status === 204) return null as T;
  return response.json() as Promise<T>;
}

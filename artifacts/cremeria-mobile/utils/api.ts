/**
 * Thin API client for Cremería POS Mobile.
 *
 * The API server uses express-session (cookie-based auth).
 * React Native's native networking layer (URLSession / OkHttp) maintains
 * a cookie jar automatically when `credentials: 'include'` is passed,
 * so session cookies are stored and resent transparently.
 *
 * 401 interception
 * ────────────────
 * When a response comes back with status 401, `apiFetch` calls the registered
 * `_on401` handler (set by AuthContext) which shows a re-auth modal and returns
 * a Promise that resolves once the user has re-authenticated.  The original
 * request is then retried exactly once.  Concurrent 401s are collapsed: only
 * one modal appears and all queued retries resume together.
 */

let _baseUrl = '';

export function setApiBaseUrl(url: string): void {
  _baseUrl = url.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  return _baseUrl;
}

// ── Network-error interception ────────────────────────────────────────────────

type NetworkErrorHandler = () => void;
type NetworkRecoveredHandler = () => void;

let _onNetworkError: NetworkErrorHandler | null = null;
let _onNetworkRecovered: NetworkRecoveredHandler | null = null;

/**
 * Register callbacks that fire when a network error is detected or resolved.
 * Called by NetworkContext on mount; passing null clears them (on unmount).
 */
export function setNetworkHandlers(
  onError: NetworkErrorHandler | null,
  onRecovered: NetworkRecoveredHandler | null,
): void {
  _onNetworkError = onError;
  _onNetworkRecovered = onRecovered;
}

// ── 401 interception ──────────────────────────────────────────────────────────

type ReAuthHandler = () => Promise<void>;

let _on401: ReAuthHandler | null = null;
let _reAuthPromise: Promise<void> | null = null;

/**
 * Register the handler that will be called when any `apiFetch` receives a 401.
 * Called by `AuthContext` on mount; passing `null` clears it (on unmount).
 */
export function setOn401Handler(handler: ReAuthHandler | null): void {
  _on401 = handler;
}

/**
 * Trigger or join an in-progress re-auth flow.
 * Multiple concurrent 401s collapse into a single modal.
 */
async function waitForReAuth(): Promise<void> {
  if (_reAuthPromise) {
    return _reAuthPromise;
  }
  if (!_on401) {
    throw new Error('Session expired');
  }
  _reAuthPromise = _on401().finally(() => {
    _reAuthPromise = null;
  });
  return _reAuthPromise;
}

// ── Error type ────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// ── Core fetch wrapper ────────────────────────────────────────────────────────

async function _doFetch(path: string, options: RequestInit): Promise<Response> {
  const headers = new Headers(options.headers as HeadersInit | undefined);

  if (options.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  return fetch(`${_baseUrl}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
}

async function parseError(response: Response): Promise<ApiError> {
  let msg = `HTTP ${response.status}`;
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data?.error === 'string') msg = data.error;
    else if (typeof data?.message === 'string') msg = data.message;
  } catch {
    // ignore parse error
  }
  return new ApiError(msg, response.status);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await _doFetch(path, options);
  } catch (networkErr) {
    // fetch() threw — the device has no connectivity or the server is
    // unreachable. Notify the NetworkContext so a banner can appear.
    _onNetworkError?.();
    throw networkErr;
  }

  // 5xx: server is reachable but broken — signal offline.
  if (response.status >= 500) {
    _onNetworkError?.();
    throw await parseError(response);
  }

  if (response.status === 401 && _on401) {
    // Session expired — the server is reachable, but we don't signal
    // "recovered" until the post-reauth retry succeeds; only then do we
    // know the full request pipeline is healthy again.
    await waitForReAuth();

    // Retry through the same network-error interception as the initial request.
    let retried: Response;
    try {
      retried = await _doFetch(path, options);
    } catch (networkErr) {
      _onNetworkError?.();
      throw networkErr;
    }

    if (retried.status >= 500) {
      _onNetworkError?.();
      throw await parseError(retried);
    }

    // Retry succeeded — network is healthy, clear any offline banner.
    _onNetworkRecovered?.();

    if (!retried.ok) {
      throw await parseError(retried);
    }
    if (retried.status === 204) return null as T;
    return retried.json() as Promise<T>;
  }

  // Any other response (2xx, 3xx, 4xx non-401): network is working fine.
  _onNetworkRecovered?.();

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) return null as T;
  return response.json() as Promise<T>;
}

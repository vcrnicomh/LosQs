/**
 * Tests for the 401 re-auth interception logic in utils/api.ts
 *
 * Each test uses jest.isolateModules() to get a clean copy of the module so
 * the module-level singletons (_on401, _reAuthPromise, _baseUrl) never bleed
 * between test cases.
 */

type ApiModule = typeof import('../api');

// Helper: build a minimal Response-like object.
function makeResponse(status: number, body: unknown = {}): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: () => Promise.resolve(body),
    headers: new Headers(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any as Response;
}

describe('apiFetch — network-error interception', () => {
  // ── Test N1: fetch() throwing signals offline ────────────────────────────────
  it('calls onNetworkError when fetch throws (no connectivity)', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockRejectedValue(new TypeError('Network request failed'));

      await expect(apiFetch('/api/resource')).rejects.toThrow('Network request failed');

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onRecovered).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });

  // ── Test N2: 5xx response signals offline ────────────────────────────────────
  it('calls onNetworkError when the server returns 5xx', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(makeResponse(503, { error: 'Service Unavailable' }));

      await expect(apiFetch('/api/resource')).rejects.toThrow();

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onRecovered).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });

  // ── Test N3: a successful response clears the offline state ──────────────────
  it('calls onNetworkRecovered when a request succeeds after an outage', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(makeResponse(200, { ok: true }));

      await apiFetch('/api/resource');

      expect(onRecovered).toHaveBeenCalledTimes(1);
      expect(onError).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });

  // ── Test N4: 4xx (not 5xx) does NOT signal offline ──────────────────────────
  it('does not call onNetworkError for a 4xx client error', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(makeResponse(404, { error: 'Not found' }));

      await expect(apiFetch('/api/resource')).rejects.toThrow();

      // 404 means server is reachable — onNetworkRecovered fires, NOT onNetworkError
      expect(onRecovered).toHaveBeenCalledTimes(1);
      expect(onError).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });

  // ── Test N5: post-reauth retry throwing also signals offline ─────────────────
  it('calls onNetworkError when the post-401 retry fetch throws', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);
      setOn401Handler(() => Promise.resolve());

      const fetchMock = jest
        .spyOn(global, 'fetch')
        // Initial request → 401
        .mockResolvedValueOnce(makeResponse(401))
        // Retry fetch → throws (network dropped right after re-auth)
        .mockRejectedValueOnce(new TypeError('Network request failed'));

      await expect(apiFetch('/api/resource')).rejects.toThrow('Network request failed');

      expect(onError).toHaveBeenCalledTimes(1);
      fetchMock.mockRestore();
    });
  });

  // ── Test N6: post-reauth retry returning 5xx also signals offline ────────────
  it('calls onNetworkError when the post-401 retry returns 5xx', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);
      setOn401Handler(() => Promise.resolve());

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(makeResponse(401))
        .mockResolvedValueOnce(makeResponse(500, { error: 'Internal Server Error' }));

      await expect(apiFetch('/api/resource')).rejects.toThrow();

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onRecovered).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });

  // ── Test N7: post-reauth retry succeeding clears offline state ───────────────
  it('calls onNetworkRecovered when the post-401 retry succeeds', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setNetworkHandlers, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const onError = jest.fn();
      const onRecovered = jest.fn();
      setNetworkHandlers(onError, onRecovered);
      setOn401Handler(() => Promise.resolve());

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(makeResponse(401))
        .mockResolvedValueOnce(makeResponse(200, { value: 'ok' }));

      const result = await apiFetch('/api/resource');

      expect(result).toEqual({ value: 'ok' });
      // onNetworkRecovered fires once: from the retry (initial 401 path skips it)
      expect(onRecovered).toHaveBeenCalledTimes(1);
      expect(onError).not.toHaveBeenCalled();
      fetchMock.mockRestore();
    });
  });
});

describe('apiFetch — 401 re-auth flow', () => {
  // ── Test 1: a 401 response calls the registered on401 handler ───────────────
  it('calls the on401 handler when the server returns 401', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      const handler = jest.fn().mockResolvedValue(undefined);
      setOn401Handler(handler);

      // First fetch → 401, retry fetch → 200
      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(makeResponse(401))
        .mockResolvedValueOnce(makeResponse(200, { ok: true }));

      await apiFetch('/api/resource');

      expect(handler).toHaveBeenCalledTimes(1);
      fetchMock.mockRestore();
    });
  });

  // ── Test 2: the original request is retried after re-auth resolves ──────────
  it('retries the original request after the on401 handler resolves', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      setOn401Handler(() => Promise.resolve());

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(makeResponse(401))
        .mockResolvedValueOnce(makeResponse(200, { value: 42 }));

      const result = await apiFetch<{ value: number }>('/api/resource');

      // fetch must have been called twice: original + retry
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ value: 42 });
      fetchMock.mockRestore();
    });
  });

  // ── Test 3: concurrent 401s collapse into a single modal call ───────────────
  it('calls on401 only once when two concurrent requests both receive 401', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      let resolveReAuth!: () => void;
      const reAuthPromise = new Promise<void>((res) => {
        resolveReAuth = res;
      });

      const handler = jest.fn().mockReturnValue(reAuthPromise);
      setOn401Handler(handler);

      // Every fetch call returns 401 first, then 200 on retries
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(makeResponse(401));

      // Start two concurrent requests — both will hit 401 simultaneously
      const p1 = apiFetch('/api/a').catch(() => 'err-a');
      const p2 = apiFetch('/api/b').catch(() => 'err-b');

      // Give both fetches a tick to land their 401 responses
      await Promise.resolve();
      await Promise.resolve();

      // Now let re-auth succeed and return 200 for subsequent retries
      fetchMock.mockResolvedValue(makeResponse(200, { ok: true }));
      resolveReAuth();

      await Promise.all([p1, p2]);

      // The handler must have been invoked exactly once despite two 401s
      expect(handler).toHaveBeenCalledTimes(1);
      fetchMock.mockRestore();
    });
  });

  // ── Test 4: cancelling the modal rejects the pending promise ────────────────
  it('rejects the apiFetch promise when the on401 handler rejects (cancel/logout)', async () => {
    await jest.isolateModulesAsync(async () => {
      const { apiFetch, setOn401Handler, setApiBaseUrl } =
        jest.requireActual<ApiModule>('../api');

      setApiBaseUrl('http://test');

      // Simulate what AuthContext does when the user presses "Cerrar sesión":
      // the handler rejects with an error.
      const cancelError = new Error('Session expired');
      setOn401Handler(() => Promise.reject(cancelError));

      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(makeResponse(401));

      await expect(apiFetch('/api/resource')).rejects.toThrow('Session expired');
      fetchMock.mockRestore();
    });
  });
});

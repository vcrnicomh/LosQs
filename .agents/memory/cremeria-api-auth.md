---
name: Cremería API auth approach
description: How the mobile app authenticates against the session-cookie-based API server.
---

The API server (`artifacts/api-server`) uses `express-session` with `connect-pg-simple` — session cookies, NOT bearer tokens. The generated `@workspace/api-client-react` hooks use `setAuthTokenGetter` which adds `Authorization: Bearer` headers; that does NOT work with this API.

**Rule:** For the Cremería mobile app, use a custom `apiFetch` wrapper (`artifacts/cremeria-mobile/utils/api.ts`) that passes `credentials: 'include'` on every request. React Native's native networking layer (URLSession on iOS, OkHttp on Android) maintains a cookie jar automatically when `credentials: 'include'` is used, so session cookies are stored and resent transparently.

**Why:** Modifying the API to support bearer tokens would be a backend change that was explicitly out of scope for the mobile task.

**How to apply:** Any new screen or query in the mobile app must use `apiFetch` (not the generated hooks) and must NOT call `setAuthTokenGetter`. The `setApiBaseUrl` call at module level in `app/_layout.tsx` sets the base URL from `EXPO_PUBLIC_DOMAIN`.

**Note on web preview:** CORS + SameSite cookie restrictions may cause errors in the Expo web preview (different subdomain than the API). This is a dev-time artifact only — native iOS/Android via Expo Go works correctly because CORS doesn't apply to native networking.

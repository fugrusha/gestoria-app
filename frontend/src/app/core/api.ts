/** Base path of the backend API; the dev proxy and the production reverse proxy both serve it same-origin. */
export const API_BASE = '/api/v1';

/** Account routes that must not carry a session token and whose 401 means "bad credentials", not "session ended". */
export const AUTH_PATHS = [`${API_BASE}/auth/login`, `${API_BASE}/auth/register`];

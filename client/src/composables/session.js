/**
 * The session token for THIS tab. sessionStorage is separate per tab (and
 * survives a reload), so four tabs can be signed in as four different roles
 * at the same time without overwriting each other.
 */
const KEY = 'capaciti.session';

export function getToken() {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}

export function setToken(token) {
  try {
    if (token) sessionStorage.setItem(KEY, token);
  } catch { /* storage unavailable: the cookie still works for one role */ }
}

export function clearToken() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Headers for any raw fetch to the API. */
export function authHeaders(extra = {}) {
  const token = getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

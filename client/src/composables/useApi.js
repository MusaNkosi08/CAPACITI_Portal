import { i18n, translateParams } from '@/i18n';
import { authHeaders } from './session';

export class ApiError extends Error {
  constructor(status, code, params = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.params = params || {};
  }
  /** Field-level errors as { field: translatedMessage } */
  get fields() {
    const out = {};
    const f = this.params.fields || {};
    for (const [k, v] of Object.entries(f)) out[k] = i18n.global.t(v);
    return out;
  }
}

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

/** JSON fetch against the same-origin API (Vite proxies /api in dev). */
export async function api(path, { method = 'GET', body, signal, silent401 = false } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal,
      credentials: 'same-origin',
      headers: authHeaders(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'errors.network');
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (res.status === 401 && !silent401 && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, data.error || 'errors.server', data.params);
  }
  return data;
}

/** Human message for any thrown error, in the current language. */
export function errorText(e) {
  const t = i18n.global.t;
  if (e instanceof ApiError) return t(e.code, translateParams(e.params));
  return t('errors.server');
}

/**
 * Open a candidate's CV in a new tab. It's fetched with this tab's session
 * (a plain link would use the shared cookie, which may be another role).
 */
export async function openCv(candidateId) {
  const win = window.open('', '_blank');
  try {
    const res = await fetch(`/api/candidates/${candidateId}/cv`, { headers: authHeaders(), credentials: 'same-origin' });
    if (!res.ok) throw new ApiError(res.status, res.status === 404 ? 'errors.cvMissing' : 'errors.server');
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    if (win) win.close();
    throw e;
  }
}

/** Read a File as a base64 data URL for JSON upload. */
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export function useApi() {
  return { api, errorText, fileToDataUrl, ApiError };
}

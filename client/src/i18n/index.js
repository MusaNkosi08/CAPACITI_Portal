import { createI18n } from 'vue-i18n';
import en from './en.json';
import zu from './zu.json';
import xh from './xh.json';
import af from './af.json';
import nso from './nso.json';

export const LOCALES = ['en', 'zu', 'xh', 'af', 'nso'];
// BCP-47 tags for Intl date formatting (falls back gracefully where unsupported).
export const INTL_TAG = { en: 'en-ZA', zu: 'zu-ZA', xh: 'xh-ZA', af: 'af-ZA', nso: 'nso-ZA' };

function initialLocale() {
  try {
    const saved = localStorage.getItem('capaciti.locale');
    if (LOCALES.includes(saved)) return saved;
  } catch { /* storage unavailable */ }
  const nav = (navigator.language || 'en').slice(0, 2);
  return LOCALES.includes(nav) ? nav : 'en';
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: initialLocale(),
  fallbackLocale: 'en',
  messages: { en, zu, xh, af, nso },
  missingWarn: false,
  fallbackWarn: false,
});

export function setLocale(locale) {
  if (!LOCALES.includes(locale)) return;
  i18n.global.locale.value = locale;
  document.documentElement.setAttribute('lang', locale);
  try { localStorage.setItem('capaciti.locale', locale); } catch { /* ignore */ }
}

const t = (...args) => i18n.global.t(...args);

// ---- Domain value -> i18n key maps (server sends canonical English values) ----
export const STAGES = ['Enrolled', 'In Training', 'Work Ready', 'Placed', 'Completed'];
const STAGE_KEYS = {
  Enrolled: 'enrolled',
  'In Training': 'inTraining',
  'Work Ready': 'workReady',
  Placed: 'placed',
  Completed: 'completed',
};
// Only candidates belong to a stream.
export const STREAMS = ['Web Development', 'Software Engineering', 'IT Support', 'Data Analytics', 'Cloud Computing'];
const STREAM_KEYS = {
  'Web Development': 'web',
  'Software Engineering': 'software',
  'IT Support': 'support',
  'Data Analytics': 'data',
  'Cloud Computing': 'cloud',
};
export const OFFER_STATUSES = ['scheduled', 'offer', 'onboarding', 'hired'];

export const stageLabel = (s) => (STAGE_KEYS[s] ? t(`stages.${STAGE_KEYS[s]}`) : s);
export const stageHelp = (s) => (STAGE_KEYS[s] ? t(`stageHelp.${STAGE_KEYS[s]}`) : '');
export const streamLabel = (s) => (s ? (STREAM_KEYS[s] ? t(`streams.${STREAM_KEYS[s]}`) : s) : t('streams.all'));
export const roleLabel = (r) => t(`roles.${r}`);
export const offerLabel = (s) => t(`recruiter.status.${s}`);

export function formatDate(value, opts = { dateStyle: 'medium' }) {
  if (!value) return '';
  const s = String(value);
  // Date-only strings are calendar dates, not instants: avoid timezone shifts.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s.includes('T') || s.includes('Z') ? s : s.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return s;
  const tag = INTL_TAG[i18n.global.locale.value] || 'en-ZA';
  try {
    return new Intl.DateTimeFormat(tag, opts).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-ZA', opts).format(d);
  }
}

export const formatDateTime = (v) => formatDate(v, { dateStyle: 'medium', timeStyle: 'short' });

/** Translate params coming from the server: stage names, statuses, dates. */
export function translateParams(params = {}) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (typeof v === 'string' && STAGE_KEYS[v]) out[k] = stageLabel(v);
    else if (k === 'status' && typeof v === 'string') out[k] = offerLabel(v);
    else if ((k === 'at') && typeof v === 'string') out[k] = formatDateTime(v);
    else if (k === 'date' && typeof v === 'string') out[k] = v.length > 10 ? formatDateTime(v) : formatDate(v);
    else out[k] = v;
  }
  return out;
}

/** Translate a server notification {key, params}. */
export const notificationText = (n) => t(n.key, translateParams(n.params));

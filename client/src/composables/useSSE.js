import { onBeforeUnmount, ref } from 'vue';
import { authHeaders } from './session';

// Every event name the server may push on /api/stream.
const EVENTS = [
  'ready',
  'notification',
  'birthday',
  'candidate:updated',
  'scorecard:updated',
  'interview:scheduled',
  'interview:updated',
  'feed:new',
  'feed:like',
  'events:updated',
  'certificates:updated',
  'recruiters:pending',
  'user:updated',
  'practice:updated',
];

let source = null;
let wanted = false;        // should this tab be connected?
let everOpened = false;    // first open vs. a reconnect
let retryTimer = null;
let retryDelay = 1000;
const handlers = new Map(); // event -> Set<fn>
export const sseConnected = ref(false);

function dispatch(event, data) {
  const set = handlers.get(event);
  if (set) for (const fn of [...set]) {
    try { fn(data); } catch (e) { console.error(`[sse] ${event} handler failed`, e); }
  }
}

/**
 * EventSource can't send this tab's Authorization header, so each connection
 * first swaps the tab's session for a one-minute ticket. Every reconnect gets
 * a fresh ticket, which is why we reconnect by hand instead of letting
 * EventSource retry with an expired one.
 */
async function open() {
  if (!wanted || source) return;
  let url = '/api/stream';
  try {
    const res = await fetch('/api/stream/ticket', { method: 'POST', headers: authHeaders(), credentials: 'same-origin' });
    if (res.status === 401) { wanted = false; return; } // signed out: stop trying
    if (res.ok) url += `?ticket=${encodeURIComponent((await res.json()).ticket)}`;
  } catch {
    scheduleRetry();
    return;
  }
  if (!wanted) return;

  const es = new EventSource(url, { withCredentials: true });
  source = es;
  es.onopen = () => {
    sseConnected.value = true;
    retryDelay = 1000;
    // After a gap, events may have been missed: let every view refetch.
    if (everOpened) dispatch('resync', {});
    everOpened = true;
  };
  es.onerror = () => {
    sseConnected.value = false;
    es.close();
    if (source === es) source = null;
    scheduleRetry();
  };
  for (const name of EVENTS) {
    es.addEventListener(name, (e) => {
      let data = null;
      try { data = JSON.parse(e.data); } catch { data = e.data; }
      dispatch(name, data);
    });
  }
}

function scheduleRetry() {
  if (!wanted || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    open();
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, 15000);
}

export function connectSSE() {
  wanted = true;
  open();
}

export function disconnectSSE() {
  wanted = false;
  everOpened = false;
  clearTimeout(retryTimer);
  retryTimer = null;
  if (source) source.close();
  source = null;
  sseConnected.value = false;
}

export function onSSE(event, fn) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event).add(fn);
  return () => handlers.get(event).delete(fn);
}

/** Subscribe for the lifetime of the calling component. */
export function useSSE(event, fn) {
  const off = onSSE(event, fn);
  onBeforeUnmount(off);
  return off;
}

/**
 * Keep a view live: run `load` whenever any of `events` arrives, and after
 * the stream reconnects (in case something happened while it was down).
 */
export function useLive(events, load) {
  const offs = [...events, 'resync'].map((e) => onSSE(e, () => { Promise.resolve(load()).catch(() => {}); }));
  onBeforeUnmount(() => offs.forEach((off) => off()));
}

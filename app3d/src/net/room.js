// One room of the realtime database: a stream in (EventSource; polling every POLL ms when it cannot open), small writes
// out. `data` is the room's tree as last heard: {p, s, flags, chests, t0, ctl}. As 충남 디오라마's Room.
import { net } from './config.js';

export const POLL = 1200, WAIT = 10e3;   // WAIT: a request without an answer by then has failed (weak Wi-Fi can leave one hanging for ever)
export const limit = () => globalThis.AbortSignal?.timeout?.(WAIT);

/** Put `v` at 'a/b/c' in `data` (null takes it out; '/' replaces everything), the way the stream's events say. */
export function setAt(data, path, v) {
  const keys = String(path).split('/').filter(Boolean);
  if (!keys.length) { for (const k in data) delete data[k]; Object.assign(data, v || {}); return; }
  let o = data;
  for (const k of keys.slice(0, -1)) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
  const last = keys[keys.length - 1];
  if (v === null || v === undefined) delete o[last]; else o[last] = v;
}

/**
 * openRoom(room, {fetch, EventSource, setInterval, clearInterval}) -> {data, loaded, close(), on(fn), put(path, v),
 * patch(path, v), del(path), get(path)}. on(fn): called with `data` after every change. put / patch / del resolve to the
 * Response (its `ok` says whether the rules took the write).
 */
export function openRoom(room, env = globalThis) {
  const base = `${net().rtdb}/rooms/${room}`, data = {}, subs = [], call = (url, o) => env.fetch(url, { ...o, signal: limit() });
  let es = null, poll = null, loaded = false, busy = false, shut = false;
  const fire = () => { loaded = true; for (const f of subs) f(data); };
  const read = async () => {
    if (busy) return;
    busy = true;
    try { const r = await call(base + '.json'); if (r.ok) { const v = await r.json(); if (poll) { setAt(data, '/', v); fire(); } } } catch { /* the next round tries again */ }
    busy = false;
  };
  const startPoll = () => { if (poll || shut) return; poll = env.setInterval(read, POLL); read(); };
  const stopPoll = () => { env.clearInterval(poll); poll = null; };
  const heard = (merge) => (e) => {
    const m = JSON.parse(e.data);
    if (merge) for (const k in m.data) setAt(data, m.path + '/' + k, m.data[k]); else setAt(data, m.path, m.data);
    fire();
  };
  try {
    es = new env.EventSource(base + '.json');
    es.addEventListener('put', heard(false)); es.addEventListener('patch', heard(true));
    es.onopen = stopPoll;
    es.onerror = () => { if (es.readyState === 2 || !loaded) es.close(); startPoll(); };   // else it reconnects by itself
  } catch { startPoll(); }
  env.setTimeout?.(() => { if (!loaded && !shut) { es?.close(); startPoll(); } }, WAIT - 2000);   // a stream that opens but brings nothing (some school networks hold it back)
  const send = (method, path, v) => call(`${base}/${path}.json`, { method, headers: { 'Content-Type': 'application/json' }, body: v === undefined ? undefined : JSON.stringify(v), keepalive: true });
  return {
    data, get loaded() { return loaded; },
    close() { shut = true; es?.close(); stopPoll(); },
    on: (f) => { subs.push(f); },
    put: (p, v) => send('PUT', p, v), patch: (p, v) => send('PATCH', p, v), del: (p) => send('DELETE', p),
    get: async (p) => { const r = await call(`${base}/${p}.json`); return r.ok ? r.json() : null; },
  };
}

export const SERVER_TIME = { '.sv': 'timestamp' };
const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** A random id of `n` letters and digits (a player is 10). */
export const randomId = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => LETTERS[b % 36]).join('');

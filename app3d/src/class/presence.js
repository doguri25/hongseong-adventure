// Where everyone is: this explorer's reports (position when it changes, the whole record now and then) and the friends',
// smoothed between two reports. Pure: no DOM, no three.js. Timing and shape as 충남 디오라마's.
import { SERVER_TIME } from '../net/room.js';
import { decodeAt } from './wire.js';

export const SEND = 360, IDLE = 4000, FULL = 20e3, STUCK = 3000, GONE = 15e3;
const JUMP = 1500, SPAN = [220, 900];   // m: farther than this at once is a jump; ms: how long one report's way takes
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * createPresence({room, me, now, wall, seen}) -> {friends (id -> friend), gone, join(at, who), report(at, who, force),
 * leave(), heard(p), step(), joined}. at: wire.js encodeAt; who: {n, c, t, e, sc, d, fin, tm?}; seen: friends are drawn
 * (동시접속): else positions go out only now and then. A friend: {id, n, c, t, e, sc, x, y, h, facing, mode, speed, ts}.
 */
export function createPresence({ room, me, now = () => performance.now(), wall = Date.now, seen = true }) {
  const friends = new Map(), gone = new Map();
  let joined = false, lastSend = -1e9, lastFull = -1e9, lastAt = '', lastWho = '', fullOnly = false, sending = false;
  const path = 'p/' + me;

  /** The first report, then the server's clock against ours (clock()). */
  async function join(at, who) {
    const { n, c } = who;
    try { await room.put(path, { ...at, n, c, t: -1, e: 0, ts: wall() }); } catch { /* the reports go on */ }
    joined = true;
    return clock();
  }
  /** What to add to this device's clock for the server's, or null while the server cannot be asked. */
  async function clock() {
    try { const r = await room.patch(path, { ts: SERVER_TIME }), v = r.ok ? await r.json() : null; if (typeof v?.ts === 'number') return v.ts - wall(); } catch { /* unknown */ }
    return null;
  }
  function report(at, who, force = false) {
    if (!joined) return false;
    const t = now(), key = JSON.stringify(at), meta = JSON.stringify(who);
    if (sending && t - lastSend > STUCK) sending = false;   // a request that never came back must not stop the reports
    if (!force && (sending || t - lastSend < SEND || ((!seen || key === lastAt) && t - lastSend < IDLE))) return false;
    const full = fullOnly || meta !== lastWho || t - lastFull > FULL, body = { ...at, ts: wall(), ...(full ? who : null) };
    if (full) lastFull = t;
    lastSend = t; lastAt = key; sending = true;
    room.patch(path, body).then((r) => { if (r?.ok === false) { if (!full) fullOnly = true; } else if (full) lastWho = meta; }).catch(() => {}).finally(() => { sending = false; });
    return true;
  }

  function heard(p = {}) {
    if (seen) for (const id in p) {
      const r = p[id];
      if (id === me || !r || typeof r.x !== 'number' || typeof r.z !== 'number') continue;
      let f = friends.get(id);
      if (!f) {
        if (gone.has(id) && gone.get(id) === r.ts) continue;   // still the record of one who left
        gone.delete(id);
        const at = decodeAt(r);
        friends.set(id, f = { id, ...at, from: at, to: at, t0: now(), span: 400, seen: now(), ts: undefined, speed: 0 });
      }
      if (r.ts !== f.ts) {
        const t = now(), to = decodeAt(r), d = Math.hypot(to.x - f.x, to.y - f.y);
        f.span = Math.max(SPAN[0], Math.min(SPAN[1], (t - f.seen) * 1.1));
        if (d > JUMP) Object.assign(f, to);
        f.from = { x: f.x, y: f.y, h: f.h, facing: f.facing }; f.to = to; f.t0 = t; f.mode = to.mode; f.seen = t; f.ts = r.ts;
        f.speed = d > JUMP ? 0 : (Math.hypot(to.x - f.x, to.y - f.y) / f.span) * 1000;
      }
      Object.assign(f, { n: String(r.n ?? f.n ?? '').slice(0, 6), c: r.c | 0, t: Number.isFinite(+r.t) ? +r.t : -1, e: +r.e || 0, sc: +r.sc || 0 });
    }
    prune(p);
  }
  function prune(p = room.data.p || {}) {
    const t = now();
    for (const [id, f] of friends) if (!p[id] || t - f.seen > GONE) { if (p[id]) gone.set(id, f.ts); friends.delete(id); }
    for (const id of gone.keys()) if (!p[id]) gone.delete(id);
  }
  /** Move every friend to where they are now (once a frame). */
  function step() {
    const t = now();
    for (const f of friends.values()) {
      const k = Math.min(1, (t - f.t0) / f.span), a = f.from, b = f.to;
      f.x = a.x + (b.x - a.x) * k; f.y = a.y + (b.y - a.y) * k; f.h = a.h + (b.h - a.h) * k;
      f.facing = a.facing + wrap(b.facing - a.facing) * Math.min(1, k * 1.6);
      f.moving = k < 1 && f.speed > 4;
    }
  }
  return {
    friends, gone, join, clock, report, heard, prune, step,
    get joined() { return joined; }, set joined(v) { joined = v; },
    leave() { joined = false; return room.del(path).catch(() => {}); },
  };
}

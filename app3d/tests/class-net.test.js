// The class connection (src/net, src/class/presence.js) against a stand-in for the two services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './fake-rtdb.mjs';
import { openRoom, setAt, randomId, SERVER_TIME } from '../src/net/room.js';
import { sendScore, loadScores, liveRows, rankOf, scoreId } from '../src/net/scores.js';
import { createPresence, GONE } from '../src/class/presence.js';
import { encodeAt } from '../src/class/wire.js';

// the browser's EventSource, as far as room.js uses it
class Source {
  constructor(url) { this.readyState = 0; this.on = {}; this.stop = new AbortController(); this.run(url); }
  addEventListener(k, f) { this.on[k] = f; }
  async run(url) {
    try {
      const r = await fetch(url, { headers: { Accept: 'text/event-stream' }, signal: this.stop.signal }); this.readyState = 1; this.onopen?.();
      let buf = ''; const dec = new TextDecoder();
      for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = /event: (\w+)\ndata: ([\s\S]*)/.exec(buf.slice(0, i)); buf = buf.slice(i + 2); if (m) this.on[m[1]]?.({ data: m[2] }); } }
    } catch { /* closed */ }
    if (this.readyState !== 2) { this.readyState = 2; this.onerror?.(); }
  }
  close() { this.readyState = 2; this.stop.abort(); }
}
const env = (ES = Source) => ({ fetch: (...a) => fetch(...a), EventSource: ES, setInterval: (f) => setInterval(f, 40), clearInterval });
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited in vain: ' + f); await new Promise((r) => setTimeout(r, 10)); } };
let server;
test.before(async () => { server = await start(); globalThis.__HS_NET = server.net; });
test.after(() => { delete globalThis.__HS_NET; return server.close(); });

test('setAt puts, merges and takes out', () => {
  const d = { p: { a: { x: 1 } } };
  setAt(d, '/p/b', { x: 2 }); setAt(d, '/p/a/x', 5); setAt(d, '/p/a', null); assert.deepEqual(d, { p: { b: { x: 2 } } });
  setAt(d, '/', { t0: 1 }); assert.deepEqual(d, { t0: 1 }); setAt(d, '/', null); assert.deepEqual(d, {});
});

for (const [how, ES] of [['the stream', Source], ['polling, where a school network refuses the stream', class { constructor() { throw new Error('no'); } }]]) {
  test(`two explorers and a teacher hear each other by ${how}`, async (t) => {
    const code = 'HS' + how.length, a = openRoom(code, env(ES)), b = openRoom(code, env(ES));
    t.after(() => { a.close(); b.close(); });   // also when it fails: an open room would keep the test run waiting for ever
    await until(() => a.loaded && b.loaded);
    await a.put('p/one', { x: 1, z: 2, n: '누리' }); await until(() => b.data.p?.one?.n === '누리');
    await b.patch('p/one', { x: 7 }); await until(() => a.data.p?.one?.x === 7 && a.data.p.one.n === '누리');
    assert.equal((await a.put('flags/3', { n: '가', c: 1 })).ok, true); assert.equal((await b.put('flags/3', { n: '나', c: 1 })).ok, false, 'first come');
    await b.put('t0', SERVER_TIME); assert.ok(Math.abs((await a.get('t0')) - Date.now()) < 2000);
    await a.del('p/one'); await until(() => !b.data.p?.one);
  });
}

test('friends move smoothly from report to report, vanish when they leave or fall silent', async (test) => {
  const room = openRoom('HSMOVE', env()), other = openRoom('HSMOVE', env()); let t = 0;
  test.after(() => { room.close(); other.close(); });
  await until(() => room.loaded && other.loaded);
  const A = createPresence({ room, me: 'aaaaaaaaaa', now: () => t }), B = createPresence({ room: other, me: 'bbbbbbbbbb', now: () => t, wall: () => Date.now() - 5000 });
  const at = (x, mode = 'walk') => encodeAt({ x, y: 500, h: 12, facing: 1.6, heading: 1.6, mode }), who = { n: '하늘', c: 12, t: -1, e: 0, sc: 40, d: 1, fin: 0 };
  assert.ok(Math.abs((await B.join(at(100), who)) - 5000) < 500, 'the clock that is five seconds slow is corrected');
  assert.equal(await createPresence({ room: { put: async () => { throw new Error('offline'); }, patch: async () => { throw new Error('offline'); } }, me: 'cccccccccc' }).join(at(1), who), null, 'unknown, to be asked again');
  await until(() => room.data.p?.bbbbbbbbbb); A.heard(room.data.p);
  const f = A.friends.get('bbbbbbbbbb'); assert.deepEqual([f.n, f.c, f.x], ['하늘', 12, 100]);
  t = 400; assert.equal(B.report(at(140, 'bike'), who), true); assert.equal(B.report(at(150, 'bike'), who), false, 'not so soon');
  await until(() => room.data.p?.bbbbbbbbbb?.x === 14); A.heard(room.data.p);
  t = 600; A.step(); assert.ok(f.x > 105 && f.x < 139, String(f.x)); assert.equal(f.mode, 'bike'); assert.equal(f.moving, true);
  t = 1400; A.step(); assert.ok(Math.abs(f.x - 140) < 1e-9); assert.equal(f.sc, 40);
  t = 1400 + GONE + 1; A.heard(room.data.p); assert.equal(A.friends.size, 0); A.heard(room.data.p); assert.equal(A.friends.size, 0, 'a dead record stays out');
  t += 400; await new Promise((r) => setTimeout(r, 20)); B.report(at(200), who); await until(() => room.data.p?.bbbbbbbbbb?.x === 20); A.heard(room.data.p); assert.equal(A.friends.size, 1, 'and back');
  await B.leave(); await until(() => !room.data.p?.bbbbbbbbbb); A.heard(room.data.p || {}); assert.equal(A.friends.size, 0);
});

test('results are saved once, listed best first, and those still playing are ranked with them', async () => {
  const me = randomId(); assert.match(me, /^[a-z0-9]{10}$/); assert.equal(scoreId(me).length, 15);
  const rec = { id: scoreId(me), room: 'HSSCORE', mode: 'm3홍성읍', name: '누리', score: 420, time: 300, done: 5 };
  await sendScore(rec); await sendScore(rec); await sendScore({ ...rec, id: scoreId('bbbbbbbbbb'), name: '하늘', time: 200 });
  const rows = await loadScores('HSSCORE'); assert.deepEqual(rows.map((r) => [r.name, r.score, r.time]), [['하늘', 420, 200], ['누리', 420, 300]]);
  assert.deepEqual(await loadScores('HSNONE'), []);
  const live = liveRows(rows, { [me]: { n: '누리', sc: 1 }, cccccccccc: { n: '바다', sc: 500, d: 2 }, dddddddddd: { n: '산', sc: 420, fin: 1, tm: 200 }, bad: { sc: 3 } }, {});
  assert.deepEqual(live.map((r) => [r.name, !!r.live]), [['바다', true], ['하늘', false], ['산', false], ['누리', false]]); assert.deepEqual(rankOf(live), [1, 2, 2, 4]);
  await assert.rejects(sendScore(rec, async () => ({ ok: false, status: 500 })));
});

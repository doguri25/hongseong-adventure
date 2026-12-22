// The class's score list: one write-once document per player in Cloud Firestore (REST), in the shape 충남 디오라마 uses.
import { net } from './config.js';
import { limit } from './room.js';

const NAME = 12, whole = (v) => Math.round(+v) || 0;
const nameOf = (s) => String(s || '').trim().slice(0, NAME) || '이름없음';
const byScore = (a, b) => b.score - a.score || a.time - b.time;
/** A player's score document: the player id lengthened to the 15 letters the rules ask for. */
export const scoreId = (me) => me + me.slice(0, 5);

/** Save one result {id, room, mode, name, score, time, done}; saved before counts as saved. Throws when it was refused. */
export async function sendScore(rec, fetcher = globalThis.fetch) {
  const { firestore, documents, key } = net(), str = (s) => ({ stringValue: String(s) }), int = (v) => ({ integerValue: String(whole(v)) });
  const body = { writes: [{
    update: { name: `${documents}/scores/${rec.id}`, fields: { room: str(rec.room), mode: str(rec.mode), name: str(rec.name), score: int(rec.score), time: int(rec.time), done: int(rec.done) } },
    updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false },
  }] };
  const r = await fetcher(`${firestore}/${documents}:commit?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: limit() });
  if (r.ok) return;
  if (r.status === 409) { try { if ((await r.json()).error.status === 'ALREADY_EXISTS') return; } catch { /* some other clash */ } }
  throw new Error('save ' + r.status);
}

/** The room's saved results, best first: [{id, name, score, time, done, mode}]. */
export async function loadScores(room, fetcher = globalThis.fetch) {
  const { firestore, documents, key } = net();
  const q = { structuredQuery: { from: [{ collectionId: 'scores' }], where: { fieldFilter: { field: { fieldPath: 'room' }, op: 'EQUAL', value: { stringValue: room } } }, limit: 300 } };
  const r = await fetcher(`${firestore}/${documents}:runQuery?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q), signal: limit() });
  if (!r.ok) throw new Error('load ' + r.status);
  return (await r.json()).filter((x) => x?.document?.fields).map((x) => {
    const f = x.document.fields, s = (k) => (typeof f[k]?.stringValue === 'string' ? f[k].stringValue : ''), n = (k) => whole(f[k]?.integerValue ?? f[k]?.doubleValue);
    return { id: String(x.document.name).split('/').pop(), name: nameOf(s('name')), score: n('score'), time: Math.max(0, n('time')), done: n('done'), mode: s('mode') };
  }).sort(byScore);
}

/** The saved rows with everyone still playing (the room's `p` tree, and `cache`: those heard before) added; live: no result yet. */
export function liveRows(rows, p, cache) {
  const by = new Map(rows.map((r) => [r.id, r])), live = { ...(cache || {}), ...(p || {}) };
  for (const id in live) {
    const o = live[id], fid = scoreId(id);
    if (by.has(fid) || !o || typeof o.n !== 'string' || !Number.isFinite(+o.sc)) continue;
    by.set(fid, { id: fid, name: nameOf(o.n), score: whole(o.sc), time: o.fin ? Math.max(0, whole(o.tm)) : 1e9, done: +o.d || 0, live: !o.fin });
  }
  return [...by.values()].sort(byScore);
}

/** Each row's rank; equal score and time share one. */
export function rankOf(rows) {
  const out = [];
  rows.forEach((r, i) => { const q = rows[i - 1]; out.push(q && q.score === r.score && q.time === r.time ? out[i - 1] : i + 1); });
  return out;
}

// A stand-in for the two services class play talks to, for tests: the realtime database's REST (GET, PUT, PATCH, DELETE,
// the event stream, server timestamps, the write-once rules class play leans on) and Firestore's commit and runQuery.
// start() -> {url, tree, scores, net, close()}; put `net` in globalThis.__HS_NET (page: addInitScript).
import { createServer } from 'node:http';

const ONCE = [/^rooms\/\w+\/t0$/, /^rooms\/\w+\/flags\/\w+$/, /^rooms\/\w+\/chests\/[^/]+$/];
const stamp = (v) => (v && typeof v === 'object' ? (v['.sv'] === 'timestamp' ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stamp(x)]))) : v);

export async function start({ delay = 0 } = {}) {
  const tree = {}, scores = [], streams = new Set(), log = [];
  const at = (path) => path.split('/').filter(Boolean).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tree) ?? null;
  const set = (path, v) => {
    const keys = path.split('/').filter(Boolean), last = keys.pop(); let o = tree;
    for (const k of keys) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
    if (v === null) delete o[last]; else o[last] = v;
  };
  const tell = (path, type, data) => { for (const s of streams) if (('/' + path + '/').startsWith('/' + s.path + '/')) s.res.write(`event: ${type}\ndata: ${JSON.stringify({ path: '/' + path.slice(s.path.length + 1), data })}\n\n`); };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(204, head).end(); return; }
    let text = ''; for await (const c of req) text += c;
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const body = text ? JSON.parse(text) : null, send = (code, v) => res.writeHead(code, { ...head, 'Content-Type': 'application/json' }).end(JSON.stringify(v));
    if (url.pathname.endsWith(':commit')) {
      const { update, currentDocument } = body.writes[0];
      if (currentDocument?.exists === false && scores.some((s) => s.name === update.name)) return send(409, { error: { status: 'ALREADY_EXISTS' } });
      scores.push(update); return send(200, { writeResults: [{}] });
    }
    if (url.pathname.endsWith(':runQuery')) { const room = body.structuredQuery.where.fieldFilter.value.stringValue; return send(200, scores.filter((s) => s.fields.room.stringValue === room).map((document) => ({ document }))); }
    const path = decodeURIComponent(url.pathname).replace(/^\/|\.json$/g, '');
    if (req.method === 'GET') {
      if (!/event-stream/.test(req.headers.accept || '')) return send(200, at(path));
      res.writeHead(200, { ...head, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      const s = { path, res }; streams.add(s); req.on('close', () => streams.delete(s));
      res.write(`event: put\ndata: ${JSON.stringify({ path: '/', data: at(path) })}\n\n`);
      return;
    }
    log.push([req.method, path, body]);
    if (req.method === 'PUT') {
      if (ONCE.some((r) => r.test(path)) && at(path) !== null) return send(401, { error: 'Permission denied' });
      const v = stamp(body); set(path, v); tell(path, 'put', v); return send(200, v);
    }
    if (req.method === 'PATCH') { const v = stamp(body); for (const k in v) set(path + '/' + k, v[k]); tell(path, 'patch', v); return send(200, v); }
    if (req.method === 'DELETE') { set(path, null); tell(path, 'put', null); return send(200, null); }
    return send(405, null);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, tree, scores, log, at, net: { rtdb: url, firestore: url + '/v1' }, close: () => { for (const s of streams) s.res.end(); server.closeAllConnections?.(); return new Promise((r) => server.close(r)); } };
}
if (process.argv[1]?.endsWith('fake-rtdb.mjs')) start().then((s) => console.log(s.url));

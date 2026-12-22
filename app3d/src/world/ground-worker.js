// Paints ground tiles off the main thread. Protocol:
//   in : {type:'init', texts: [features.json, buildings.json, homes.json or null] or features and buildings, grid, data}  -> out {type:'unsupported'} when it cannot
//        {type:'drop'}: forget the tiles still waiting
//        {type:'paint', run, level, i, j, x0, y0, wx, wy, w, h, fine} -> out {...the same, type:'painted', bitmap}
import { decodeFeatures, decodeBuildings, decodeHomes } from '../data/decode.js';
import { paintRegion, makeMasks, makePatterns, makeIndex, pickIndex } from './paint.js';

let env = null;
const canvases = new Map();
const mk = (w, h) => new OffscreenCanvas(w, h);
const refuse = (e) => { env = null; self.postMessage({ type: 'unsupported', reason: String((e && e.message) || e) }); };

function init(m) {
  if (typeof OffscreenCanvas === 'undefined' || typeof DOMMatrix === 'undefined' || !mk(1, 1).getContext('2d')) throw new Error('unsupported');
  const [f, b, h] = (m.texts || []).map((t) => t && JSON.parse(t));
  const features = f ? decodeFeatures(f) : m.features, buildings = b ? [...decodeBuildings(b), ...(h ? decodeHomes(h) : [])] : m.buildings;
  env = { index: makeIndex(features, buildings), masks: makeMasks(m.grid, m.data, mk), patterns: makePatterns(mk), mk };
}

function paint(m) {
  const key = `${m.w}x${m.h}`; let c = canvases.get(key);
  if (!c) canvases.set(key, c = mk(m.w, m.h));
  paintRegion(c.getContext('2d'), m.x0, m.y0, m.wx, m.wy, { ...pickIndex(env.index, m.x0, m.y0, m.x0 + m.wx, m.y0 + m.wy), masks: env.masks, patterns: env.patterns, mk, fine: m.fine });
  const bitmap = c.transferToImageBitmap();
  self.postMessage({ ...m, type: 'painted', bitmap }, [bitmap]);
}

// The tiles wait here, not in the message queue, so that 'drop' can take back the ones no longer wanted.
const queue = [], next = new MessageChannel();
let going = false;
const go = () => { if (!going && queue.length) { going = true; next.port2.postMessage(0); } };
next.port1.onmessage = () => { going = false; const m = queue.shift(); if (m && env) { try { paint(m); } catch (err) { refuse(err); } } go(); };
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { try { init(m); } catch (err) { refuse(err); } }
  else if (m.type === 'drop') queue.length = 0;
  else { queue.push(m); go(); }
};

// Paints ground tiles off the main thread. Protocol:
//   in : {type:'init', texts: [features.json, buildings.json, homes.json or null] or features and buildings, grid, data}  -> out {type:'unsupported'} when it cannot
//        {type:'drop'}: forget the tiles still waiting
//        {type:'paint', run, level, i, j, x0, y0, wx, wy, w, h, fine, lines} -> out {...the same, type:'painted', pixels}
import { decodeFeatures, decodeBuildings, decodeHomes } from '../data/decode.js';
import { paintRegion, makeMasks, makePatterns, makeIndex, pickIndex } from './paint.js';

let env = null;
const canvases = new Map();
// painted by the processor, not the graphics card: there every tile would wait its turn behind the game's own frames
const mk = (w, h) => { const c = new OffscreenCanvas(w, h); c.getContext('2d', { willReadFrequently: true }); return c; };
const refuse = (e) => { env = null; self.postMessage({ type: 'unsupported', reason: String((e && e.message) || e) }); };

function init(m) {
  if (typeof OffscreenCanvas === 'undefined' || typeof DOMMatrix === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('unsupported');
  const [f, b, h] = (m.texts || []).map((t) => t && JSON.parse(t));
  const features = f ? decodeFeatures(f) : m.features, buildings = b ? [...decodeBuildings(b), ...(h ? decodeHomes(h) : [])] : m.buildings;
  env = { index: makeIndex(features, buildings), masks: makeMasks(m.grid, m.data, mk), patterns: makePatterns(mk), mk };
  for (const [c] of Object.values(env.patterns)) c.getContext('2d').getImageData(0, 0, 1, 1);   // drawn now, not when the first tile needs them
}

function paint(m) {
  const key = `${m.w}x${m.h}`; let c = canvases.get(key);
  if (!c) canvases.set(key, c = mk(m.w, m.h));
  paintRegion(c.getContext('2d'), m.x0, m.y0, m.wx, m.wy, { ...pickIndex(env.index, m.x0, m.y0, m.x0 + m.wx, m.y0 + m.wy), masks: env.masks, patterns: env.patterns, mk, fine: m.fine, lines: m.lines });
  // as plain numbers: making an ImageBitmap waits for the graphics card to finish the game's frame, for every tile
  const pixels = c.getContext('2d').getImageData(0, 0, m.w, m.h).data;
  self.postMessage({ ...m, type: 'painted', pixels }, [pixels.buffer]);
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

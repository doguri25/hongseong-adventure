// The game's height field in Node: heights.png decoded and the sea and lakes carved as main.js does at the start.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { terrariumHeight } from '../../app3d/src/data/decode.js';
import { HeightField, carveWater, shoreRamp } from '../../app3d/src/world/heightfield.js';
import { blocksWater } from '../../app2d/water.js';

/** 8-bit RGB(A), non-interlaced PNG -> {w, h, ch, data}. */
export function decodePng(buf) {
  let pos = 8, w = 0, h = 0, ch = 3; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); ch = body[9] === 6 ? 4 : 3; if (body[8] !== 8 || body[12] || (body[9] !== 2 && body[9] !== 6)) throw new Error('unsupported PNG'); }
    else if (type === 'IDAT') idat.push(body);
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? out[y * stride + i - ch] : 0, b = y ? out[(y - 1) * stride + i] : 0, c = i >= ch && y ? out[(y - 1) * stride + i - ch] : 0;
      let v = raw[src + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + i] = v & 255;
    }
  }
  return { w, h, ch, data: out };
}

export function loadField(dir, features) {
  const { grid } = JSON.parse(readFileSync(new URL('world.json', dir), 'utf8')), png = decodePng(readFileSync(new URL('heights.png', import.meta.url))), data = new Float32Array(grid.w * grid.h);
  for (let i = 0; i < data.length; i++) data[i] = terrariumHeight(png.data[i * png.ch], png.data[i * png.ch + 1], png.data[i * png.ch + 2]);
  const field = new HeightField(grid, data), sea = features.find((f) => f.tags.natural === 'water' && f.tags.water === 'sea'), lakes = features.filter((f) => f !== sea && blocksWater(f));
  carveWater(field, { sea }); shoreRamp(field, sea); carveWater(field, { sea: null, lakes });
  return field;
}

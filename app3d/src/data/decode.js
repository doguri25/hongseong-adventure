// Decoders for the compact county data written by tools/3d/prepare_world.py.
// Coordinates are game-frame metres (see ../frame.js); files store integer decimetres, delta-encoded.

export function terrariumHeight(r, g, b) {
  return r * 256 + g + b / 256 - 32768;
}

// heights.webp (tools/3d/shrink.py): px = RGBA pixels, each the step from what its neighbours suggest, + 128 in red (the
// low byte) and green (the high one, + 128); step: metres in one. -> Float32Array of metres, row 0 = north.
export function decodeSteps(px, w, h, step = 0.2) {
  const q = new Int32Array(w * h), out = new Float32Array(w * h);
  for (let j = 0, i = 0, k = 0; j < h; j++) for (let x = 0; x < w; x++, i++, k += 4) {
    const guess = j ? (x ? (q[i - 1] + q[i - w]) >> 1 : q[i - w]) : x ? q[i - 1] : 0;
    q[i] = guess + px[k] - 128 + (px[k + 1] - 128) * 256; out[i] = q[i] * step;
  }
  return out;
}

function walk(flat, q) {
  const pts = [];
  let x = 0, y = 0;
  for (let i = 0; i < flat.length; i += 2) {
    x += flat[i]; y += flat[i + 1];
    pts.push([x * q, y * q]);
  }
  return pts;
}

function boundsOf(pts) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of pts) {
    if (x < a) a = x; if (x > c) c = x;
    if (y < b) b = y; if (y > d) d = y;
  }
  return [a, b, c, d];
}

// A stream's line, bent softly through all of its points (they lie some 70 m apart): a curve with as much pull at each
// point as the shorter of its two sides allows, so that it never swings out.
const WATERWAYS = new Set(['river', 'canal', 'stream', 'drain', 'ditch']);
export function bend(pts, step = 14) {
  if (pts.length < 3) return pts;
  const n = pts.length, len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), out = [pts[0]];
  const pull = pts.map((p, i) => {
    if (!i || i === n - 1) return [0, 0];
    const a = pts[i - 1], b = pts[i + 1], l = len(a, b) || 1, m = Math.min(len(a, p), len(p, b)); return [(b[0] - a[0]) / l * m, (b[1] - a[1]) / l * m];
  });
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i], k = Math.min(6, Math.ceil(len(a, b) / step));
    for (let j = 1; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2;
      out.push([0, 1].map((c) => a[c] * (1 - h2) + b[c] * h2 + pull[i - 1][c] * h1 + pull[i][c] * h3));
    }
    out.push(b);
  }
  return out;
}

export function decodeFeatures(json) {
  const q = json.q ?? 0.1;
  return json.items.map((it) => {
    const raw = walk(it.p, q), points = WATERWAYS.has(it.t.waterway) && it.k !== 'water' ? bend(raw) : raw;
    return { kind: it.k, tags: it.t, points, holes: (it.h || []).map((h) => walk(h, q)), bounds: boundsOf(points) };
  });
}

// homes.json (tools/3d/prepare_homes.mjs): [{kind, h, ring, bounds, deco}], the first `real` from real footprints, the
// rest decoration. h: wall height (m); rings have no repeated end.
export function decodeHomes(json) {
  const q = json.q ?? 0.1;
  return json.items.map((it, i) => {
    const ring = walk(it.slice(2), q);
    return { kind: json.kinds[it[0]], h: it[1] * q, ring, bounds: boundsOf(ring), deco: i >= json.real };
  });
}

export function decodeBuildings(json) {
  const q = json.q ?? 0.1;
  return json.items.map((it) => {
    const ring = walk(it.p, q);
    return { id: it.id, tags: it.t, ring, bounds: boundsOf(ring) };
  });
}

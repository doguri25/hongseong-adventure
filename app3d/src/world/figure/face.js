// The faces: eyes, brows, mouth and blush drawn on a canvas and laid on the front of the head as a decal. Four frames in
// a 2 x 2 sheet: open, blink, happy (^ ^) and talk. Drawn from the 2D character sheets.
import * as THREE from 'three';

export const FACES = { open: [0, 0], blink: [1, 0], happy: [0, 1], talk: [1, 1] };
const S = 512;   // one frame, FACE_W metres across
export const FACE_W = 11.4, FACE_H = 11.4;

function ellipse(g, x, y, rx, ry, fill, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
function stroke(g, w, color, path) { g.beginPath(); path(g); g.lineWidth = w; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }

function eye(g, side, f, frame) {
  const x = 256 + side * f.eyeX, y = f.eyeY, w = f.eyeW, h = f.eyeH, line = f.line;
  if (frame === 'blink') { stroke(g, 11, line, (c) => { c.moveTo(x - w * 1.05, y + h * 0.3); c.quadraticCurveTo(x, y + h * 0.75, x + w * 1.05, y + h * 0.3); }); return; }
  if (frame === 'happy') { stroke(g, 13, line, (c) => { c.moveTo(x - w * 1.1, y + h * 0.42); c.quadraticCurveTo(x, y - h * 0.75, x + w * 1.1, y + h * 0.42); }); return; }
  if (f.white) ellipse(g, x, y, w * 1.18, h * 1.04, '#fffdf6');
  // iris: dark at the top, warm at the bottom
  const gr = g.createLinearGradient(0, y - h, 0, y + h);
  gr.addColorStop(0, f.iris[0]); gr.addColorStop(0.5, f.iris[1]); gr.addColorStop(1, f.iris[2]);
  ellipse(g, x, y, w, h, line); ellipse(g, x, y + 2, w - 5, h - 5, gr);
  ellipse(g, x, y - h * 0.05, w * 0.48, h * 0.5, f.pupil);
  ellipse(g, x, y + h * 0.62, w * 0.55, h * 0.2, f.glint);
  ellipse(g, x - w * 0.3, y - h * 0.42, w * 0.36, h * 0.27, '#ffffff'); ellipse(g, x + w * 0.36, y + h * 0.3, w * 0.17, h * 0.13, 'rgba(255,255,255,.9)');
  // the upper lash line, thicker toward the outside
  stroke(g, 12, line, (c) => { c.moveTo(x - side * w * 1.02, y - h * 0.62); c.quadraticCurveTo(x, y - h * 1.24, x + side * w * 1.12, y - h * 0.5); });
  if (f.lashes) stroke(g, 8, line, (c) => { c.moveTo(x + side * w * 1.08, y - h * 0.55); c.lineTo(x + side * w * 1.5, y - h * 0.82); });
}

function mouth(g, f, frame) {
  const y = f.mouthY, w = f.mouthW;
  if (f.snout) { stroke(g, 8, f.line, (c) => { c.moveTo(256 - w, y - 4); c.quadraticCurveTo(256 - w * 0.5, y + 13, 256, y); c.quadraticCurveTo(256 + w * 0.5, y + 13, 256 + w, y - 4); }); if (frame !== 'happy' && frame !== 'talk') return; }
  const open = frame === 'talk' ? 1 : frame === 'happy' ? 1.25 : f.smile;
  if (open <= 0) { stroke(g, 8, f.lip, (c) => { c.moveTo(256 - w, y); c.quadraticCurveTo(256, y + w * 0.62, 256 + w, y); }); return; }
  const d = (f.snout ? 20 : 34) * open, top = f.snout ? y + 7 : y, k = f.snout ? w * 0.55 : w;
  const lips = () => { g.beginPath(); g.moveTo(256 - k, top); g.quadraticCurveTo(256, top + 9, 256 + k, top); g.bezierCurveTo(256 + k * 0.95, top + d * 1.45, 256 - k * 0.95, top + d * 1.45, 256 - k, top); g.closePath(); };
  lips(); g.fillStyle = '#8e2f2c'; g.fill();
  g.save(); g.clip(); ellipse(g, 256, top + d * 1.18, k * 0.7, d * 0.46, '#ef7f7a'); g.restore();
  lips(); g.lineWidth = 6; g.strokeStyle = f.lip; g.lineJoin = 'round'; g.stroke();
}

function drawFrame(g, f, frame) {
  if (f.mask) f.mask(g);
  if (f.blush) for (const s of [-1, 1]) {
    const x = 256 + s * f.blushX, gr = g.createRadialGradient(x, f.blushY, 2, x, f.blushY, 40);
    gr.addColorStop(0, f.blush); gr.addColorStop(1, 'rgba(255,140,120,0)'); g.fillStyle = gr; g.fillRect(x - 40, f.blushY - 40, 80, 80);
  }
  if (f.wrinkles) for (const s of [-1, 1]) stroke(g, 4, 'rgba(150,90,60,.55)', (c) => { c.moveTo(256 + s * 58, f.mouthY - 16); c.quadraticCurveTo(256 + s * 72, f.mouthY + 4, 256 + s * 62, f.mouthY + 20); });
  for (const s of [-1, 1]) {
    eye(g, s, f, frame);
    const by = f.eyeY - f.eyeH - f.browUp - (frame === 'happy' ? 8 : 0), bx = 256 + s * f.eyeX;
    if (f.brow) stroke(g, f.browW, f.brow, (c) => { c.moveTo(bx - s * 26, by + 2); c.quadraticCurveTo(bx + s * 4, by - 13, bx + s * 30, by + 7); });
  }
  if (f.nose) stroke(g, 6, f.nose, (c) => { c.moveTo(252, f.eyeY + f.eyeH * 0.98); c.quadraticCurveTo(257, f.eyeY + f.eyeH * 1.12, 262, f.eyeY + f.eyeH * 0.98); });
  if (f.beard) f.beard(g);
  mouth(g, f, frame);
  if (f.over) f.over(g);
}

export const FACE = {
  eyeX: 112, eyeY: 300, eyeW: 41, eyeH: 58, iris: ['#3a1c10', '#7a3f1f', '#c9813f'], pupil: '#231008', glint: 'rgba(255,206,140,.75)', line: '#3a1d14', white: true, lashes: false,
  brow: '#6d3f25', browW: 9, browUp: 26, nose: 'rgba(205,120,90,.85)', mouthY: 374, mouthW: 27, smile: 1, lip: '#8a3a2c', blush: 'rgba(255,132,112,.62)', blushX: 176, blushY: 366,
};

/** The sheet of the four frames; size: pixels across one frame. */
export function faceTexture(face = {}, size = S) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const g = c.getContext('2d'), f = { ...FACE, ...face };
  g.scale(size / S, size / S);
  for (const [name, [i, j]] of Object.entries(FACES)) { g.save(); g.beginPath(); g.rect(i * S, j * S, S, S); g.clip(); g.translate(i * S, j * S); drawFrame(g, f, name); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(0.5, 0.5); t.anisotropy = 4;
  return t;
}
export const showFace = (t, name) => { const [i, j] = FACES[name] || FACES.open; t.offset.set(i * 0.5, j === 0 ? 0.5 : 0); };

/** The decal's geometry: the front of the head `surface(dir, out)`, a hair above it, with the frame laid on flat from the front. */
export function faceGeometry(surface, centreY, { lift = 1.012, spanX = 1.15, up = 0.62, down = 0.86, cols = 24, rows = 20 } = {}) {
  const pos = [], uv = [], idx = [], d = new THREE.Vector3(), p = new THREE.Vector3();
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const az = (c / cols - 0.5) * 2 * spanX, el = up + (r / rows) * (-down - up);
    surface(d.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), p);
    pos.push(p.x * lift, centreY + p.y * lift, p.z * lift);
    // seen from the front the figure's right hand (+X) is on the viewer's left
    uv.push(0.5 - (p.x * lift) / FACE_W, 0.5 + (p.y * lift) / FACE_H);
  }
  const w = cols + 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * w + c, b = a + 1, e = a + w, f = e + 1; idx.push(a, b, e, b, f, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

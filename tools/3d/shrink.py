#!/usr/bin/env python3
"""Small copies of two heavy files, for a quicker start of the 3D game. Run from the repository root:  python3 tools/3d/shrink.py

  heights.png (Terrarium, 2.3 MB)  ->  app3d/public/data/heights.webp
      whole steps of 0.2 m, each pixel (lossless) the difference from what its neighbours suggest + 128: red the low
      byte, green the few that need more (+ 128)
      (app3d/src/data/decode.js decodeSteps undoes it)
  the villagers' two drawings (app2d/assets, 3.7 MB) -> app3d/src/assets/people.webp + people-cells.js
      only the twelve figures the 3D shows, cut out, 320 px tall
"""
import os
import re
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DATA, ASSETS = os.path.join(ROOT, 'app3d/public/data'), os.path.join(ROOT, 'app3d/src/assets')
STEP, LOW = 0.2, -12.0   # m; the sea floor is flattened below LOW (nobody sees it: the sea is carved to its own depth)


def heights():
    im = np.asarray(Image.open(os.path.join(ROOT, 'tools/3d/heights.png')).convert('RGB')).astype(np.int64)
    h = np.maximum(im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768, LOW)
    q = np.round(h / STEP).astype(np.int64)
    guess = np.zeros_like(q)
    guess[0, 1:], guess[1:, 0] = q[0, :-1], q[:-1, 0]
    guess[1:, 1:] = (q[1:, :-1] + q[:-1, 1:]) // 2
    r = q - guess + 128
    rgb = np.dstack([r & 255, (r >> 8) + 128, np.zeros_like(r)]).astype(np.uint8)
    out = os.path.join(DATA, 'heights.webp')
    Image.fromarray(rgb).save(out, lossless=True, quality=60, method=4)
    assert (np.asarray(Image.open(out).convert('RGB')) == rgb).all()
    print('heights.webp', os.path.getsize(out) // 1024, 'KB; largest error', round(float(np.abs(q * STEP - h).max()), 3), 'm')


def cut(im, box):
    a = np.asarray(im.crop(box).convert('RGB')).astype(int)
    key = (a[..., 0] > 160) & (a[..., 2] > 160) & (a[..., 1] < 120) & (a[..., 0] - a[..., 1] > 80) & (a[..., 2] - a[..., 1] > 80)   # app2d/sprites.js isChroma
    # what the magenta behind bled into the edge: no more red and blue than the green allows next to it
    near = key.copy()
    for d in (1, 2):
        for ax in (0, 1):
            near |= np.roll(key, d, ax) | np.roll(key, -d, ax)
    spill = near & ~key & (np.minimum(a[..., 0], a[..., 2]) > a[..., 1])
    for c in (0, 2):
        a[..., c] = np.where(spill, np.minimum(a[..., c], a[..., 1] + 24), a[..., c])
    rgba = np.dstack([a, np.where(key, 0, 255)]).astype(np.uint8)
    ys, xs = np.where(~key)
    return Image.fromarray(rgba).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def people(tall=320, gap=4):
    npc, atlas = (Image.open(os.path.join(ROOT, 'app2d/assets', n)) for n in ('npc-v12.png', 'game-sprites-chroma-atlas.png'))
    cells = dict(re.findall(r'"([a-z-]+)": \[([\d, ]+)\]', open(os.path.join(ROOT, 'app2d/sprite-cells.js'), encoding='utf-8').read()))
    figures = {}
    for i, role in enumerate(['police', 'firefighter', 'storyteller', 'forest', 'birds', 'farmer', 'vendor', 'station']):
        c, r, w, h = i % 4, i // 4, npc.width, npc.height
        figures['resident-' + role] = cut(npc, (round(c * w / 4), round(r * h / 2), round((c + 1) * w / 4), round((r + 1) * h / 2)))
    for name in ('local-guide', 'museum-guide', 'farmer', 'harbor-worker'):
        x, y, w, h = map(int, cells[name].split(','))
        figures[name] = cut(atlas, (x, y, x + w, y + h))
    figures = {n: f.resize((round(f.width * tall / f.height), tall), Image.LANCZOS) for n, f in figures.items()}
    names, rows, y, width, boxes = list(figures), 2, 0, 0, {}
    for k in range(rows):
        x = 0
        for n in names[k * 6:(k + 1) * 6]:
            boxes[n] = [x, y, figures[n].width, tall]
            x += figures[n].width + gap
        width, y = max(width, x), y + tall + gap
    sheet = Image.new('RGBA', (width, y))
    for n, (x, yy, _, _) in boxes.items():
        sheet.paste(figures[n], (x, yy))
    out = os.path.join(ASSETS, 'people.webp')
    sheet.save(out, quality=88, alpha_quality=95, method=6)
    with open(os.path.join(ASSETS, 'people-cells.js'), 'w', encoding='utf-8') as f:
        f.write('// Made by tools/3d/shrink.py: where each villager stands on people.webp, [x, y, w, h] in pixels.\n')
        f.write(f'export const PEOPLE_SIZE = [{width}, {y}];\nexport const PEOPLE_CELLS = {{\n')
        f.write(''.join(f"  '{n}': {b},\n" for n, b in boxes.items()) + '};\n')
    print('people.webp', os.path.getsize(out) // 1024, 'KB', sheet.size)


heights()
people()

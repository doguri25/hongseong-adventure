import test from 'node:test';
import assert from 'node:assert/strict';
import { outfitColors, OUTFIT_COLORS, mixHex } from '../src/world/outfit.js';
import { WARDROBE_ITEMS, OUTFIT_FILTERS } from '#game/wardrobe.js';
import { LOOKS } from '../src/world/figure/looks.js';

test('every 탐험복 of the 2D shop has its shop colour, and default none', () => {
  assert.deepEqual(Object.keys(OUTFIT_COLORS), Object.keys(OUTFIT_FILTERS).filter((id) => id !== 'default'));
  for (const item of WARDROBE_ITEMS.filter((i) => i.slot === 'outfit' && i.color)) assert.equal('#' + OUTFIT_COLORS[item.value].toString(16).padStart(6, '0'), item.color.toLowerCase(), item.value);
  for (const id of ['default', '', undefined, null, 'constructor', 'gone']) assert.deepEqual(outfitColors(id, LOOKS.explorer.palette), {}, String(id));
});

test('an outfit repaints clothes the look has, never skin, hair or fur', () => {
  for (const look of Object.values(LOOKS)) for (const id of Object.keys(OUTFIT_COLORS)) {
    const c = outfitColors(id, look.palette);
    for (const [slot, hex] of Object.entries(c)) {
      assert.ok(slot in look.palette, `${look.id}: ${slot}`);
      assert.ok(Number.isInteger(hex) && hex >= 0 && hex <= 0xffffff, `${slot} ${hex}`);
      assert.ok(!/skin|hair|fur|cream|nose|ear/i.test(slot), slot);
    }
    assert.equal(c.vest, OUTFIT_COLORS[id]);
  }
});

test('mixHex goes channel by channel', () => {
  assert.equal(mixHex(0x102030, 0xffffff, 0), 0x102030); assert.equal(mixHex(0x102030, 0xa0b0c0, 1), 0xa0b0c0);
  assert.equal(mixHex(0x000000, 0xff8040, 0.5), 0x804020);
});

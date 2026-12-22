// 탐험복 on the 3D figures: the shop's own colour for each outfit (app2d/wardrobe.js WARDROBE_ITEMS) laid on the clothes
// of a look's palette (figure/looks.js). Skin, hair and fur keep their colours.
import { WARDROBE_ITEMS, OUTFIT_FILTERS } from '#game/wardrobe.js';

const GOLD = '#dba93c';   // 황금 탐험복: the one outfit the shop list gives no colour for
export const OUTFIT_COLORS = Object.fromEntries(Object.keys(OUTFIT_FILTERS).filter((id) => id !== 'default')
  .map((id) => [id, parseInt((WARDROBE_ITEMS.find((i) => i.slot === 'outfit' && i.value === id)?.color || GOLD).slice(1), 16)]));

/** a + (b - a) * k, channel by channel, on 0xrrggbb colours. */
export const mixHex = (a, b, k) => [16, 8, 0].reduce((o, s) => o | (Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s), 0);

/** The palette slots outfit `id` (or a plain 0xrrggbb: class play's clothes) repaints over `palette`; {} for 'default' and anything unknown. */
export function outfitColors(id, palette) {
  const main = typeof id === 'number' ? id : Object.hasOwn(OUTFIT_COLORS, id) ? OUTFIT_COLORS[id] : null;
  if (main === null) return {};
  const out = {
    vest: main, vestDark: mixHex(main, 0x000000, 0.28), scarf: mixHex(main, 0xffffff, 0.42), scarfDark: mixHex(main, 0x000000, 0.1), band: mixHex(main, 0x000000, 0.42),
    hat: mixHex(palette.hat, main, 0.26), hatSeam: mixHex(palette.hatSeam, main, 0.4), helmet: mixHex(palette.helmet, main, 0.12), helmetStripe: main,
  };
  return out;
}

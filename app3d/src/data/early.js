// The county's data files, asked for by the page's first small script (boot.js) while the game itself is still on its way.
export const FILES = [
  ['./data/world.json', 'json'], ['./data/features.json', 'json'], ['./data/buildings.json', 'json'], ['./data/heights.webp', 'blob'], ['./data/homes.json', 'json', true],   // true: the game can do without it
];
const asked = new Map();
export function askEarly() { for (const [url] of FILES) { const r = fetch(url); r.catch(() => {}); asked.set(url, r); } }
/** The answer to `url`: the early one (once), else a new request. */
export function answer(url) { const r = asked.get(url); asked.delete(url); return r || fetch(url); }

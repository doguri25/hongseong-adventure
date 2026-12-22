// build/footprints.json (tools/3d/fetch_footprints.py) + the county data -> app3d/public/data/homes.json (committed).
//   node tools/3d/prepare_homes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeFeatures, decodeBuildings } from '../../app3d/src/data/decode.js';
import { project } from '../../app3d/src/frame.js';
import { loadField } from './field.mjs';
import { roadClearance } from '../../app3d/src/sim/roads.js';
import { createCollider } from '../../app3d/src/sim/collider.js';
import { createForestDensity, createWaterTest } from '../../app3d/src/sim/lampspots.js';
import { RoadNavigator } from '../../app2d/navigation.js';
import { PLACES } from '../../app2d/content.js';
import { createNpcs } from '../../app2d/npcs.js';
import { createSite, realHomes, streetDensity, hamlets, farms, factories, encodeHomes } from './homes.mjs';

const root = new URL('../../', import.meta.url), json = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5) + ' s ', ...a);
const features = decodeFeatures(json('app3d/public/data/features.json')), old = decodeBuildings(json('app3d/public/data/buildings.json')).filter((b) => b.ring.length >= 4).map((b) => b.ring);
const raw = json('build/footprints.json'), field = loadField(new URL('app3d/public/data/', root), features);
const places = PLACES.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat) && !p.remote).map((p) => { const point = project([p.lon, p.lat]); return { ...p, point, x: point[0], y: point[1] }; });
const spots = createNpcs(places, new RoadNavigator(features), project).map((n) => n.point);
const isWater = createWaterTest(features, field), forest = createForestDensity(field, features, { clearance: roadClearance(features).clearance, collider: createCollider(old), isWater });
const site = createSite({ features, field, places, spots, isWater, forest }), town = streetDensity(features), stats = {};
for (const r of old) site.taken.add(r.slice(0, -1));
log('ready');
const rings = raw.rings.map((r) => r.map(project)), real = realHomes(rings, site, { major: town, stats });
log('real', real.length, 'of', rings.length, JSON.stringify(stats));
// where the source has nothing within ~1.5 km the land is bare: decoration, not data
const seen = new Map(); for (const r of rings) { const k = Math.floor(r[0][0] / 1000) + ':' + Math.floor(r[0][1] / 1000); seen.set(k, (seen.get(k) || 0) + 1); }
const bare = (x, y) => { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += seen.get((Math.floor(x / 1000) + i) + ':' + (Math.floor(y / 1000) + j)) || 0; return n < 12; };
const deco = [...hamlets(features, site, { bare, stats }), ...factories(features, site, { stats }), ...farms(features, site, { town, stats })];
log('decoration', deco.length, JSON.stringify(stats));
const out = encodeHomes(real, deco, { source: raw.source, release: raw.release }), text = JSON.stringify(out);
writeFileSync(new URL('app3d/public/data/homes.json', root), text);
log('homes.json', (text.length / 1024).toFixed(0), 'KB,', out.items.length, 'buildings');

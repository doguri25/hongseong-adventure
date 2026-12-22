# 3D data pipeline

`python3 tools/3d/prepare_world.py` regenerates `app3d/public/data/` (committed; deploy builds have no network).

Inputs: `app2d/map-county.json`, `spike/3d-naepo/data/{county,naepo}-buildings.geojson`, Terrarium tiles
(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/{x}/{y}.png`, cached in `build/dem-cache/`, gitignored).
Needs Python 3, Pillow, numpy, curl.

Outputs (game frame: x east, y south, metres from origin `[126.4, 36.69]`):

- `world.json`: bounds, origin, centre, start, height grid `{w,h,cell:25}`, `heightRange`, districts, county outline, terrain labels (x,y), credits.
- `features.json`: `{q, items:[{k,t,p,h?}]}`; `p` is delta-encoded integer decimetres (first pair absolute); kinds `road|water|waterway|rail|landuse|other`. Buildings excluded.
- `buildings.json`: game-map + county export + Naepo export buildings, deduplicated by OSM way id; the first source keeps the geometry and later sources fill in tags it lacks (`levels`, `height`, `name`, a specific `building` type over `yes`).
- `homes.json`: see below.
- `tools/3d/heights.png`: Terrarium-encoded RGB (`h = R*256 + G + B/256 - 32768`), row 0 = north edge, column 0 = west edge, 25 m cells, ocean keeps bathymetry. The game does not load it: `python3 tools/3d/shrink.py` makes `heights.webp` from it (0.2 m steps, lossless, a third of the size), and the villagers' sheet `app3d/src/assets/people.webp`.

## homes.json: what stands between the roads

```
python3 tools/3d/fetch_footprints.py     # Overture Maps -> build/footprints.json (gitignored); needs pyarrow, shapely
node tools/3d/prepare_homes.mjs          # + the county data -> app3d/public/data/homes.json (committed), about 4 s
```

`{q, kinds, real, source, release, items:[[kind, h, x, y, dx, dy, ...]]}`: ring deltas and `h` in units of `q` m, no
repeated end. The first `real` items are real footprints OpenStreetMap lacks (East Asian Buildings, Shi et al.,
[doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931), CC BY 4.0, as distributed by Overture Maps), squared up, moved up to
14 m or shrunk to clear the game's wider roads, and dropped where they overlap a building of `buildings.json`, water or a
villager. Their kinds and heights are guesses. The rest is **decoration**: hamlets where that source has nothing (about
x < 15 km: 갈산·서부·결성), greenhouses and barns on the fields, halls on industrial land. The rules are in
`tools/3d/homes.mjs`; rerun the second step after any change to `ROAD_WIDTH`, the features, the places or the villagers
(`app3d/tests/homes.test.js` fails until then). The game also starts without the file.

Decode in JS with `app3d/src/data/decode.js`.

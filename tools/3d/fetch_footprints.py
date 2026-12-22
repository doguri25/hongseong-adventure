"""Real building footprints that OpenStreetMap lacks, for the county box -> build/footprints.json (not committed).

Source: Overture Maps, theme=buildings, the rows whose dataset is CLSM (East Asian buildings, Shi et al.,
doi:10.5281/zenodo.8174931, CC BY 4.0). Rows from OpenStreetMap are left out: buildings.json has them.
Only the file footers and the row groups that meet the box are read (~10 MB of some 250 GB).
Needs: pip install pyarrow shapely.   python3 tools/3d/fetch_footprints.py [release]
Next step: node tools/3d/prepare_homes.mjs
"""
import io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import pyarrow.parquet as pq
import shapely.wkb

BASE = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
RELEASE = sys.argv[1] if len(sys.argv) > 1 else '2026-12-16.0'
PREFIX = f'release/{RELEASE}/theme=buildings/type=building/'
BOX = (126.4, 36.45, 126.79, 36.69)
CLSM = 'doi:10.5281/zenodo.8174931'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'build', 'footprints.json')


def get(key, a, b):
    for attempt in range(4):
        try:
            req = urllib.request.Request(BASE + key, headers={'Range': f'bytes={a}-{b}'})
            return urllib.request.urlopen(req, timeout=60).read()
        except OSError:
            if attempt == 3:
                raise


class Remote(io.RawIOBase):
    def __init__(self, key, size): self.key, self.size, self.pos = key, size, 0
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off + (0, self.pos, self.size)[whence]
        return self.pos
    def readinto(self, buf):
        n = min(len(buf), self.size - self.pos)
        if n <= 0: return 0
        data = get(self.key, self.pos, self.pos + n - 1)
        buf[:len(data)] = data
        self.pos += len(data)
        return len(data)


def groups(item):
    key, size = item
    n = int.from_bytes(get(key, size - 8, size - 5), 'little')
    meta = pq.ParquetFile(io.BytesIO(b'PAR1' + get(key, size - 8 - n, size - 1))).metadata
    cols = {meta.schema.column(i).path: i for i in range(meta.num_columns)}
    out = []
    for g in range(meta.num_row_groups):
        st = {c: meta.row_group(g).column(cols['bbox.' + c]).statistics for c in ('xmin', 'xmax', 'ymin', 'ymax')}
        if st['xmin'].min <= BOX[2] and st['xmax'].max >= BOX[0] and st['ymin'].min <= BOX[3] and st['ymax'].max >= BOX[1]:
            out.append((key, size, g))
    return out


listing = urllib.request.urlopen(BASE + '?list-type=2&prefix=' + PREFIX).read().decode()
files = [(k, int(s)) for k, s in re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)</Size>', listing)]
with ThreadPoolExecutor(32) as ex:
    hits = [h for hs in ex.map(groups, files) for h in hs]

items = []
for key, size, g in hits:
    rows = pq.ParquetFile(Remote(key, size)).read_row_group(g, columns=['id', 'geometry', 'bbox', 'sources']).to_pylist()
    for r in rows:
        b = r['bbox']
        if b['xmin'] > BOX[2] or b['xmax'] < BOX[0] or b['ymin'] > BOX[3] or b['ymax'] < BOX[1]: continue
        if r['sources'][0]['dataset'] != CLSM: continue
        geo = shapely.wkb.loads(r['geometry'])
        for poly in (geo.geoms if geo.geom_type == 'MultiPolygon' else [geo]):
            items.append([[round(x, 7), round(y, 7)] for x, y in poly.exterior.coords])
items.sort()   # a stable order whatever the release's own
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'release': RELEASE, 'source': CLSM, 'rings': items}, open(OUT, 'w'))
print(f'{len(items)} footprints from {len(hits)} row groups -> {os.path.relpath(OUT)}')

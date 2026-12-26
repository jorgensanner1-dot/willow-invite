"""Fills test/web with the generated files of the shell test: python make_data.py <test/web> <any .ttf or .otf> [<maplibre-gl npm package folder>]"""
import base64, hashlib, io, json, math, os, random, shutil, sys
import numpy as np
from PIL import Image

web, font = sys.argv[1], sys.argv[2]
for d in ('data', 'fonts', 'img'): os.makedirs(os.path.join(web, d), exist_ok=True)
put = lambda name, b: open(os.path.join(web, name), 'wb').write(b)
rnd = random.Random(1976)

rows, size = [], 20
while size < 5_700_000:
    r = {'id': len(rows), 'name': 'Spot %05d' % rnd.randrange(99999), 'lon': round(rnd.uniform(-94.1, -92.98), 6), 'lat': round(rnd.uniform(44.5, 45.1), 6), 'note': 'Größe ✓ river bend'}
    rows.append(r); size += len(json.dumps(r, ensure_ascii=False).encode()) + 1
big = json.dumps({'rows': rows}, ensure_ascii=False, separators=(',', ':')).encode()
tiles = rnd.randbytes(4_200_000)
put('data/big.json', big); put('data/tiles.pmtiles', tiles)
put('data/expected.json', json.dumps({'big': hashlib.sha256(big).hexdigest(), 'bigSize': len(big), 'tiles': hashlib.sha256(tiles).hexdigest(), 'tilesSize': len(tiles)}).encode())
put('data/add.wasm', bytes.fromhex('0061736d0100000001070160027f7f017f030201000707010361646400000a09010700200020016a0b'))

im = Image.new('RGBA', (32, 32), (134, 169, 178, 255))
for ext in ('png', 'webp'):
    b = io.BytesIO(); im.save(b, ext); put('img/dot.' + ext, b.getvalue())

from fontTools import subset
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern']
f = subset.load_font(font, o); s = subset.Subsetter(o); s.populate(text='Font from the APK: River 0123456789'); s.subset(f)
subset.save_font(f, os.path.join(web, 'fonts/test.woff2'), o)

# terrain for the MapLibre page: an invented valley between bluffs, as lossless WebP in "terrarium" coding
def height(lon, lat):
    c = 44.75 + 0.03 * np.sin((lon + 93.6) * 40)                       # winding valley axis
    d = np.abs(lat - c) * 111.0                                        # km from it
    return 210 + 75 / (1 + np.exp(-(d - 1.6) * 5)) + 6 * np.sin(lon * 900) * np.cos(lat * 1100)
n = 0
for z in (9, 10, 11, 12):
    k = 2 ** z
    tx = lambda lon: int((lon + 180) / 360 * k); ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k)
    for x in range(tx(-93.75), tx(-93.45) + 1):
        for y in range(ty(44.84), ty(44.66) + 1):
            px = (np.arange(256) + .5) / 256
            lon = (x + px) / k * 360 - 180; lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + px) / k))))
            v = height(*np.meshgrid(lon, lat)) + 32768
            rgb = np.stack([v // 256, v % 256, (v % 1) * 256], -1).astype('uint8')
            p = os.path.join(web, 'data/dem/%d/%d' % (z, x)); os.makedirs(p, exist_ok=True)
            Image.fromarray(rgb, 'RGB').save(os.path.join(p, '%d.webp' % y), lossless=True); n += 1
line = [[-93.76 + i * .005, round(44.75 + 0.03 * math.sin((-93.76 + i * .005 + 93.6) * 40), 6)] for i in range(70)]
put('data/river.geojson', json.dumps({'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString', 'coordinates': line}}).encode())
print(len(big), 'bytes of JSON,', n, 'terrain tiles')

if len(sys.argv) > 3:
    os.makedirs(os.path.join(web, 'maplibre'), exist_ok=True)
    for name in ('maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css'):
        shutil.copy(os.path.join(sys.argv[3], 'dist', name), os.path.join(web, 'maplibre', name))
    shutil.copy(os.path.join(sys.argv[3], 'LICENSE.txt'), os.path.join(web, 'maplibre', 'LICENSE.txt'))

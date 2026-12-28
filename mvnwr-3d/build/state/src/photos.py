# The areas of the public aerial photos, for the sharpest and the newest one at each place: web/data/photos.json.  photos.py <photos.json> [folder for the overviews]
# Borders in metres of UTM zone 15, the grid of the photo server. Where a photo ends inside of its county (a lake, a reservation) its area ends too; that is read from an overview of each photo.
import io, json, os, sys, geopandas as gpd, numpy as np, rasterio.features, rasterio.transform, requests, shapely
from PIL import Image
from scipy import ndimage
co = gpd.read_file('../../raw/county_tiger/tl.zip', where="STATEFP = '27'").to_crs(26915).set_index('NAME'); KEEP = sys.argv[2] if len(sys.argv) > 2 else '../../raw/photo_overviews'; os.makedirs(KEEP, exist_ok=True)
SEVEN = ['Anoka', 'Carver', 'Dakota', 'Hennepin', 'Ramsey', 'Scott', 'Washington']
# layer of the server, words for the credit, year, metres of one point, counties, and for which of the two choices: s sharpest, n newest; later ones lie above earlier ones.
# The photo of 2025 ends right at the Iowa and Canada lines, so close to the ground that of 2023 lies under it and fills the edge
L = [('fsa2023', 'U.S. Department of Agriculture', 2023, .3, None, 'n', 'close'), ('fsa2025', 'U.S. Department of Agriculture', 2025, .6, None, 'n'), ('fsa2023', 'U.S. Department of Agriculture', 2023, .3, None, 's'), ('met25', 'Metropolitan Council', 2025, .3048, SEVEN, 'sn'),
     ('carlton21', 'Carlton County', 2021, .1524, ['Carlton'], 's'), ('lake24', 'Lake County', 2024, .1524, ['Lake'], 's'), ('scott13', 'Scott County', 2013, .1524, ['Scott'], 's'), ('carv13', 'Carver County', 2013, .1524, ['Carver'], 's'), ('wash13', 'Washington County', 2013, .1524, ['Washington'], 's'),
     ('rams20', 'Ramsey County', 2020, .1524, ['Ramsey'], 's'), ('dak23', 'Dakota County', 2023, .1524, ['Dakota'], 's'), ('dak26', 'Dakota County', 2026, .1524, ['Dakota'], 'n'), ('hen18', 'Hennepin County', 2018, .0762, ['Hennepin'], 's'),
     ('mcle22', 'McLeod County', 2022, .1016, ['McLeod'], 's'), ('rice25', 'Rice County', 2025, .0762, ['Rice'], 'sn'), ('steele22', 'Steele County', 2022, .0762, ['Steele'], 's'), ('lesueur21', 'Le Sueur County', 2021, .0762, ['Le Sueur'], 's'),
     ('lyon24', 'Lyon County', 2024, .0762, ['Lyon'], 's'), ('doug22', 'Douglas County', 2022, .0508, ['Douglas'], 's'), ('wab25', 'Wabasha County', 2025, .0508, ['Wabasha'], 'sn')]
rings = lambda g, least=1e4: [np.array(r.coords)[:-1].round().astype(int).ravel().tolist() for p in getattr(g, 'geoms', [g]) for r in [p.exterior, *p.interiors] if shapely.Polygon(r).area > least]
area = lambda names: (co if names is None else co.loc[names]).geometry.union_all().buffer(61 if names is None else 12)      # neighbors overlap a little, so that no gap is left between them, and simplify() below cuts nothing off
def look(layer, b, res):
    """The pure white of a photo inside of a box, as shapes. A JPEG picture is not quite white within a few points of an edge, so the white grows there into what is nearly white."""
    w, h = int(np.ceil((b[2] - b[0]) / res)), int(np.ceil((b[3] - b[1]) / res)); f = os.path.join(KEEP, f'{layer}-{b[0]:.0f}-{b[3]:.0f}-{w}x{h}.jpg')
    if not os.path.exists(f):
        r = requests.get('https://imageserver.gisdata.mn.gov/cgi-bin/wms', params=dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', STYLES='', CRS='EPSG:26915', FORMAT='image/jpeg', LAYERS=layer, WIDTH=w, HEIGHT=h, BBOX=f'{b[0]},{b[3] - h * res},{b[0] + w * res},{b[3]}'), headers={'User-Agent': 'map-data-fetch/1.0'}, timeout=120)
        r.raise_for_status(); assert r.headers['content-type'].startswith('image/'); open(f, 'wb').write(r.content)
    low = np.asarray(Image.open(f).convert('RGB')).min(axis=2); m = ndimage.binary_dilation(ndimage.binary_opening(low > 249, iterations=2), iterations=14, mask=low > 212); T = rasterio.transform.from_origin(b[0], b[3], res, res)
    return [p.buffer(2.5 * res, join_style='mitre') for p in (shapely.geometry.shape(q) for q, v in rasterio.features.shapes(m.astype('uint8'), mask=m, transform=T)) if p.area > 1e5]
def white(layer, g):
    """The parts of an area of which the server has no photo: at least 0.1 square kilometres of pure white. A large area is looked at once more from closer by, where something is missing."""
    b = g.bounds; res = max(b[2] - b[0], b[3] - b[1]) / 3800; first = [p for p in look(layer, b, res) if p.intersection(g).area > 500]
    if not first or res < 60: return shapely.union_all(first) if first else None
    parts, step, W = [], 20, 74000
    for x in np.arange(b[0], b[2], W):
        for y in np.arange(b[1], b[3], W):
            box = shapely.box(x - 500, y - 500, x + W + 500, y + W + 500)
            if any(p.intersects(box) for p in first) and box.intersects(g): parts += look(layer, box.bounds, step)
    return shapely.union_all(parts)
out, shapes = [], []
for layer, who, year, m, names, use, *close in L:
    g = area(names); no = white(layer, g)
    if no is not None and no.intersects(g):
        before = g.area; g = g.difference(no); g = shapely.MultiPolygon([p for p in getattr(g, 'geoms', [g]) if p.area > 1e6]); print(f'{layer}: no photo in {(before - g.area) / 1e6:.1f} of {before / 1e6:.0f} square kilometres')
    g = shapely.simplify(g, 60 if names is None else 9); shapes.append(g)
    out.append({'layer': layer, 'who': who, 'year': year, 'metres': m, 'use': use, 'from': 1 if names or close else 0, 'box': [round(v) for v in g.bounds], 'rings': rings(g)})
# where the photos above a large one cover everything together, that one is not asked for: only groups of neighbors matter, a single county is seen by the app itself
for i, a in enumerate(out):
    if a['layer'] in ('fsa2023', 'fsa2025', 'met25') and i:
        a['under'] = {u: rings(shapely.simplify(shapely.MultiPolygon([p for p in getattr(g, 'geoms', [g]) if p.area > 2.2e9 and p.intersects(shapes[i])]).buffer(-10), 9), 30) for u in a['use'] for g in [shapely.union_all([shapes[j] for j in range(i + 1, len(out)) if u in out[j]['use'] and out[j]['layer'] != ('met25' if a['layer'] == 'met25' else '')])]}
json.dump(out, open(sys.argv[1], 'w'), separators=(',', ':')); print(len(out), 'photos,', os.path.getsize(sys.argv[1]) // 1000, 'kB,', sum(len(r) // 2 for a in out for r in a['rings']), 'corners;', {a['layer']: {u: [len(r) // 2 for r in v] for u, v in a['under'].items()} for a in out if 'under' in a})

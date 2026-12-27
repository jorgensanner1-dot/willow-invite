# Pieces of land with their owners, zoom 14 only (one step of the grid is 0.2 m there; the map enlarges it for closer views)
import pyogrio, json, os, subprocess, sys, time
import shapely, numpy as np
import re
ABBR = {'ST': 'St', 'DR': 'Dr', 'TR': 'Tr', 'CTR': 'Ctr', 'BLDG': 'Bldg', 'PL': 'Pl', 'RD': 'Rd', 'PK': 'Pk', 'HTS': 'Hts', 'TRS': 'Trs', 'HWY': 'Hwy', 'MR': 'Mr', 'MRS': 'Mrs', 'JR': 'Jr', 'SR': 'Sr', 'LTD': 'Ltd', 'MGMT': 'Mgmt', 'PRTS': 'Prts', 'TRST': 'Trst', 'RY': 'Ry', 'HSG': 'Hsg', 'MPLS': 'Mpls', 'MTKA': 'Mtka', 'DBL': 'Dbl',
        'SCH': 'Sch', 'PTNRS': 'Ptnrs', 'FT': 'Ft', 'MT': 'Mt', 'CH': 'Ch', 'BLVD': 'Blvd', 'FNDN': 'Fndn', 'SVCS': 'Svcs', 'PRTNRS': 'Prtnrs', 'GRP': 'Grp', 'SPRGS': 'Sprgs', 'CNTR': 'Cntr', 'PTNSHP': 'Ptnshp', 'CTY': 'Cty', 'CNTY': 'Cnty', 'TWP': 'Twp', 'BSMT': 'Bsmt', 'RLTY': 'Rlty', 'PRPTY': 'Prpty', 'PTR': 'Ptr', 'MTG': 'Mtg', 'BK': 'Bk', 'GNDN': 'Gndn', 'BD': 'Bd', 'LND': 'Lnd', 'DISTR': 'Distr'}
BIG = {'LLC', 'LLP', 'LP', 'LLLP', 'PLLC', 'US', 'USA', 'MN', 'WI', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII', 'DNR', 'DOT', 'HRA', 'EDA', 'ISD', 'HOA', 'CDA', 'RE', 'NE', 'SE', 'AG', 'EHC', 'IGH', 'UHC', 'YMCA', 'YWCA', 'REIT', 'AMH', 'ALP', 'IH', 'IRA', 'NA', 'AEI', 'AT&T', 'OSI', 'MAC', 'CAG', 'UMC', 'ELCA', 'UCC', 'AMF', 'USDA', 'FHA', 'VA', 'ND', 'SD', 'IA'}
LOW = {'OF', 'AND', 'THE', 'FOR', 'IN', 'AT', 'ON', 'BY', 'TO'}
def word(w, first, person):
    """One word of a name in capital letters, written the way people write it"""
    if re.search(r'\d', w): return re.sub(r'(?<=\d)(ST|ND|RD|TH)$', lambda m: m[0].lower(), w)
    if person: return 'and' if w == 'AND' and not first else w if w in ('II', 'III', 'IV', 'VI', 'VII', 'LLC', 'LLP', 'USA', 'US') or (len(w) == 2 and not re.search('[AEIOUY]', w) and w not in ('NG', 'JR', 'SR', 'ST', 'DR', 'TR', 'MR')) else 'Mc' + w[2:].capitalize() if re.match('MC[A-Z]{2}', w) else w.capitalize()
    if w in ABBR: return ABBR[w]
    if w in BIG or (2 <= len(w) <= 5 and not re.search('[AEIOUY]', w)): return w
    if w in LOW and not first: return w.lower()
    return 'Mc' + w[2:].capitalize() if re.match('MC[A-Z]{2}', w) else w.capitalize()
def tidy(s, kind):
    if not s or re.search('[a-z]', s): return s
    n = 0; out = ''
    for t in re.split(r"([^A-Z0-9'’]+)", re.sub(r'\s+', ' ', s.strip())):
        if not re.search('[A-Z0-9]', t): out += t; continue
        p = re.split("(['’])", t); w = word(p[0], n == 0, kind == 'person') if p[0] else ''; n += 1
        for i in range(1, len(p), 2): w += p[i] + (p[i + 1].capitalize() if len(p[0]) == 1 else p[i + 1].lower())
        out += w
    return re.sub(r'\b[Ee]t ?[Aa]l\b', 'et al', re.sub(r'\bC/O\b', 'c/o', out))
def sort_of(s, k):
    """public, business or person; a few words had led the sorting astray"""
    if not s: return k
    if re.search(r'^REGENT\b', s) or re.search(r'^(STATE OF HOCKY|CITY ?(OF|/) ?LAKES)', s): return 'business'
    if k == 'person' and re.search(r'\b(LIMITED|ENTR|ENTERPRISES)$', s): return 'business'
    if k == 'person' and re.search(r'\b(BANK (&|NA\b|N A\b|TRUST)|STATE (BK|BANK)|TWIN CITY (FED|CHRISTIAN)|RETAIL FUND|ANDERSON HOMES|JPMORGAN CHASE)', s): return 'business'
    return k
FIX = {}; left = 0
for c in json.load(open('../lands/check2-owners/corrections.json')):
    if c['key'] == 'owners': FIX.setdefault((c['layer'], c['id']), []).append(c['set'])
SAFE = re.compile(r'^(ALEXANDRA HOUSE|TUBMAN$|TUBMAN FAMILY|CORNERSTONE ADVOCACY|SOJOURNER PROJECT|WOMENS ADVOCATES|WOMEN OF NATIONS|CASA DE ESPERANZA|MISSIONS INC|AIN DAH YUNG|HOME FREE)')
LAST = ('anoka', 'scott', 'washington')                                                  # these counties write the family name first
SRC = '../lands/owners/out/owners.gpkg'; T = '../../tools/tippecanoe/tippecanoe/bin/tippecanoe'; t0 = time.time(); n = 0; KIND = {'person': 0, 'business': 1, 'public': 2}
with open('own/own.geojsonl', 'w') as f:
    for layer, _ in pyogrio.list_layers(SRC):
        g = pyogrio.read_dataframe(SRC, layer=layer); js = shapely.to_geojson(shapely.set_precision(g.geometry.values, 1e-7, mode='valid_output'))
        for r, geom in zip(g.drop(columns='geometry').to_dict('records'), js):
            for q in FIX.get((layer, r['pin']), ()): r.update(q)
            if not r['owner'] and not r['use']: left += 1; continue                      # the counties hold back who these belong to: they stay empty like a street
            if SAFE.search(r['owner'] or ''): r.update(owner=None, address=None, use='Charity', owner_kind='business')      # a place where people find protection is not named
            r['owner_kind'] = sort_of(r['owner'], r['owner_kind'])
            p = {'o': tidy(r['owner'], r['owner_kind']), 'k': KIND.get(r['owner_kind']), 'a': r['address'], 'c': r['city'], 'm': r['acres'], 'u': r['use'], 'n': r['units'] if (r['units'] or 0) > 1 else None, 't': 1 if r['name_is'] == 'taxpayer' else None, 'l': 1 if layer in LAST and r['owner_kind'] == 'person' and r['owner'] else None}
            p = {k: (v.item() if hasattr(v, 'item') else v) for k, v in p.items() if v is not None and v == v and v != ''}
            if isinstance(p.get('n'), float): p['n'] = int(p['n'])
            f.write('{"type":"Feature","properties":' + json.dumps(p, ensure_ascii=False) + ',"geometry":' + geom + '}\n'); n += 1
        print(layer, len(g), round(time.time() - t0), 's', flush=True)
subprocess.run([T, '-q', '-f', '-P', '-e', 'own/tiles', '-l', 'own', '-Z14', '-z14', '--no-tile-compression', '--no-feature-limit', '--no-tile-size-limit', '--no-tiny-polygon-reduction', '--no-line-simplification', '--full-detail=12', '--buffer=4', 'own/own.geojsonl'], check=True)
s = [os.path.getsize(os.path.join(a, x)) for a, _, fs in os.walk('own/tiles') for x in fs if x.endswith('.pbf')]; print(left, 'left out,', n, 'pieces,', len(s), 'tiles,', round(sum(s) / 1e6, 1), 'MB raw, largest', max(s), round(time.time() - t0), 's')

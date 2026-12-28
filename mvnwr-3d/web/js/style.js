// The look of the map: the colours and line weights of the printed wall map, drawn for a phone, and the same map at night.

const LIGHT = {
  paper: '#F5EEDE', valley: '#E9ECDD',
  water: '#B3CBCF', waterLine: '#86A9B2', waterText: '#3F6676', stream: '#8DAFB8', marsh: '#C9DAD2',
  refuge: '#A9BE8B', refugeEase: '#C4D3A6', refugeLine: '#4D6B3C', refugeText: '#2C4424', approved: '#6E8B5A',
  state: '#D6DCB2', stateLine: '#8C9566', sna: '#DEDFBF', wma: '#E2E0C0', wmaLine: '#A9A877',
  regional: '#E8E5D1', regionalLine: '#9CA982', parkText: '#56663F', tribal: '#8A6F7E', tribalText: '#6B5363',
  building: '#DCD1BD', buildingRefuge: '#C08A6C',
  runway: '#D9CFBC', local: '#D5C8B1', minor: '#CDBFA7', casing: '#9C8E7A',
  interstate: '#D7A77E', interstateCase: '#8E6B4F', us: '#E6C79A', usCase: '#9A8063', mn: '#FFFCF4', mnCase: '#8F7B63',
  rail: '#9D9384', trailRefuge: '#7A3E2C', trailState: '#B57A4A', trailRegional: '#A5684A',
  county: '#A79A86', ink: '#3A342D', inkSoft: '#5E554A', city: '#625849', landmark: '#5A3F33', halo: '#F7F1E3',
  huntOpen: '#DDA06A', huntSpecial: '#EAD79F', huntLine: '#7E4518', ramp: '#EFE3CF', township: '#8A7D68', countyText: '#7D705C', trailOther: '#8A5230',
  river: '#2F6F86', pick: '#B4401F', pickCase: '#FFF9EA', me: '#2A6FA8', mine: '#7B2D8E', mineText: '#5E2170',
  sign: '#FFFDF6', signCounty: '#F6F0E2', signInk: '#3A342D', signLine: '#4B443A', signCountyLine: '#A79A86', signState: '#3F5F80',
  floodDeep: '#4F8596', floodMid: '#79A9B6', floodThin: '#9FC3C9',
  sky: '#DCE4DF', horizon: '#F3E9D4', fog: '#F0E7D4', shade: 1,
  photo: { units: '#E9F2C8', roads: '#F4EAD6', approved: '#FFD166', parks: '#D6E3A8', wild: '#F2E6A0', forest: '#CFE0B8', own: '#FFE9B0' },
  land: { park: '#CDDDA6', regional: '#DBE5C0', city: '#E2E8CB', wild: '#E3DDAE', nature: '#C5DECB', forest: '#DCE4C6', wilderness: '#BFD3A8' },
  landLine: { park: '#6B8748', regional: '#86A05F', city: '#A2B585', wild: '#9A9150', nature: '#5C8F78', forest: '#8FA07A', wilderness: '#5F7F4A' },
  own: '#9A6B3A', ownPublic: '#7FA05A', ownFirm: '#C99A4B',
};

const DARK = {
  paper: '#3A3C31', valley: '#38433A',
  water: '#27546A', waterLine: '#437385', waterText: '#A3CBD8', stream: '#3F7286', marsh: '#33514A',
  refuge: '#4F6D41', refugeEase: '#485C39', refugeLine: '#A3C483', refugeText: '#DCECC6', approved: '#93B37B',
  state: '#4A553B', stateLine: '#8A966A', sna: '#4A5039', wma: '#4B4F38', wmaLine: '#7F8158',
  regional: '#444B37', regionalLine: '#7B8B64', parkText: '#BCCBA2', tribal: '#8E7383', tribalText: '#D0B6C5',
  building: '#66675A', buildingRefuge: '#A9765A',
  runway: '#55564A', local: '#57574A', minor: '#6B6A5B', casing: '#1A1B14',
  interstate: '#B47C50', interstateCase: '#1C1812', us: '#9C835A', usCase: '#1C1A13', mn: '#7F7866', mnCase: '#1C1B15',
  rail: '#7E7766', trailRefuge: '#F3A588', trailState: '#D49F6C', trailRegional: '#C78F70',
  county: '#7A7463', ink: '#EFE8D8', inkSoft: '#C3BAA7', city: '#DDD4C0', landmark: '#E5C6B0', halo: '#1D1F18',
  huntOpen: '#A7683A', huntSpecial: '#7F7244', huntLine: '#E8A874', ramp: '#6B6657', township: '#A39A86', countyText: '#A2998A', trailOther: '#D8A97F',
  river: '#6FB3CB', pick: '#FFD23F', pickCase: '#17180F', me: '#5AA4E0', mine: '#D9A1EA', mineText: '#E9CBF3',
  sign: '#D9D2C1', signCounty: '#B9B19E', signInk: '#262219', signLine: '#191A14', signCountyLine: '#191A14', signState: '#3F5F80',
  floodDeep: '#2F7593', floodMid: '#3F8CAA', floodThin: '#63A9BF',
  sky: '#151A1C', horizon: '#40433A', fog: '#3A3C31', shade: 0,
  photo: { units: '#E9F2C8', roads: '#F4EAD6', approved: '#FFD166', parks: '#D6E3A8', wild: '#F2E6A0', forest: '#CFE0B8', own: '#FFE9B0' },
  land: { park: '#4E613B', regional: '#47553A', city: '#444E38', wild: '#565434', nature: '#38554A', forest: '#424C38', wilderness: '#4A6240' },
  landLine: { park: '#A9C77F', regional: '#8FA96C', city: '#7F9468', wild: '#B5AC66', nature: '#7FB39A', forest: '#83956C', wilderness: '#9ABF7E' },
  own: '#C99E6B', ownPublic: '#7FA05A', ownFirm: '#C99A4B',
};

export const colors = dark => (dark ? DARK : LIGHT);
export const SHARP = (window.devicePixelRatio || 1) > 1.4;                        // the screen of a phone

const FONT = new URL('../fonts/', import.meta.url).href;
export const SERIF = ['Garamond 600'], SERIF_ITALIC = ['Garamond Italic'], SANS = ['Sans'], SANS_BOLD = ['Sans Bold'];

const zoom = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
const linear = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const is = (prop, ...values) => ['match', ['get', prop], values, true, false];

export const GROUP = {
  units: ['units-fill', 'units-line', 'unit-names'],
  approved: ['approved-line'],
  trails: ['trails-other', 'trails-case', 'trails-private', 'trails', 'trail-names', 'trail-names-other'],
  hunting: ['hunting-fill', 'hunting-line'],
  parks: ['parks-fill', 'parks-line', 'park-names'],
  roads: ['runways', 'roads-local', 'roads-minor', 'rails', 'ramps-case', 'roads-case', 'ramps', 'roads', 'road-names', 'shields'],
  buildings: ['buildings'],
  names: ['cities', 'townships', 'counties-names', 'water-names', 'stream-names'],
  places: ['places-small', 'landmarks', 'places'],
  photos: ['heat'],
  routes: ['routes-case', 'routes'],
  notes: ['notes'],
};
/** The kinds of land in the state-wide layer, in the order of their numbers there (see build/lands.py), and what the switches put together. */
export const LAND_KINDS = ['national_park', 'national_monument', 'national_river', 'national_forest', 'wilderness', 'refuge', 'wpa', 'state_park', 'state_rec', 'state_wayside', 'state_forest', 'sna', 'wma', 'ama', 'regional_park', 'park_reserve', 'special_feature', 'county_park', 'nature_preserve', 'conservation_area', 'city_park', 'regional_trail', 'national_trail', 'state_trail'];
const no = (...names) => names.map(n => LAND_KINDS.indexOf(n));
const TINT = { park: no('national_park', 'national_monument', 'national_river', 'state_park', 'state_rec', 'state_wayside'), regional: no('regional_park', 'park_reserve', 'special_feature', 'county_park'), city: no('city_park'),
  wild: no('refuge', 'wpa', 'wma', 'ama'), nature: no('sna', 'nature_preserve', 'conservation_area'), forest: no('national_forest', 'state_forest'), wilderness: no('wilderness') };
const LAND = { parks: [...TINT.park, ...TINT.regional, ...TINT.city], wild: [...TINT.wild, ...TINT.nature, ...TINT.wilderness], forests: TINT.forest };

/** With the map of all Minnesota (only in the Android app) the parks come from the state-wide layer, and there are more things to switch. */
export function withState() {
  const of = g => ['fill', 'touch', 'line', 'limit', 'names', 'signs'].map(x => 'land-' + g + '-' + x);
  GROUP.parks = [...of('parks'), ...GROUP.parks];
  GROUP.wild = [...of('wild'), 'land-shut', 'land-shut-line'];
  GROUP.forests = of('forests');
  GROUP.play = ['play'];
  GROUP.owners = ['own-fill', 'own-line', 'own-names'];
  GROUP.trails.push('paths', 'path-names', 'land-ways', 'land-ways-state', 'land-ways-regional', 'land-way-names');
  GROUP.roads.push('roads-service');
  GROUP.names.push('mn-towns', 'mn-places', 'mn-waters', 'mn-far', 'cities-far');
  GROUP.places.push('mn-spots', 'land-spots');
}
/** Small when a tap on several lands at once means this one: a natural area inside a state park, a park inside a national forest. */
export const rankOfLand = k => ['nature', 'city', 'regional', 'wild', 'park', 'wilderness', 'forest'].findIndex(name => TINT[name].includes(k));
/** A complete map from the internet has these itself. */
export const OWN_ON_SHEET = () => new Set([...GROUP.roads, ...GROUP.names, ...GROUP.buildings, 'park-names', 'paths', 'path-names', 'trails-other', 'trail-names-other', 'land-ways-state', 'land-ways-regional', 'land-way-names', 'land-parks-names', 'land-wild-names', 'land-forests-names', 'mn-spots', 'own-names']);
export const landTint = (C, which) => ['match', ['get', 'k'], ...Object.entries(TINT).flatMap(([name, list]) => [list, C[which][name]]), C[which].regional];


/** In tiles that were joined from four (see join() in tiles-worker.js) the areas have the mark j, and their real edges are lines of their own. */
const AREAS = ['==', ['geometry-type'], 'Polygon'], EDGES = ['!', ['has', 'j']];

/** `data` has the names, the river and the finest zoom level of each kind of tile; `C` is one of the two sets of colours. */
export function makeStyle(data, C) {
  const live = data.live || {};                                                      // maps from the internet, see online.js
  const picture = (theme, tileSize) => ({ type: 'raster', tiles: ['mv://' + theme + '/{z}/{x}/{y}'], tileSize, minzoom: 6, maxzoom: data.finest[theme] });
  // The pictures have 512 points a side. A smaller size here brings the next finer ones, and for the ground also smaller cells (see sharpen() in app.js).
  const fine = SHARP ? 171 : 384;
  const text = color => ({ 'text-color': color, 'text-halo-color': C.halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.4 });
  const vec = (id, layer, more) => ({ id, source: 'vec', 'source-layer': layer, ...more });
  const land = (id, layer, more) => ({ id, source: 'land', 'source-layer': layer, ...more });
  const state = layers => (data.state ? layers : []), among = list => ['match', ['get', 'k'], list, true, false], groups = Object.entries(LAND);
  const towns = (id, filter, paint) => vec(id, 'names', { type: 'symbol', filter, layout: {
    'text-field': ['get', 'n'], 'text-font': ['match', ['get', 'r'], 1, ['literal', SANS_BOLD], ['literal', SANS]], 'text-size': linear(5, ['match', ['get', 'r'], 1, 12.5, 11], 9, ['match', ['get', 'r'], 1, 16, 2, 13, 11.5], 13, ['match', ['get', 'r'], 1, 21, 2, 17.5, 3, 15, 12.5]),
    'text-max-width': 8, 'symbol-sort-key': ['+', ['*', 100, ['get', 'r']], ['get', 'rank']] }, paint });
  const roadWidth = k => zoom(
    8, ['*', k, ['match', ['get', 'c'], 'fwy_i', 1.1, 'fwy', 0.9, 'hwy', 0.7, 0.3]],
    11, ['*', k, ['match', ['get', 'c'], 'fwy_i', 2.2, 'fwy', 2, 'hwy', 1.6, 0.8]],
    14, ['*', k, ['match', ['get', 'c'], 'fwy_i', 6, 'fwy', 5.5, 'hwy', 5, 'ramp', 2.6, 3]],
    17, ['*', k, ['match', ['get', 'c'], 'fwy_i', 22, 'fwy', 20, 'hwy', 18, 'ramp', 10, 12]]);

  return {
    version: 8,
    'font-faces': {
      'Garamond 600': FONT + 'garamond-600.woff2',
      'Garamond Italic': FONT + 'garamond-500i.woff2',
      Sans: FONT + 'sans-400.woff2',
      'Sans Bold': FONT + 'sans-600.woff2',
    },
    sources: {
      dem: { type: 'raster-dem', tiles: ['mv://dem/{z}/{x}/{y}'], tileSize: SHARP ? 256 : 512, minzoom: data.state ? 5 : 6, maxzoom: data.finest.dem, encoding: 'custom', redFactor: 64, greenFactor: 0.25, blueFactor: 0.25 / 256, baseShift: -100 },
      rem: { type: 'raster-dem', tiles: ['mv://rem/{z}/{x}/{y}'], tileSize: 512, minzoom: 8, maxzoom: data.finest.rem, encoding: 'custom', redFactor: 0.1, greenFactor: 0, blueFactor: 0, baseShift: 0 },
      relief: picture('relief', fine),
      aerial: picture('aerial', fine),
      ...(data.finest.spring ? { spring: picture('spring', fine) } : {}),
      vec: { type: 'vector', tiles: ['mv://vec/{z}/{x}/{y}'], minzoom: data.state ? 5 : 6, maxzoom: 14 },
      ...(data.state ? { land: { type: 'vector', tiles: ['mv://land/{z}/{x}/{y}'], minzoom: 5, maxzoom: 13 }, own: { type: 'vector', tiles: ['mv://own/{z}/{x}/{y}'], minzoom: 14, maxzoom: 14 } } : {}),
      ...Object.fromEntries(Object.entries(live).map(([id, m]) => [id, { type: 'raster', tiles: ['mv://' + m.theme + '/{z}/{x}/{y}'], tileSize: m.tile[SHARP ? 0 : 1], minzoom: id === 'newest' ? 5 : 2, maxzoom: m.finest }])),
      labels: { type: 'geojson', data: data.labels },
      river: { type: 'geojson', data: data.river },
      pick: { type: 'geojson', data: empty() },
      heat: { type: 'raster', tiles: ['mv://heat/{z}/{x}/{y}/0'], tileSize: 512, minzoom: 0, maxzoom: 19 },
      routes: { type: 'geojson', data: empty() },
      live: { type: 'geojson', data: empty() },
      notes: { type: 'geojson', data: empty() },
      me: { type: 'geojson', data: empty() },
    },
    sky: {
      'sky-color': C.sky, 'horizon-color': C.horizon, 'fog-color': C.fog,
      'fog-ground-blend': 0.72, 'horizon-fog-blend': 0.7, 'sky-horizon-blend': 0.85,
      'atmosphere-blend': 0,
    },
    terrain: { source: 'dem', exaggeration: 2.5 },
    light: { anchor: 'map', position: [1.3, 315, 48], color: '#ffffff', intensity: 0.32 },             // from the northwest, like the shading of the hills
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': C.paper } },
      { id: 'valley', type: 'color-relief', source: 'rem', paint: {
        'color-relief-opacity': 0.9,
        'color-relief-color': ['interpolate', ['linear'], ['elevation'], 0, rgba(C.valley, 1), 2.5, rgba(C.valley, 1), 9, rgba(C.valley, 0)] } },

      vec('parks-fill', 'parks', { type: 'fill', ...(data.state ? { filter: ['all', is('k', 'tribal'), AREAS] } : {}), paint: {      // the state-wide layer has all the others
        'fill-color': ['match', ['get', 'k'], 'state_park', C.state, 'sna', C.sna, 'wma', C.wma, 'tribal', C.tribal, C.regional],
        'fill-opacity': ['match', ['get', 'k'], 'tribal', 0.12, 0.92], 'fill-antialias': false } }),
      ...state([['forests', LAND.forests], ['parks', LAND.parks], ['wild', LAND.wild]].map(([g, list]) => land('land-' + g + '-fill', 'land', { type: 'fill', filter: ['all', ['has', 'f'], among(list)], paint: {
        'fill-color': landTint(C, 'land'), 'fill-opacity': g === 'forests' ? 0.6 : 0.92, 'fill-antialias': false } }))),
      ...state([['forests', LAND.forests], ['parks', LAND.parks], ['wild', LAND.wild]].map(([g, list]) => land('land-' + g + '-touch', 'land', { type: 'fill', filter: ['all', ['has', 'e'], among(list)], paint: { 'fill-color': C.paper, 'fill-opacity': 0 } }))),      // not seen, but found by a tap
      vec('units-fill', 'units', { type: 'fill', paint: {
        'fill-color': ['match', ['get', 's'], 'easement', C.refugeEase, C.refuge], 'fill-opacity': 0.95, 'fill-antialias': false } }),
      vec('hunting-fill', 'hunting', { type: 'fill', layout: { visibility: 'none' }, filter: data.state ? ['all', is('a', 'open', 'special'), AREAS] : is('a', 'open', 'special'), paint: {
        'fill-color': ['match', ['get', 'a'], 'open', C.huntOpen, C.huntSpecial], 'fill-opacity': 0.92, 'fill-antialias': false } }),
      vec('marsh', 'marsh', { type: 'fill', minzoom: 11, paint: { 'fill-color': C.marsh, 'fill-opacity': linear(11, 0.45, 13, 0.75), 'fill-antialias': false } }),

      { id: 'relief', type: 'raster', source: 'relief', paint: { 'raster-fade-duration': 0, 'raster-brightness-max': C.shade } },
      vec('water', 'water', { type: 'fill', ...(data.state ? { filter: AREAS } : {}), paint: { 'fill-color': C.water, 'fill-antialias': false } }),      // above the shading: water is flat
      { id: 'aerial', type: 'raster', source: 'aerial', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 200 } },
      ...(data.finest.spring ? [{ id: 'spring', type: 'raster', source: 'spring', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 200 } }] : []),
      ...Object.keys(live).map(id => ({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 200, ...(live[id].sheet ? { 'raster-brightness-max': C.shade ? 1 : 0.74 } : {}) } })),
      { id: 'flood', type: 'color-relief', source: 'rem', layout: { visibility: 'none' }, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], 0, rgba(C.floodThin, 0), 1, rgba(C.floodThin, 0)] } },

      vec('water-line', 'water', { type: 'line', minzoom: 10, ...(data.state ? { filter: EDGES } : {}), paint: { 'line-color': C.waterLine, 'line-width': linear(10, 0.4, 14, 1), 'line-opacity': 0.9 } }),
      vec('streams', 'streams', { type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.stream, 'line-width': linear(9, ['match', ['get', 'r'], 1, 0.7, 0.3], 13, ['match', ['get', 'r'], 1, 1.7, 1], 16, ['match', ['get', 'r'], 1, 4, 2.2]) } }),
      vec('counties', 'counties', { type: 'line', paint: { 'line-color': C.county, 'line-width': 1, 'line-dasharray': [5, 2.5, 1, 2.5], 'line-opacity': 0.7 } }),
      vec('parks-line', 'parks', { type: 'line', minzoom: 9.5, ...(data.state ? { filter: ['all', is('k', 'tribal'), EDGES] } : {}), paint: {
        'line-color': parksLine(C),
        'line-width': linear(10, 0.6, 14, 1.4) } }),
      ...state([
        vec('state-line', 'counties', { type: 'line', filter: is('k', 'state'), layout: { 'line-join': 'round' }, paint: { 'line-color': C.county, 'line-width': linear(5, 1.6, 10, 2.4), 'line-opacity': 0.85 } }),
        ...groups.flatMap(([g, list]) => [
          land('land-' + g + '-line', 'land', { type: 'line', minzoom: g === 'forests' ? 7.5 : 6, filter: ['all', ['has', 'e'], ['!', ['has', 'r']], among(list)], layout: { 'line-join': 'round' }, paint: { 'line-color': landTint(C, 'landLine'), 'line-width': linear(6, 0.5, 10, 0.9, 14, 1.8), ...(g === 'forests' ? { 'line-dasharray': [4, 2.4] } : {}) } }),
          land('land-' + g + '-limit', 'land', { type: 'line', minzoom: 11, filter: ['all', ['has', 'e'], ['has', 'r'], among(list)], paint: { 'line-color': landTint(C, 'landLine'), 'line-width': linear(11, 0.8, 14, 1.4), 'line-dasharray': [2, 2] } })]),
        { id: 'own-fill', type: 'fill', source: 'own', 'source-layer': 'own', minzoom: 14, layout: { visibility: 'none' }, paint: { 'fill-color': ['match', ['get', 'k'], 2, C.ownPublic, 1, C.ownFirm, C.own], 'fill-opacity': ['match', ['get', 'k'], 2, 0.3, 1, 0.26, 0.04], 'fill-antialias': false } },
      ]),
      vec('approved-line', 'approved', { type: 'line', minzoom: 9, layout: { visibility: 'none' }, paint: { 'line-color': C.approved, 'line-width': linear(9, 1, 14, 2), 'line-dasharray': [3, 2.2] } }),
      vec('units-line', 'unit-edge', { type: 'line', ...(data.state ? { filter: EDGES } : {}), layout: { 'line-join': 'round' }, paint: { 'line-color': C.refugeLine, 'line-width': linear(8, 0.6, 11, 1.1, 14, 2) } }),

      vec('hunting-line', 'hunting', { type: 'line', filter: data.state ? ['all', is('a', 'open', 'special'), EDGES] : is('a', 'open', 'special'), layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': C.huntLine, 'line-width': linear(9, 0.8, 14, 2) } }),

      vec('runways', 'runways', { type: 'line', paint: { 'line-color': C.runway, 'line-width': zoom(10, 1, 14, 12, 16, 48) } }),
      vec('roads-local', 'roads', { type: 'line', minzoom: 12.6, filter: is('c', 'local'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.local, 'line-width': zoom(12.6, 0.5, 14, 1.4, 17, 8), 'line-opacity': linear(12.6, 0, 13.2, 1) } }),
      vec('roads-minor', 'roads', { type: 'line', minzoom: 10, filter: is('c', 'county', 'sec'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.minor, 'line-width': zoom(10, 0.5, 12, 1.1, 14, 2.8, 17, 12), 'line-opacity': linear(10, 0, 10.8, 1) } }),
      ...state([vec('roads-service', 'roads', { type: 'line', minzoom: 14.3, filter: is('c', 'svc'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.local, 'line-width': zoom(14.3, 0.5, 17, 4), 'line-opacity': linear(14.3, 0, 14.8, 0.9) } })]),
      vec('rails', 'rails', { type: 'line', minzoom: 10.5, paint: { 'line-color': C.rail, 'line-width': linear(10.5, 0.6, 15, 1.6), 'line-dasharray': [6, 1.6] } }),
      vec('ramps-case', 'roads', { type: 'line', minzoom: 12, filter: is('c', 'ramp'), paint: { 'line-color': C.casing, 'line-width': roadWidth(1.5) } }),
      vec('roads-case', 'roads', { type: 'line', filter: is('c', 'fwy_i', 'fwy', 'hwy'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'c'], 'fwy_i', C.interstateCase, ['match', ['get', 's'], 'US', C.usCase, C.mnCase]],
        'line-width': zoom(8, ['+', 0.7, ['match', ['get', 'c'], 'fwy_i', 1.1, 'fwy', 0.9, 0.7]], 11, ['+', 1.2, ['match', ['get', 'c'], 'fwy_i', 2.2, 'fwy', 2, 1.6]], 14, ['+', 1.8, ['match', ['get', 'c'], 'fwy_i', 6, 'fwy', 5.5, 5]], 17, ['+', 3, ['match', ['get', 'c'], 'fwy_i', 22, 'fwy', 20, 18]]) } }),
      vec('ramps', 'roads', { type: 'line', minzoom: 12, filter: is('c', 'ramp'), paint: { 'line-color': C.ramp, 'line-width': roadWidth(1) } }),
      vec('roads', 'roads', { type: 'line', filter: is('c', 'fwy_i', 'fwy', 'hwy'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'c'], 'fwy_i', C.interstate, ['match', ['get', 's'], 'US', C.us, C.mn]], 'line-width': roadWidth(1) } }),

      { id: 'heat', type: 'raster', source: 'heat', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },

      ...state([
        vec('paths', 'trails', { type: 'line', minzoom: 12, filter: is('k', 'path', 'bike', 'track'), layout: { 'line-join': 'round' }, paint: {
          'line-color': ['match', ['get', 'k'], 'track', C.casing, 'bike', C.trailRegional, C.trailOther], 'line-width': linear(12, 0.7, 14, 1.3, 17, 3), 'line-dasharray': [2.6, 1.5], 'line-opacity': ['match', ['get', 'k'], 'track', 0.65, 0.95] } }),
        ...[['land-ways', is('k', 'national'), 6.5, C.trailRefuge, null], ['land-ways-state', is('k', 'state'), 8.6, C.trailState, [2.4, 1.3]], ['land-ways-regional', is('k', 'regional'), 9.8, C.trailRegional, [2.4, 1.3]]].map(([id, filter, minzoom, color, dash]) =>
          land(id, 'way', { type: 'line', minzoom, filter, layout: { 'line-cap': dash ? 'butt' : 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': linear(6, 1, 10, 1.4, 14, 2.6, 17, 5), 'line-opacity': ['case', ['has', 'p'], 0.45, 0.9], ...(dash ? { 'line-dasharray': dash } : {}) } })),
        land('land-shut', 'shut', { type: 'fill', minzoom: 11, paint: { 'fill-color': C.pick, 'fill-opacity': 0.13, 'fill-antialias': false } }),
        land('land-shut-line', 'shut', { type: 'line', minzoom: 11, paint: { 'line-color': C.pick, 'line-width': 1.4, 'line-dasharray': [3, 2] } }),
        { id: 'own-line', type: 'line', source: 'own', 'source-layer': 'own', minzoom: 14, layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': C.own, 'line-width': linear(14, 0.5, 17, 1.6), 'line-opacity': linear(14, 0.35, 15, 0.9) } },
      ]),

      vec('trails-other', 'trails', { type: 'line', minzoom: 9.5, filter: is('k', 'state', 'regional'), layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'k'], 'state', C.trailState, C.trailRegional], 'line-width': linear(10, 0.8, 14, 1.8, 17, 3.6), 'line-dasharray': [2.4, 1.3] } }),
      vec('trails-case', 'trails', { type: 'line', minzoom: 11, filter: is('k', 'fws'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.halo, 'line-width': linear(11, 1.8, 14, 4.6, 17, 9), 'line-opacity': 0.8 } }),
      vec('trails-private', 'trails', { type: 'line', filter: ['all', is('k', 'fws'), ['==', ['get', 'p'], 1]], layout: { 'line-join': 'round' }, paint: {
        'line-color': C.trailRefuge, 'line-width': linear(9, 0.8, 11, 1.2, 14, 2.4, 17, 4.6), 'line-dasharray': [1.6, 1.3] } }),
      vec('trails', 'trails', { type: 'line', filter: ['all', is('k', 'fws'), ['!=', ['get', 'p'], 1]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.trailRefuge, 'line-width': linear(9, 0.8, 11, 1.2, 14, 2.6, 17, 5) } }),

      { id: 'routes-case', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.pickCase, 'line-width': linear(9, 2.4, 13, 4.6, 16, 7.5), 'line-opacity': 0.75 } },
      { id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.mine, 'line-width': linear(9, 1.2, 13, 2.6, 16, 4.2) } },

      { id: 'river-line', type: 'line', source: 'river', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.river, 'line-width': linear(9, 2, 13, 4), 'line-opacity': 0.55 } },
      ...state([['land-pick', 'land', ['all', ['==', ['get', 'i'], -1], ['has', 'e']], C.refugeText], ['land-way-pick', 'way', ['==', ['get', 'i'], -1], C.pick]].flatMap(([id, layer, filter, color]) => [
        land(id + '-case', layer, { type: 'line', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.pickCase, 'line-width': linear(6, 3, 13, 7, 16, 11), 'line-opacity': 0.92 } }),
        land(id, layer, { type: 'line', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': linear(6, 1.5, 13, 3.6, 16, 6) } })])),
      { id: 'pick-case', type: 'line', source: 'pick', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.pickCase, 'line-width': linear(9, 4, 13, 7, 16, 11), 'line-opacity': 0.92 } },
      { id: 'pick-dash', type: 'line', source: 'pick', filter: ['==', ['get', 'p'], 1], paint: { 'line-color': C.pick, 'line-width': linear(9, 2, 13, 3.6, 16, 6), 'line-dasharray': [1.6, 1.1] } },      // on private or city land
      { id: 'pick-line', type: 'line', source: 'pick', filter: ['!=', ['get', 'p'], 1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'kind'], 'trail', C.pick, C.refugeText], 'line-width': linear(9, 2, 13, 3.6, 16, 6) } },
      { id: 'live-case', type: 'line', source: 'live', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.pickCase, 'line-width': linear(9, 4, 13, 7, 16, 11), 'line-opacity': 0.92 } },
      { id: 'live', type: 'line', source: 'live', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.mine, 'line-width': linear(9, 2.4, 13, 4, 16, 6.5) } },
      { id: 'me-area', type: 'fill', source: 'me', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': C.me, 'fill-opacity': 0.16 } },

      vec('buildings', 'buildings', { type: 'fill-extrusion', minzoom: 13, paint: {
        'fill-extrusion-color': ['case', ['has', 'r'], C.buildingRefuge, C.building], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['coalesce', ['get', 'b'], 0],
        'fill-extrusion-opacity': linear(13, 0, 13.6, 1) } }),

      // ---- names and signs ----
      vec('stream-names', 'streams', { type: 'symbol', minzoom: 12, filter: ['all', ['has', 'n'], ['==', ['get', 'r'], 1]], layout: {
        'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SERIF_ITALIC, 'text-size': linear(12, 13, 16, 17), 'symbol-spacing': 420, 'text-max-angle': 35 }, paint: text(C.waterText) }),
      vec('road-names', 'roads', { type: 'symbol', minzoom: 13.4, filter: ['all', ['has', 'n'], is('c', 'county', 'sec', 'local', 'hwy')], layout: {
        'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SANS, 'text-size': linear(13, 11.5, 17, 14), 'symbol-spacing': 380, 'text-max-angle': 30,
        'symbol-sort-key': ['match', ['get', 'c'], 'hwy', 0, 'county', 1, 'sec', 2, 3] }, paint: text(C.inkSoft) }),
      vec('trail-names-other', 'trails', { type: 'symbol', minzoom: 12.5, filter: ['all', ['has', 'n'], is('k', 'state', 'regional')], layout: {
        'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SANS, 'text-size': 12, 'symbol-spacing': 420, 'text-offset': [0, 0.9], 'text-max-angle': 26 }, paint: text(C.trailOther) }),
      vec('trail-names', 'trails', { type: 'symbol', minzoom: 12.3, filter: ['all', ['has', 'n'], is('k', 'fws')], layout: {
        'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SANS_BOLD, 'text-size': linear(12, 12, 16, 14.5), 'symbol-spacing': 380, 'text-offset': [0, 0.95], 'text-max-angle': 24 }, paint: text(C.trailRefuge) }),
      vec('shields', 'roads', { type: 'symbol', minzoom: 9.4, filter: ['all', ['has', 'f'], ['any', is('c', 'fwy_i', 'fwy', 'hwy'), ['>=', ['zoom'], 12.5]]], layout: {
        'symbol-placement': 'line', 'symbol-spacing': linear(9, 260, 13, 420), 'icon-image': ['concat', 'shield-', ['get', 's']], 'icon-text-fit': 'width', 'icon-text-fit-padding': [0, 5, 0, 5],
        'icon-rotation-alignment': 'viewport', 'text-rotation-alignment': 'viewport', 'text-field': ['get', 'f'], 'text-font': SANS_BOLD, 'text-size': 11.5, 'text-padding': 12,
        'symbol-sort-key': ['match', ['get', 's'], 'I', 0, 'US', 1, 'MN', 2, 3] }, paint: { 'text-color': ['match', ['get', 's'], 'I', '#FFFFFF', C.signInk] } }),

      ...state([
        vec('mn-waters', 'names', { type: 'symbol', minzoom: 8, filter: is('kind', 'water', 'river'), layout: { 'text-field': ['get', 'n'], 'text-font': SERIF_ITALIC, 'text-size': linear(8, 12, 15, 17), 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] }, paint: text(C.waterText) }),
        ...groups.map(([g, list]) => land('land-' + g + '-names', 'name', { type: 'symbol', filter: ['all', among(list), ['!', ['has', 's']]], layout: {
          'text-field': ['get', 'n'], 'text-font': SERIF_ITALIC, 'text-size': linear(6, 11.5, 10, 12.5, 15, 16.5), 'text-max-width': 8, 'symbol-sort-key': ['get', 'r'] }, paint: text(C.parkText) })),
        land('land-way-names', 'way', { type: 'symbol', minzoom: 10.5, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SANS, 'text-size': 12, 'symbol-spacing': 460, 'text-offset': [0, 0.9], 'text-max-angle': 26 }, paint: text(C.trailOther) }),
        vec('path-names', 'trails', { type: 'symbol', minzoom: 13.4, filter: ['all', ['has', 'n'], is('k', 'path', 'bike', 'track')], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': SANS, 'text-size': 11.5, 'symbol-spacing': 380, 'text-offset': [0, 0.85], 'text-max-angle': 28 }, paint: text(C.trailOther) }),
        { id: 'own-names', type: 'symbol', source: 'own', 'source-layer': 'own', minzoom: 16.3, layout: { visibility: 'none', 'text-field': ['coalesce', ['get', 'o'], ''], 'text-font': SANS, 'text-size': linear(16, 10.5, 19, 14), 'text-max-width': 9, 'text-padding': 6 }, paint: text(C.inkSoft) },
        towns('mn-places', ['all', is('kind', 'town'), ['any', ['==', ['get', 'r'], 3], ['>=', ['zoom'], 12]], ['>=', ['get', 'r'], 3]], { ...text(C.city), 'text-color': ['match', ['get', 'r'], 3, C.city, C.township] }),
      ]),
      point('water-names', 'water', 10.2, { 'text-font': SERIF_ITALIC, 'text-size': linear(10, 13, 15, 18), 'text-max-width': 7 }, text(C.waterText), undefined, large(820, 900)),
      point('park-names', 'park', 10.6, { 'text-font': SERIF_ITALIC, 'text-size': linear(10, 12.5, 15, 16.5), 'text-max-width': 8 }, text(C.parkText), undefined, data.state ? is('k', 'tribal') : large(700, 850)),
      point('counties-names', 'county', 8, { 'text-font': SANS, 'text-size': 12, 'text-letter-spacing': 0.12 }, text(C.countyText), 11.5),
      point('cities', 'city', 7, {
        'text-font': ['match', ['get', 'r'], 1, ['literal', SANS_BOLD], ['literal', SANS]], 'text-size': linear(8, ['match', ['get', 'r'], 1, 14, 2, 12, 11], 13, ['match', ['get', 'r'], 1, 21, 2, 17.5, 15]),
        'text-max-width': 8 }, text(C.city), 15.5, ['!=', ['get', 'r'], 4]),
      point('townships', 'city', 11, { 'text-font': SANS, 'text-size': linear(11, 11.5, 14, 14), 'text-max-width': 8 }, { ...text(C.township), 'text-halo-width': 1.2 }, 14.5, ['==', ['get', 'r'], 4]),
      point('places-small', 'place', 14, {                                             // restrooms and information boards stand behind the other signs
        'icon-image': ['concat', 'pin-', ['get', 'icon']], 'icon-anchor': 'bottom', 'icon-size': 0.86, 'icon-padding': 1,
        'text-font': SANS, 'text-size': 12.5, 'text-anchor': 'bottom', 'text-offset': [0, -2.5], 'text-optional': true, 'text-max-width': 8 }, text(C.inkSoft), undefined, is('icon', 'restroom', 'kiosk')),
      point('landmarks', 'landmark', 10.8, {
        'icon-image': ['concat', 'pin-', ['get', 'icon']], 'icon-anchor': 'bottom', 'icon-size': linear(10, 0.8, 14, 1), 'icon-padding': 1, 'icon-allow-overlap': ['step', ['zoom'], false, 14.2, true],
        'text-font': SANS, 'text-size': linear(11, 12, 15, 14), 'text-anchor': 'bottom', 'text-offset': [0, -2.55], 'text-optional': true, 'text-max-width': 8 }, text(C.landmark)),
      point('places', 'place', 10.4, {
        'icon-image': ['concat', 'pin-', ['get', 'icon']], 'icon-anchor': 'bottom', 'icon-size': linear(10, 0.8, 14, 1), 'icon-padding': 1, 'icon-allow-overlap': ['step', ['zoom'], false, 14, true],
        'text-font': SANS_BOLD, 'text-size': linear(11, 12, 15, 14), 'text-anchor': 'bottom', 'text-offset': [0, -2.55], 'text-optional': true, 'text-max-width': 8 }, text(C.trailRefuge), undefined,
      ['!', is('icon', 'restroom', 'kiosk')]),
      ...state([
        vec('mn-spots', 'spots', { type: 'symbol', minzoom: 13, filter: ['any', ['>=', ['zoom'], 14.6], ['!', is('k', 'restroom', 'tap', 'info', 'shelter')]], layout: { 'icon-image': ['concat', 'pin-', ['match', ['get', 'k'], 'view', 'overlook', 'boat', 'boat_launch', 'info', 'kiosk', ['fall', 'peak'], 'natural', ['light', 'museum'], 'landmark', 'shelter', 'picnic', 'tap', 'drink', ['get', 'k']]], 'icon-anchor': 'bottom', 'icon-size': 0.78, 'icon-padding': 1,
          'text-field': ['step', ['zoom'], '', 14, ['coalesce', ['get', 'n'], '']], 'text-font': SANS, 'text-size': 12, 'text-anchor': 'bottom', 'text-offset': [0, -2.3], 'text-optional': true, 'text-max-width': 8 }, paint: text(C.inkSoft) }),
        land('land-spots', 'spot', { type: 'symbol', minzoom: 11.5, filter: ['any', ['==', ['get', 't'], 'camp'], ['all', ['==', ['get', 't'], 'lot'], ['>=', ['zoom'], 12]]], layout: { 'icon-image': ['match', ['get', 't'], 'camp', 'pin-camp', 'pin-lot'], 'icon-anchor': 'bottom', 'icon-size': 0.78, 'icon-padding': 1,
          'text-field': ['step', ['zoom'], '', 13, ['match', ['get', 't'], 'camp', ['get', 'n'], '']], 'text-font': SANS, 'text-size': 12, 'text-anchor': 'bottom', 'text-offset': [0, -2.3], 'text-optional': true, 'text-max-width': 8 }, paint: text(C.inkSoft) }),
        land('play', 'spot', { type: 'symbol', minzoom: 10, filter: ['all', ['==', ['get', 't'], 'play'], ['any', ['==', ['get', 'r'], 1], ['all', ['==', ['get', 'r'], 2], ['>=', ['zoom'], 13]], ['>=', ['zoom'], 14]]], layout: { 'icon-image': ['case', ['==', ['get', 'r'], 1], 'pin-playbig', 'pin-play'], 'icon-anchor': 'bottom', 'icon-size': linear(10, 0.6, 13, ['case', ['==', ['get', 'r'], 1], 0.95, 0.74]), 'icon-padding': 1, 'symbol-sort-key': ['get', 'r'],
          'text-field': ['step', ['zoom'], '', 11.5, ['case', ['==', ['get', 'r'], 1], ['get', 'n'], ''], 15, ['coalesce', ['get', 'n'], '']], 'text-font': SANS, 'text-size': 12.5, 'text-anchor': 'bottom', 'text-offset': [0, -2.4], 'text-optional': true, 'text-max-width': 8 }, paint: text(C.landmark) }),
        towns('mn-towns', ['all', is('kind', 'town'), ['<=', ['get', 'r'], 2]], text(C.city)),
        ...groups.map(([g, list]) => land('land-' + g + '-signs', 'name', { type: 'symbol', minzoom: 5.4, filter: ['all', among(list), ['has', 's']], layout: { 'icon-image': ['concat', 'pin-', ['get', 's']], 'icon-anchor': 'bottom', 'icon-size': linear(5.4, 0.45, 7, 0.65, 10, 0.85, 14, 1), 'icon-padding': 0,
          'text-field': ['step', ['zoom'], ['match', ['get', 'k'], no('national_park'), ['get', 'n'], ''], 6.8, ['get', 'n']], 'text-font': SERIF_ITALIC, 'text-size': linear(6, 12, 10, 14, 15, 18), 'text-anchor': 'bottom', 'text-offset': linear(6, ['literal', [0, -1.75]], 10, ['literal', [0, -2.1]], 14, ['literal', [0, -2.1]]), 'text-optional': true, 'text-max-width': 8, 'symbol-sort-key': ['get', 'r'] }, paint: { ...text(C.parkText), 'text-halo-width': 1.7 } })),
        // from far away the large cities come before all signs
        { ...towns('mn-far', ['all', is('kind', 'town'), ['==', ['get', 'r'], 1]], text(C.city)), maxzoom: 8.6 },
        point('cities-far', 'city', 5, { 'text-font': SANS_BOLD, 'text-size': linear(5, 13, 9, 16), 'text-max-width': 8 }, text(C.city), 8.6, is('n', 'Minneapolis', 'St. Paul')),
      ]),
      point('unit-names', 'unit', 8.4, {
        'icon-image': 'stem', 'icon-anchor': 'bottom', 'icon-allow-overlap': false, 'icon-padding': 0,
        'text-field': ['step', ['zoom'], ['get', 'n'], 10.6, ['format', ['get', 'n'], {}, '\n', {}, ['get', 'sub'], { 'text-font': ['literal', SANS], 'font-scale': 0.7 }]],
        'text-font': SERIF, 'text-size': linear(8.4, 13.5, 11, 18, 14, 23), 'text-anchor': 'bottom', 'text-offset': linear(8.4, ['literal', [0, -1.95]], 11, ['literal', [0, -1.5]], 14, ['literal', [0, -1.2]]), 'text-max-width': 9, 'text-line-height': 1.08 },
      { ...text(C.refugeText), 'text-halo-width': 1.8 }),
      { id: 'notes', type: 'symbol', source: 'notes', layout: { 'icon-image': ['concat', 'pin-', ['get', 'icon']], 'icon-anchor': 'bottom', 'icon-size': linear(9, 0.8, 14, 1), 'icon-allow-overlap': true, 'icon-padding': 1,
        'text-field': ['step', ['zoom'], '', 11, ['get', 'n']], 'text-font': SANS_BOLD, 'text-size': linear(11, 12, 15, 14), 'text-anchor': 'bottom', 'text-offset': [0, -2.55], 'text-optional': true, 'text-max-width': 8 }, paint: text(C.mineText) },
      { id: 'pick-point', type: 'symbol', source: 'pick', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'pin-here', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': 1.04,
        'text-field': ['coalesce', ['get', 'n'], ''], 'text-font': SANS_BOLD, 'text-size': 14, 'text-anchor': 'bottom', 'text-offset': [0, -2.7], 'text-allow-overlap': true }, paint: text(C.pick) },
      { id: 'me-dot', type: 'symbol', source: 'me', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': ['case', ['has', 'way'], 'me-way', 'me'], 'icon-rotate': ['coalesce', ['get', 'way'], 0], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'viewport', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
    ],
  };
}

export const parksLine = C => ['match', ['get', 'k'], 'state_park', C.stateLine, 'sna', C.stateLine, 'wma', C.wmaLine, 'tribal', C.tribal, C.regionalLine];

/** The size of a lake or park decides from which zoom on its name is shown; a higher rank means a smaller area. */
const large = (far, middle) => ['<', ['get', 'rank'], ['step', ['zoom'], far, 11, middle, 12, 2000]];

function point(id, kind, minzoom, layout, paint, maxzoom, more) {
  const mine = ['==', ['get', 'kind'], kind];
  return {
    id, type: 'symbol', source: 'labels', minzoom, ...(maxzoom ? { maxzoom } : {}), filter: more ? ['all', mine, more] : mine,
    layout: { 'text-field': ['get', 'n'], 'symbol-sort-key': ['get', 'rank'], ...layout }, paint,
  };
}

/** Gives a map that is already drawn the other colours; what it shows stays as it is. */
export function recolor(map, style) {
  for (const layer of style.layers) {
    for (const [name, value] of Object.entries(layer.paint || {})) map.setPaintProperty(layer.id, name, value);
  }
  map.setSky(style.sky);
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}

export const empty = () => ({ type: 'FeatureCollection', features: [] });

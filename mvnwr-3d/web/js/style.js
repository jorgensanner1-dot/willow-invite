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
  photo: { units: '#E9F2C8', roads: '#F4EAD6', approved: '#FFD166', parks: '#D6E3A8' },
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
  photo: { units: '#E9F2C8', roads: '#F4EAD6', approved: '#FFD166', parks: '#D6E3A8' },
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

/** `data` has the names, the river and the finest zoom level of each kind of tile; `C` is one of the two sets of colours. */
export function makeStyle(data, C) {
  const picture = (theme, tileSize) => ({ type: 'raster', tiles: ['mv://' + theme + '/{z}/{x}/{y}'], tileSize, minzoom: 6, maxzoom: data.finest[theme] });
  // The pictures have 512 points a side. A smaller size here brings the next finer ones, and for the ground also smaller cells (see sharpen() in app.js).
  const fine = SHARP ? 171 : 384;
  const text = color => ({ 'text-color': color, 'text-halo-color': C.halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.4 });
  const vec = (id, layer, more) => ({ id, source: 'vec', 'source-layer': layer, ...more });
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
      dem: { type: 'raster-dem', tiles: ['mv://dem/{z}/{x}/{y}'], tileSize: SHARP ? 256 : 512, minzoom: 6, maxzoom: data.finest.dem, encoding: 'custom', redFactor: 64, greenFactor: 0.25, blueFactor: 0.25 / 256, baseShift: -100 },
      rem: { type: 'raster-dem', tiles: ['mv://rem/{z}/{x}/{y}'], tileSize: 512, minzoom: 8, maxzoom: data.finest.rem, encoding: 'custom', redFactor: 0.1, greenFactor: 0, blueFactor: 0, baseShift: 0 },
      relief: picture('relief', fine),
      aerial: picture('aerial', fine),
      ...(data.finest.spring ? { spring: picture('spring', fine) } : {}),
      vec: { type: 'vector', tiles: ['mv://vec/{z}/{x}/{y}'], minzoom: 6, maxzoom: 14 },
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

      vec('parks-fill', 'parks', { type: 'fill', paint: {
        'fill-color': ['match', ['get', 'k'], 'state_park', C.state, 'sna', C.sna, 'wma', C.wma, 'tribal', C.tribal, C.regional],
        'fill-opacity': ['match', ['get', 'k'], 'tribal', 0.12, 0.92], 'fill-antialias': false } }),
      vec('units-fill', 'units', { type: 'fill', paint: {
        'fill-color': ['match', ['get', 's'], 'easement', C.refugeEase, C.refuge], 'fill-opacity': 0.95, 'fill-antialias': false } }),
      vec('hunting-fill', 'hunting', { type: 'fill', layout: { visibility: 'none' }, filter: is('a', 'open', 'special'), paint: {
        'fill-color': ['match', ['get', 'a'], 'open', C.huntOpen, C.huntSpecial], 'fill-opacity': 0.92, 'fill-antialias': false } }),
      vec('marsh', 'marsh', { type: 'fill', minzoom: 11, paint: { 'fill-color': C.marsh, 'fill-opacity': linear(11, 0.45, 13, 0.75), 'fill-antialias': false } }),

      { id: 'aerial', type: 'raster', source: 'aerial', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 200 } },
      ...(data.finest.spring ? [{ id: 'spring', type: 'raster', source: 'spring', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 200 } }] : []),
      { id: 'relief', type: 'raster', source: 'relief', paint: { 'raster-fade-duration': 0, 'raster-brightness-max': C.shade } },
      vec('water', 'water', { type: 'fill', paint: { 'fill-color': C.water, 'fill-antialias': false } }),      // above the shading: water is flat
      { id: 'flood', type: 'color-relief', source: 'rem', layout: { visibility: 'none' }, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], 0, rgba(C.floodThin, 0), 1, rgba(C.floodThin, 0)] } },

      vec('water-line', 'water', { type: 'line', minzoom: 10, paint: { 'line-color': C.waterLine, 'line-width': linear(10, 0.4, 14, 1), 'line-opacity': 0.9 } }),
      vec('streams', 'streams', { type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.stream, 'line-width': linear(9, ['match', ['get', 'r'], 1, 0.7, 0.3], 13, ['match', ['get', 'r'], 1, 1.7, 1], 16, ['match', ['get', 'r'], 1, 4, 2.2]) } }),
      vec('counties', 'counties', { type: 'line', paint: { 'line-color': C.county, 'line-width': 1, 'line-dasharray': [5, 2.5, 1, 2.5], 'line-opacity': 0.7 } }),
      vec('parks-line', 'parks', { type: 'line', minzoom: 9.5, paint: {
        'line-color': parksLine(C),
        'line-width': linear(10, 0.6, 14, 1.4) } }),
      vec('approved-line', 'approved', { type: 'line', minzoom: 9, layout: { visibility: 'none' }, paint: { 'line-color': C.approved, 'line-width': linear(9, 1, 14, 2), 'line-dasharray': [3, 2.2] } }),
      vec('units-line', 'unit-edge', { type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': C.refugeLine, 'line-width': linear(8, 0.6, 11, 1.1, 14, 2) } }),

      vec('hunting-line', 'hunting', { type: 'line', filter: is('a', 'open', 'special'), layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': C.huntLine, 'line-width': linear(9, 0.8, 14, 2) } }),

      vec('runways', 'runways', { type: 'line', paint: { 'line-color': C.runway, 'line-width': zoom(10, 1, 14, 12, 16, 48) } }),
      vec('roads-local', 'roads', { type: 'line', minzoom: 12.6, filter: is('c', 'local'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.local, 'line-width': zoom(12.6, 0.5, 14, 1.4, 17, 8), 'line-opacity': linear(12.6, 0, 13.2, 1) } }),
      vec('roads-minor', 'roads', { type: 'line', minzoom: 10, filter: is('c', 'county', 'sec'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': C.minor, 'line-width': zoom(10, 0.5, 12, 1.1, 14, 2.8, 17, 12), 'line-opacity': linear(10, 0, 10.8, 1) } }),
      vec('rails', 'rails', { type: 'line', minzoom: 10.5, paint: { 'line-color': C.rail, 'line-width': linear(10.5, 0.6, 15, 1.6), 'line-dasharray': [6, 1.6] } }),
      vec('ramps-case', 'roads', { type: 'line', minzoom: 12, filter: is('c', 'ramp'), paint: { 'line-color': C.casing, 'line-width': roadWidth(1.5) } }),
      vec('roads-case', 'roads', { type: 'line', filter: is('c', 'fwy_i', 'fwy', 'hwy'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'c'], 'fwy_i', C.interstateCase, ['match', ['get', 's'], 'US', C.usCase, C.mnCase]],
        'line-width': zoom(8, ['+', 0.7, ['match', ['get', 'c'], 'fwy_i', 1.1, 'fwy', 0.9, 0.7]], 11, ['+', 1.2, ['match', ['get', 'c'], 'fwy_i', 2.2, 'fwy', 2, 1.6]], 14, ['+', 1.8, ['match', ['get', 'c'], 'fwy_i', 6, 'fwy', 5.5, 5]], 17, ['+', 3, ['match', ['get', 'c'], 'fwy_i', 22, 'fwy', 20, 18]]) } }),
      vec('ramps', 'roads', { type: 'line', minzoom: 12, filter: is('c', 'ramp'), paint: { 'line-color': C.ramp, 'line-width': roadWidth(1) } }),
      vec('roads', 'roads', { type: 'line', filter: is('c', 'fwy_i', 'fwy', 'hwy'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
        'line-color': ['match', ['get', 'c'], 'fwy_i', C.interstate, ['match', ['get', 's'], 'US', C.us, C.mn]], 'line-width': roadWidth(1) } }),

      { id: 'heat', type: 'raster', source: 'heat', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },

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

      point('water-names', 'water', 10.2, { 'text-font': SERIF_ITALIC, 'text-size': linear(10, 13, 15, 18), 'text-max-width': 7 }, text(C.waterText), undefined, large(820, 900)),
      point('park-names', 'park', 10.6, { 'text-font': SERIF_ITALIC, 'text-size': linear(10, 12.5, 15, 16.5), 'text-max-width': 8 }, text(C.parkText), undefined, large(700, 850)),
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
      point('unit-names', 'unit', 8.4, {
        'icon-image': 'stem', 'icon-anchor': 'bottom', 'icon-allow-overlap': false, 'icon-padding': 0,
        'text-field': ['step', ['zoom'], ['get', 'n'], 10.6, ['format', ['get', 'n'], {}, '\n', {}, ['get', 'sub'], { 'text-font': ['literal', SANS], 'font-scale': 0.7 }]],
        'text-font': SERIF, 'text-size': linear(8.4, 13.5, 11, 18, 14, 23), 'text-anchor': 'bottom', 'text-offset': linear(8.4, ['literal', [0, -1.95]], 11, ['literal', [0, -1.5]], 14, ['literal', [0, -1.2]]), 'text-max-width': 9, 'text-line-height': 1.08 },
      { ...text(C.refugeText), 'text-halo-width': 1.8 }),
      { id: 'notes', type: 'symbol', source: 'notes', layout: { 'icon-image': ['concat', 'pin-', ['get', 'icon']], 'icon-anchor': 'bottom', 'icon-size': linear(9, 0.8, 14, 1), 'icon-allow-overlap': true, 'icon-padding': 1,
        'text-field': ['step', ['zoom'], '', 11, ['get', 'n']], 'text-font': SANS_BOLD, 'text-size': linear(11, 12, 15, 14), 'text-anchor': 'bottom', 'text-offset': [0, -2.55], 'text-optional': true, 'text-max-width': 8 }, paint: text(C.mineText) },
      { id: 'pick-point', type: 'symbol', source: 'pick', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'pin-here', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': 1.04,
        'text-field': ['coalesce', ['get', 'n'], ''], 'text-font': SANS_BOLD, 'text-size': 14, 'text-anchor': 'bottom', 'text-offset': [0, -2.7], 'text-allow-overlap': true }, paint: text(C.pick) },
      { id: 'me-dot', type: 'symbol', source: 'me', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'me', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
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

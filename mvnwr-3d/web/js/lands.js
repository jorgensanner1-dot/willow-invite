// All of Minnesota (only in the Android app, which has room for it): parks, forests, wildlife lands and natural areas, playgrounds,
// and who owns a piece of land in the seven counties of the Twin Cities. Lists, search and cards; the drawing is in style.js.
import { el, icon, miles, number, note } from './dom.js';
import { inside, metres } from './geo.js';
import { LAND_KINDS } from './style.js';
import { ICON } from './signs.js';
import { show } from './sheet.js';

const BASE = new URL('../data/land/', import.meta.url).href;
const ONE = { national_park: 'National park', national_monument: 'National monument', national_river: 'National river and recreation area', national_forest: 'National forest', wilderness: 'Wilderness area', refuge: 'National wildlife refuge', wpa: 'Waterfowl production area (federal)',
  state_park: 'State park', state_rec: 'State recreation area', state_wayside: 'State wayside', state_forest: 'State forest', sna: 'State scientific and natural area', wma: 'State wildlife management area', ama: 'State aquatic management area',
  regional_park: 'Regional park', park_reserve: 'Park reserve', special_feature: 'Special park', county_park: 'County park', nature_preserve: 'Nature preserve', conservation_area: 'Conservation area', city_park: 'City park', regional_trail: 'Regional trail', national_trail: 'National scenic trail', state_trail: 'State trail' };
const SHORT = { wma: 'WMA', sna: 'SNA', wpa: 'WPA', ama: 'AMA', refuge: 'NWR', wilderness: 'BWCA BWCAW' };                // people search for these letters too
const SIGHTS = [['Waterfall', ICON.water, 'water', 'waterfall falls'], ['Peak', ICON.natural, '', 'peak hill mountain'], ['Lighthouse', ICON.landmark, 'old', 'lighthouse'], ['Viewpoint', ICON.overlook, '', 'viewpoint overlook'], ['Campground', ICON.camp, 'old', 'campground camping'], ['Beach', ICON.water, 'water', 'beach swimming'], ['Museum', ICON.historic, 'old', 'museum history']];
const PATH = { national_park: ICON.national, national_monument: ICON.national, national_river: ICON.water, national_forest: ICON.statepark, wilderness: ICON.national, refuge: ICON.refuge, wpa: ICON.refuge, state_park: ICON.statepark, state_rec: ICON.statepark, state_wayside: ICON.statepark, state_forest: ICON.statepark, sna: ICON.nature, wma: ICON.refuge, ama: ICON.fishing, nature_preserve: ICON.nature, conservation_area: ICON.nature, regional_trail: ICON.trail, national_trail: ICON.trail, state_trail: ICON.trail };
const NAME = 1, KIND = 2, COUNTY = 3, CITY = 4, LON = 5, LAT = 6, ACRES = 7, ACCESS = 8, W = 9;      // one place of the list, see build/lands.py
let app, map, index = null, play = null, names = null, cities = null, say = {}, loading = null, from = null;
const facts = new Map();

export const startLands = (m, a) => { [map, app] = [m, a]; };

const get = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' did not load'); return r.json(); };
/** The list of all places and playgrounds; read when it is needed for the first time. */
export function lands() {
  loading = loading || Promise.all([get('index.json'), get('play.json'), get('names.json'), get('cities.json'), get('say.json')]).then(([i, p, n, c, s]) => { index = i; play = p; names = n; cities = c.map(unfold); say = s; }, e => { loading = null; throw e; });
  return loading;
}
async function factsOf(i) {
  const n = i % index.n;
  if (!facts.has(n)) facts.set(n, get('f' + n + '.json'));
  return (await facts.get(n))[index.places[i][0]] || {};
}
const kindOf = p => LAND_KINDS[p[KIND]], isTrail = p => /_trail$/.test(kindOf(p));
const county = p => { const c = p[COUNTY] < 0 ? '' : index.counties[p[COUNTY]]; return !c ? '' : /,| and /.test(c) ? c.replace(/, ([^,]+)$/, ' and $1') + ' counties' : c + ' County'; };
const size = p => (isTrail(p) ? (p[ACRES] ? number(p[ACRES], p[ACRES] % 1 ? 1 : 0) + ' miles' : '') : p[ACRES] ? (p[ACRES] < 0.5 ? 'less than half an acre' : number(p[ACRES], p[ACRES] < 10 && p[ACRES] % 1 ? 1 : 0) + (p[ACRES] === 1 ? ' acre' : ' acres')) : '');
/** The border of a city is written as steps in ten-thousandths of a degree. */
function unfold([name, rings]) {
  const box = [Infinity, Infinity, -Infinity, -Infinity], shape = rings.map(r => {
    const line = [];
    for (let i = 0, x = 0, y = 0; i < r.length; i += 2) {
      line.push([(x += r[i]) / 1e4, (y += r[i + 1]) / 1e4]);
      box[0] = Math.min(box[0], x / 1e4); box[1] = Math.min(box[1], y / 1e4); box[2] = Math.max(box[2], x / 1e4); box[3] = Math.max(box[3], y / 1e4);
    }
    return line;
  });
  return { name, box, geometry: { type: 'Polygon', coordinates: shape } };
}
/** The city that a point lies in, or null. */
export const cityAt = p => { const c = (cities || []).find(c => p[0] > c.box[0] && p[0] < c.box[2] && p[1] > c.box[1] && p[1] < c.box[3] && inside(p, c.geometry)); return c ? c.name : null; };

/** The nearest city, town or village: { name, off } with the distance in metres. */
export function nearestTown(at) {
  if (!names) return null;
  let best = null, off = Infinity;
  for (const t of names.towns) {
    if (t[3] > 5) continue;                                                         // parts of a town, and names of places without houses
    const d = Math.hypot((t[1] - at[0]) * 0.7, t[2] - at[1]);
    if (d < off) [best, off] = [t, d];
  }
  return best && { name: best[0], off: metres(at, [best[1], best[2]]) };
}
const middle = () => { const c = map.getCenter(); return [c.lng, c.lat]; };
/** The lists keep their order while somebody goes through them one card after the other, although the map moves. */
export const sortFromHere = () => { from = middle(); };
const far = at => { const m = metres(from || middle(), at) / 1609.344; return m < 0.2 ? '' : ', ' + miles(m) + ' away'; };
export const landsReady = () => Boolean(index);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- lists and search ----------

const landRow = (row, i, why, how) => { const p = index.places[i]; return row({ path: PATH[kindOf(p)] || ICON.park, name: p[NAME], detail: ONE[kindOf(p)] + (how === 'far' ? far([p[LON], p[LAT]]) : county(p) ? ', ' + (p[CITY] && kindOf(p) === 'city_park' ? p[CITY] : county(p)) : ''), why, go: () => openLand(i) }); };
const playRow = (row, q, how) => { const p = play.play[q]; return row({ path: ICON.play, tone: 'house', name: p[0], detail: (p[9] !== null ? 'Notable playground' : 'Playground') + (how === 'far' ? far([p[1], p[2]]) + (p[3] ? ', ' + p[3] : '') : p[3] ? ', ' + p[3] : ''), go: () => openPlay(q) }); };

/** Kinds for the page Places: [name, function that gives the rows]. The nearest ones come first. */
export function landGroups(row) {
  const near = (list, at) => { const m = from || middle(); return list.map(i => [metres(m, at(i)), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]); }, MOST = 60;
  const some = (kinds, words) => () => {
    if (!index) return null;
    const set = new Set(kinds.map(k => LAND_KINDS.indexOf(k))), all = near(index.places.flatMap((p, i) => (set.has(p[KIND]) ? [i] : [])), i => [index.places[i][LON], index.places[i][LAT]]);
    return [el('li', { class: 'meta' }, number(all.length) + ' ' + words + ', the nearest to the middle of the map first'), ...all.slice(0, MOST).map(i => landRow(row, i, null, 'far')), all.length > MOST ? el('li', { class: 'meta' }, 'To see others, move the map there, or search for a name') : null].filter(Boolean);
  };
  return [
    ['State and national parks', some(['national_park', 'national_monument', 'national_river', 'state_park', 'state_rec', 'state_wayside'], 'parks')],
    ['Notable playgrounds', () => { if (!play) return null; const seen = new Set(), list = near(play.play.flatMap((p, q) => (p[9] !== null && !seen.has(p[9]) && seen.add(p[9]) ? [q] : [])), q => [play.play[q][1], play.play[q][2]]); return [el('li', { class: 'meta' }, list.length + ' playgrounds that are worth a trip, the nearest to the middle of the map first'), ...list.map(q => playRow(row, q, 'far'))]; }],
    ['State and regional trails', some(['state_trail', 'regional_trail', 'national_trail'], 'trails')],
    ['Regional and county parks', some(['regional_park', 'park_reserve', 'special_feature', 'county_park'], 'parks')],
    ['Natural areas', some(['sna', 'nature_preserve', 'conservation_area', 'wilderness'], 'natural areas')],
    ['Wildlife lands', some(['refuge', 'wma', 'wpa'], 'wildlife areas')],
    ['Fishing access', some(['ama'], 'places where the state has land or a right for anglers at the water')],
    ['Forests', some(['national_forest', 'state_forest'], 'forests')],
    ['City parks', some(['city_park'], 'city parks')],
  ];
}

export function landEntries(row) {
  if (!index) return [];
  const list = index.places.map((p, i) => ({ name: p[NAME], at: [p[LON], p[LAT]], pull: PULL[kindOf(p)], says: say[i] ? [[say[i]]] : [], kind: ONE[kindOf(p)] + ' ' + (SHORT[kindOf(p)] || ''), where: (p[COUNTY] < 0 ? '' : index.counties[p[COUNTY]]) + ' ' + p[CITY], minor: kindOf(p) === 'city_park' || kindOf(p) === 'wpa', go: why => landRow(row, i, why) }));
  for (const [name, i] of index.alias) list.push({ name, at: [index.places[i][LON], index.places[i][LAT]], pull: 0.5, go: why => landRow(row, i, why || 'Also called ' + name) });
  const seen = new Set();                                                            // a park with three playgrounds is listed once
  play.play.forEach((p, q) => { if (p[8] && !seen.has(p[0] + p[3]) && seen.add(p[0] + p[3])) list.push({ name: p[0], at: [p[1], p[2]], pull: p[9] === null ? 1.2 : 0.5, kind: 'playground', where: p[3] || '', minor: p[9] === null, go: () => playRow(row, q) }); });
  const by = c => names.counties[c] + ' County';
  for (const t of names.sights) { const [one, path, tone, words] = SIGHTS[t[3]]; list.push({ name: t[0], at: [t[1], t[2]], kind: words, where: names.counties[t[4]], minor: t[3] > 4, go: () => row({ path, tone, name: t[0], detail: one + ', ' + by(t[4]), go: () => app.lookAtName([t[1], t[2]], 14.6, t[0]) }) }); }
  for (const t of names.towns) list.push({ name: t[0], at: [t[1], t[2]], pull: [0, 0.05, 0.2, 0.6, 1, 1.5, 2][t[3]], kind: 'town', minor: t[3] > 2, go: () => row({ path: ICON.town, tone: 'old', name: t[0], detail: ({ 1: 'City', 2: 'City', 3: 'Town' }[t[3]] || 'Place') + ', ' + by(t[4]), go: () => app.lookAtName([t[1], t[2]], t[3] === 1 ? 12 : 13, t[3] > 4 && t[0]) }) });
  for (const w of names.waters) list.push({ name: w[0], at: [w[1], w[2]], kind: w[3] ? 'river' : 'water', minor: true, go: () => row({ path: ICON.water, tone: 'water', name: w[0], detail: (w[3] ? 'River' : /Lake/.test(w[0]) ? 'Lake' : 'Water') + ', ' + by(w[4]), go: () => app.lookAtName([w[1], w[2]], w[3] ? 11.5 : 13, w[0]) }) });
  return list;
}
/** A well-known place counts as if it were closer. */
const PULL = { national_park: 0.05, national_monument: 0.1, national_river: 0.2, national_forest: 0.1, wilderness: 0.1, state_park: 0.12, state_rec: 0.2, refuge: 0.2, state_forest: 0.4, regional_park: 0.4, park_reserve: 0.4, regional_trail: 0.6, national_trail: 0.1, state_trail: 0.3, sna: 0.7, ama: 1.5, wpa: 1.2 };
/** Of two hits that fit equally well, the one closer to the middle of the map comes first. */
export const closeness = at => (at ? metres(from || middle(), at) : 0);

// ---------- cards ----------

const lines = items => el('ul', { class: 'plain' }, items.map(t => el('li', {}, t)));
const section = (name, ...content) => (content.some(Boolean) ? [el('h3', {}, name), ...content] : []);
const list = v => (Array.isArray(v) ? v : v ? [v] : []);
/** `at` is a point, or an address in words. */
const go = at => at && el('a', { class: 'action main', target: '_blank', rel: 'noopener', href: 'https://www.google.com/maps/dir/?api=1&destination=' + (typeof at === 'string' ? encodeURIComponent(at) : at[1].toFixed(6) + '%2C' + at[0].toFixed(6)) }, icon('M12 3 21 12l-9 9-9-9zM9 14v-2.5h5.5M12.5 9l2.5 2.5-2.5 2.5'), 'Directions');
const turn = () => el('button', { type: 'button', class: 'action turns', onclick: () => app.lookAround() }, icon('M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.5 3v4h-4'), 'Look around');
const phones = v => String(v).split(/(\(?\d{3}\)?[- .]\d{3}[-.]\d{4})/).map((t, i) => (i % 2 ? el('a', { href: 'tel:+1' + t.replace(/\D/g, '') }, t) : t));
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const page = u => el('a', { href: u, target: '_blank', rel: 'noopener' }, host(u));
const dl = rows => { const some = rows.filter(([, v]) => v && (!Array.isArray(v) || v.length)); return some.length ? el('dl', { class: 'facts', style: 'margin-top:14px' }, some.map(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null; };
const ACCESS_WORDS = [null, 'Not open everywhere or at all times', 'Closed now', 'Whether visitors may enter is not known'];

export async function openLand(i, fresh, stay) {
  await lands();
  const p = index.places[i];
  if (!p) return;
  show(landPage(i), { fresh });
  app.lookAtLand(view(i), stay);
}

/** `least`: farther out than this zoom level the line of a trail is not stored, see build/state/lands.py. */
const view = i => { const p = index.places[i], trail = isTrail(p); return { i, name: p[NAME], at: [p[LON], p[LAT]], box: p.slice(W, W + 4), trail, least: trail ? (p[ACRES] > 60 ? 6 : p[ACRES] > 20 ? 7 : 8) : 0 }; };

function landPage(i) {
  const p = index.places[i], k = kindOf(p), box = el('div', {});
  factsOf(i).then(f => fill(box, p, k, f)).catch(() => box.append(el('p', { class: 'meta' }, 'The details did not load')));
  return {
    key: 'land-' + i, title: p[NAME], level: 'half',
    onLeave: () => app.pick(null), onReturn: () => app.lookAtLand(view(i)),
    build: () => el('div', {}, el('p', { class: 'meta' }, [ONE[k], size(p), k === 'city_park' && p[CITY] ? p[CITY] : county(p)].filter(Boolean).join(', ')), box),
  };
}

function fill(box, p, k, f) {
  const large = p[ACRES] > 2500 || /forest|wilderness|river/.test(k);                 // the middle of a large land can be far from any road: there the way goes to its gate, its parking place or its office
  const at = f.gate || (f.lots && f.lots[0]) || (large ? (f.address ? f.address.replace(/\s*\([^)]*\)/g, '') : null) : [p[LON], p[LAT]]), state = p[ACCESS], closed = list(f.closed), notes = list(f.notes || f.note);
  const own = { ama: state === 1 ? 'This is private land. The state has only the right for anglers to walk and fish along the water' : null }[k];
  box.replaceChildren(...[
    el('div', { class: 'actions' }, isTrail(p) ? null : go(at), turn()),
    state === 1 || state === 2 || closed.length ? el('div', { class: 'notices' }, state === 2 || state === 1 ? el('p', {}, el('strong', {}, ACCESS_WORDS[state])) : null, closed.map(t => el('p', {}, t)), el('small', {}, 'As of December 27, 2026')) : null,
    state === 3 && k !== 'ama' ? el('p', { class: 'meta' }, ACCESS_WORDS[3]) : null,
    f.about || f.known_for ? el('p', { class: 'lead' }, f.about || f.known_for) : null,
    own ? el('p', {}, own) : null,
    ...section('What you can do', list(f.activities).length ? el('p', {}, upper(list(f.activities).join(', ').toLowerCase())) : null, f.allowed_uses ? el('p', {}, f.allowed_uses) : null, list(f.also_allowed).length ? el('p', {}, 'Also allowed: ' + list(f.also_allowed).join(', ')) : null,
      f.trails ? (typeof f.trails === 'string' ? el('p', {}, f.trails) : lines(f.trails.map(t => t.name + (t.miles ? ', ' + t.miles + ' miles' : '')))) : null),
    f.part !== undefined ? el('ul', { class: 'rows', style: 'margin-top:12px' }, el('li', {}, el('button', { class: 'row', type: 'button', onclick: () => openLand(f.part) }, icon(ICON.park), el('span', {}, el('strong', {}, index.places[f.part][NAME]), el('small', {}, 'the larger park that this place is a part of'))))) : null,
    dl([['Kind', k === 'city_park' && f.type && f.type !== 'park' ? upper(f.type) : null], ['Hours', f.hours], ['Fee', f.fee], ['Permit', f.permit], ['Address', f.address], ['Phone', f.phone && phones(f.phone)], ['Camping', f.camping], ['Dogs', f.dogs], ['Wheelchairs', f.wheelchair], ['Playground', f.play === 'yes' ? 'yes' : null], ['Known game', list(f.game).join(', ')], ['Water', list(f.waters).join(', ') + (f.trout_stream ? ' (trout stream)' : '')], ['Shore', f.shoreline], ['Open since', f.established || f.public_since], ['Run by', f.manager], ['Page', f.url && page(f.url)], ['Map to print', f.map_pdf && page(f.map_pdf)]]),
    ...section('Hunting', f.hunting ? el('p', {}, f.hunting) : null, list(f.hunts_2026_2027).length ? lines(list(f.hunts_2026_2027)) : null),
    ...section('Rules', f.rules ? el('p', {}, f.rules) : null, list(f.restrictions).length ? lines(list(f.restrictions)) : null),
    ...section('Good to know', notes.length + list(f.alerts).length ? lines([...notes, ...list(f.alerts)]) : null, f.private_land ? el('p', {}, f.private_land) : null, list(f.other_names).length ? el('p', { class: 'meta' }, 'Also called ' + list(f.other_names).join(', ')) : null, f.designated ? el('p', { class: 'meta' }, f.designated) : null),
    ...section('Campgrounds', list(f.campgrounds).length ? lines(list(f.campgrounds)) : null),
    ...section('Getting there', list(f.directions).length ? list(f.directions).slice(0, 4).map(t => el('p', {}, t)) : null, f.lots && f.lots.length > 1 ? el('p', { class: 'meta' }, number(f.lots.length) + ' parking places, shown on the map with a blue P') : f.lots && f.lots.length ? el('p', { class: 'meta' }, 'The blue P on the map shows where to park') : null),
    ...section('Parts', list(f.parts).length > 1 ? lines(list(f.parts).slice(0, 30).map(t => t.name + (t.acres ? ', ' + number(t.acres) + ' acres' : ''))) : null),
    el('p', { class: 'meta', style: 'margin-top:14px' }, 'Read on December 27, 2026. Signs at the place count more than this card'),
  ].flat(Infinity).filter(Boolean));
}

export async function openPlay(q, fresh, stay) {
  await lands();
  const p = play.play[q];
  if (!p) return;
  show(playPage(q), { fresh });
  app.lookAtPlace({ at: [p[1], p[2]] }, stay);
}

function playPage(q) {
  const [name, lon, lat, city, cty, setting, , access, named, big, surface, from, theme, equipment, school, hours] = play.play[q], f = big === null ? {} : play.notable[big], at = [lon, lat];
  const where = { park: 'in a park', school: 'at a school', church: 'at a church', housing: 'in a housing area', campground: 'at a campground', childcare: 'at a child care center', business: 'at a business', 'rest area': 'at a rest area', attraction: 'at an attraction' }[setting] || '';
  return {
    key: 'play-' + q, title: name, level: 'half',
    onLeave: () => app.pick(null), onReturn: () => app.lookAtPlace({ at }),
    build: () => el('div', {},
      el('p', { class: 'meta' }, [big !== null ? 'Notable playground' : 'Playground', big !== null && f.tags && f.tags.length ? f.tags.join(', ') : where, city || (cty ? cty + ' County' : '')].filter(Boolean).join(', ')),
      el('div', { class: 'actions' }, go(at), turn()),
      f.text || f.known_for ? el('p', { class: 'lead' }, f.text || f.known_for) : null,
      school ? el('p', {}, 'A school playground. During school hours it is normally not open to others') : access === 'restricted' && big === null ? el('p', {}, 'This playground is not open to everyone') : null,
      dl([['Park', f.park], ['Ages', f.ages], ['Hours', f.hours || hours], ['Season', f.season], ['Fee', f.fee], ['Ground', f.surface || surface], ['Restroom', f.restroom], ['Fence', f.fence], ['Theme', theme], ['Equipment', equipment && String(equipment).replace(/_/g, ' ').replace(/[;,]\s*/g, ', ')], ['Size', f.size], ['Opened', f.opened], ['Phone', f.phone && phones(f.phone)], ['Run by', f.manager], ['Page', f.url && page(f.url)]]),
      f.note ? el('p', { style: 'margin-top:10px' }, f.note) : null,
      el('p', { class: 'meta', style: 'margin-top:14px' }, big !== null ? 'Read on December 27, 2026' : (named ? '' : 'This playground has no name in the map data. ') + (from && /near|next/.test(from) ? 'It is named after a place beside it. ' : '') + 'From OpenStreetMap, where volunteers draw the map')),
  };
}

/** For the About page. */
export const STATE = [
  'Outside of the refuge map the land is drawn from OpenStreetMap, a public map that volunteers make. The ground is less exact there: one height for every 180 feet, and for every 90 feet where the land is steep. So small banks and ditches are missing. The height of most buildings is estimated.',
  'The parks and wildlife lands come from the lists of the agencies that run them. City parks were put together from the lists of cities and counties, which are of different age, so a small park may be missing or may have changed.',
  'Inside the border of a state park, a national park or a forest there can be private land. The app colors the public part where the agency has published it.',
  'The owners of land come from the tax records of the counties. The records are public, but please keep this app to yourself: do not pass its file on, because it holds the names of private people.',
];
export const CREDITS = [
  'Roads, paths, lakes, rivers, buildings and names: OpenStreetMap contributors, December 26, 2026, under the Open Database License (openstreetmap.org/copyright), in the form of Protomaps',
  'Ground heights: U.S. Geological Survey, 3D Elevation Program, through the Terrain Tiles on Amazon Web Services',
  'State parks, state forests, wildlife and aquatic management areas, scientific and natural areas and their rules: Minnesota Department of Natural Resources',
  'National parks, monuments and rivers: National Park Service. National wildlife refuges and waterfowl production areas: U.S. Fish and Wildlife Service. National forests and the Boundary Waters: U.S. Forest Service. North Country Trail: North Country Trail Association',
  'Regional, county and city parks: the counties, cities and park districts, Metropolitan Council, U.S. Geological Survey (Protected Areas Database), and OpenStreetMap contributors where no other record exists',
  'Playgrounds: OpenStreetMap contributors; the notable ones from the pages of the parks that run them',
  'Owners of land: Anoka, Carver, Dakota, Hennepin, Ramsey, Scott and Washington counties, through the Metropolitan Council (MetroGIS). The counties give these records as they are and do not promise that they are free of mistakes',
];

/** What a small sign of the state-wide map stands for. */
export const spotKind = k => ({ view: 'Viewpoint', boat: 'Boat launch or harbor', info: 'Information board', fall: 'Waterfall', peak: 'Hilltop', light: 'Lighthouse', museum: 'Museum', shelter: 'Shelter', beach: 'Beach', tap: 'Drinking water', restroom: 'Restroom', camp: 'Campground', picnic: 'Picnic place', trailhead: 'Trailhead', fishing: 'Fishing spot' }[k] || 'Place');

// ---------- owners ----------

/** The card of one piece of land. The names of the owners are also on the map from close by; there is no search for them. */
export function openOwner(t, at, fresh) {
  const what = ['Private', 'A company or organization', 'Public'][t.k];
  show({
    key: 'owner', title: t.a || 'A piece of land', level: 'half',
    onLeave: () => app.pick(null),
    build: () => el('div', {},
      el('p', { class: 'meta' }, [t.c, t.m !== undefined && number(t.m, t.m < 10 ? 2 : 0) + (t.m === 1 ? ' acre' : ' acres')].filter(Boolean).join(', ')),
      el('div', { class: 'actions' }, go(at), turn()),
      t.o ? [el('h3', {}, t.t ? 'Who pays the property tax' : 'Owner'), el('p', { class: 'lead' }, t.o), t.t ? el('p', { class: 'meta' }, 'This county publishes only the name of the taxpayer. That is usually the owner, but not always') : null, t.l ? el('p', { class: 'meta' }, 'This county writes the family name first') : null]
        : [el('h3', {}, 'Owner'), el('p', {}, 'The public record gives no owner for this piece of land')],
      dl([['Kind of owner', t.o ? what : null], ['Used as', t.u], ['Units', t.n > 1 ? number(t.n) + ', each taxed on its own' : null]]),
      t.k === 2 ? el('p', { style: 'margin-top:10px' }, 'Public land is not always open to visitors. Airports, waterworks, schools and land of tribal nations are public land too') : null,
      el('p', { class: 'meta', style: 'margin-top:14px' }, 'From the counties’ tax records of December 2026 (Washington County: October 2026). The lines are drawn for tax purposes and are not a survey')),
  }, { fresh });
  app.markOwner(t, at);
}

/** What the layers page says when the owners are switched on. */
export function ownersNote() {
  const [lon, lat] = middle(), there = lon > -94.02 && lon < -92.73 && lat > 44.47 && lat < 45.42;
  if (!there) note('The owners are there for the seven counties of the Twin Cities: Anoka, Carver, Dakota, Hennepin, Ramsey, Scott and Washington', 9000, ['Go there', () => app.lookAtName([-93.265, 44.978], 15.3)]);
  else if (map.getZoom() < 14) note('Zoom in closer to see the single pieces of land', 8000, ['Zoom in', () => map.easeTo({ zoom: 15.3, duration: 900 })]);
  else note('Tap a piece of land to see who owns it', 5000);
}
export const landCount = () => (index ? index.places.length : 0);

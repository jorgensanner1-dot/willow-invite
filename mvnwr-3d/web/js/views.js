// What the sheet can show: the list of places, one card per refuge unit, trail and place, the layers, and the notes about the map.
import { el, svg, icon, number, miles, clamp } from './dom.js';
import { ICON } from './signs.js';
import { makeSearch } from './search.js';
import { metres } from './geo.js';
import { setLevel } from './sheet.js';
import { photosPart } from './photos.js';
import { myNotes, myRoutes, noteRow, routeRow, whenMineChanges } from './mine.js';
import { LIVE, LIVE_CREDITS } from './online.js';
import { lands, landsReady, landGroups, landEntries, closeness, sortFromHere, CREDITS, STATE } from './lands.js';

export const KIND = {
  visitor_center: 'Visitor center', trailhead: 'Parking and trailhead', entrance: 'Trail entrance, no parking', boat_launch: 'Boat launch', overlook: 'Overlook', fishing: 'Fishing spot',
  historic: 'Historic place', restroom: 'Restroom', kiosk: 'Information board', picnic: 'Picnic place', park: 'Park', nature: 'Nature center or garden', natural: 'Natural feature', landmark: 'Landmark',
};
const IN_APP = /MVNWRApp\//.test(navigator.userAgent);
const ABOUT = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5.5M12 7.6v.1';
const TONE = { boat_launch: 'water', fishing: 'water', historic: 'old', landmark: 'old', visitor_center: 'house' };
const LAND = [
  ['fee', 'Owned by the U.S. Fish and Wildlife Service', 'var(--owned)'],
  ['agreement', 'Managed under an agreement with the owner', 'var(--agreed)'],
  ['easement', 'Private land whose owner has agreed by contract to protect it for wildlife (an easement)', 'var(--eased)'],
];

export function makeViews(app) {
  const { data } = app;
  const unit = id => data.units.find(u => u.id === id);
  const trail = id => data.trails.find(t => t.id === id);
  const spot = id => data.places.find(p => p.id === id);

  // ---------- lists ----------
  /** `why` says what on the card fits the words that were searched for. */
  function row({ path, tone = '', name, detail, why, go }) {
    return el('li', {}, el('button', { class: 'row ' + tone, type: 'button', onclick: go },
      icon(path), el('span', {}, el('strong', {}, name), detail ? el('small', {}, detail) : null, why ? el('small', { class: 'why' }, why) : null)));
  }
  const unitRow = (u, why) => row({ path: ICON.unit, name: u.name + ' Unit', detail: number(u.acres) + ' acres' + (u.near ? ', near ' + u.near : ''), why, go: () => app.openUnit(u.id) });
  const inUnit = (thing, here) => (thing.unit && thing.unit !== here ? ', ' + unit(thing.unit).name + ' Unit' : '');
  const trailRow = (t, here, why) => row({ path: ICON.trail, tone: 'path', name: t.name, detail: t.short + inUnit(t, here), why, go: () => app.openTrail(t.id) });
  const spotRow = (p, here, why) => row({ path: ICON[p.kind], tone: TONE[p.kind], name: p.name, detail: KIND[p.kind] + inUnit(p, here), why, go: () => app.openPlace(p.id) });
  const valleyRow = () => row({ path: 'M3 18.5c4 0 3.5-5 7.5-5s3.5-6 10.5-6.5M3 7.5h4M17 18.5h4', name: 'The whole valley', detail: 'from Fort Snelling to Henderson', go: () => app.lookAtValley() });

  const stateRow = () => row({ path: 'M5 5h5.5V3.5L12 5l3 .5 4.5.5L15 10v4l3 3.5V20H6v-6.5L5 11z', name: 'All of Minnesota', detail: 'from above', go: () => app.lookAtState() });

  const missing = () => el('li', { class: 'meta' }, 'The map of all Minnesota, with its parks, playgrounds and owners of land, comes in a second file. Install that too, and it appears here');

  const GROUPS = [
    ['Refuge units', () => [valleyRow(), app.whole ? stateRow() : IN_APP ? missing() : null, el('li', { class: 'meta' }, 'The refuge has 13 separate areas, which are called units'), ...data.units.map(u => unitRow(u))].filter(Boolean)],
    ['Trails', () => [...data.trails].sort((a, b) => a.name.localeCompare(b.name)).map(t => trailRow(t))],
    ['Visitor centers and parking', () => data.places.filter(p => p.kind === 'visitor_center' || p.kind === 'trailhead').map(p => spotRow(p))],
    ['Boat launches', () => data.places.filter(p => p.kind === 'boat_launch').map(p => spotRow(p))],
    ['Sights', () => data.places.filter(p => !['visitor_center', 'trailhead', 'entrance', 'boat_launch', 'restroom', 'kiosk'].includes(p.kind)).map(p => spotRow(p))],
  ];
  if (app.whole) {
    for (const g of GROUPS.slice(1)) g[0] = 'Refuge: ' + g[0].charAt(0).toLowerCase() + g[0].slice(1);
    GROUPS.splice(1, 0, ...landGroups(row));
  }
  let group = 0;

  // ---------- search ----------
  const AREA = { state_park: 'State park or recreation area', regional: 'Regional park', sna: 'State scientific and natural area', wma: 'State wildlife management area', tribal: 'Land of the community' };
  const near = at => {
    let best = null, off = Infinity;
    for (const t of data.towns) {
      const d = t.kind === 'township' ? Infinity : metres(at, t.at);
      if (d < off) [best, off] = [t.name, d];
    }
    return best;
  };
  function entries() {
    const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
    const list = data.units.map(u => ({ name: u.name + ' Unit', kind: 'refuge ' + (u.near || ''), go: why => unitRow(u, why),
      says: [...u.see.map(([name, words]) => [name + (words ? '. ' + words : '')]), ...u.do.map(d => [upper(d)]), ...(u.hunt || []).map(h => [upper((h.area ? h.area + ': ' : '') + h.text)]), u.text, u.access, u.know] }));
    for (const p of data.places) list.push({ name: p.name, kind: KIND[p.kind] + inUnit(p), says: [p.text, p.note, p.parking && ['Parking: ' + p.parking], p.address && [p.address]], go: why => spotRow(p, null, why) });
    for (const t of [...data.trails].sort((a, b) => a.name.localeCompare(b.name))) {
      list.push({ name: t.name, kind: 'trail' + inUnit(t), go: why => trailRow(t, null, why),
        says: [t.uses && ['Open to ' + sentence(t.uses, false)], t.surface && [t.surface], t.dogs && ['Dogs: ' + t.dogs], t.level && [upper(t.level)], [t.short], t.text, t.note] });
    }
    for (const [topic, words] of data.refuge.rules) list.push({ name: topic, says: [words], rule: true, go: why => row({ path: ABOUT, name: topic, detail: 'Refuge rules', why, go: () => app.openAbout(topic) }) });
    list.push({ name: 'Minnesota River', go: () => row({ path: ICON.water, tone: 'water', name: 'Minnesota River', detail: 'Fly along it from Henderson to Fort Snelling', go: () => app.flyRiver() }) });
    const other = (name, kind, path, tone, at, zoom, detail, sign) => list.push({ name, kind, minor: true, go: () => row({ path, tone, name, detail: detail(), go: () => app.lookAtName(at, zoom, sign && name) }) });
    for (const t of data.towns) other(t.name, 'town', ICON.town, 'old', t.at, 12.6, () => ({ city: 'City', township: 'Township' }[t.kind] || 'Community'));
    for (const n of data.names) {
      const { kind, n: name, k } = n.properties, at = n.geometry.coordinates;
      if (kind === 'park' && !(app.whole && k !== 'tribal')) other(name, AREA[k] + ({ wma: ' WMA', sna: ' SNA' }[k] || ''), ICON.park, '', at, 13, () => AREA[k] + ', near ' + near(at));
      if (kind === 'water') other(name, 'water' + (name === 'Bde Maka Ska' ? ' lake calhoun' : ''), ICON.water, 'water', at, 13.4, () => (/Marsh|Slough|Swamp/.test(name) ? 'Marsh' : /Lake/.test(name) ? 'Lake' : /Pond/.test(name) ? 'Pond' : 'Water') + ', near ' + near(at));
    }
    for (const s of data.streams) other(s.name, 'stream creek river', ICON.water, 'water', s.at, 13, () => 'Stream, near ' + near(s.at), true);
    if (app.whole) list.push(...landEntries(row));
    for (const n of myNotes()) list.push({ name: n.name || 'Note', kind: 'my note', says: [n.text], go: () => noteRow(n, row) });
    for (const r of myRoutes()) list.push({ name: r.name, kind: 'my route', go: () => routeRow(r, row) });
    return list;
  }
  let search = null;
  whenMineChanges(() => { search = null; });
  const MOST = 80;
  function find(words) {
    search = search || makeSearch(entries(), closeness);
    const hits = search(words), rows = hits.slice(0, MOST).map(make => make());
    if (hits.instead) rows.unshift(el('li', { class: 'meta' }, 'Nothing has this name. These are the results for ' + hits.instead));
    if (hits.length > MOST) rows.push(el('li', { class: 'meta' }, 'There are ' + (hits.length - MOST) + ' more. Type more letters to find the right one'));
    return rows;
  }

  function placesPage({ search = false } = {}) {
    if (app.whole) sortFromHere();
    let input, kinds, fill;
    let words = '';
    return {
      key: 'places', title: 'Places', level: search ? 'full' : 'half',
      top() {
        kinds = el('div', { class: 'kinds', role: 'group', 'aria-label': 'Kinds of places' }, GROUPS.map(([name], i) =>
          el('button', { type: 'button', 'aria-pressed': String(i === group), onclick: () => { group = i; input.value = words = ''; if (app.whole) sortFromHere(); fill(); } }, name)));
        input = el('input', { type: 'search', id: 'find', placeholder: 'Place, trail, lake, animal or activity', 'aria-label': 'Search', autocomplete: 'off', enterkeyhint: 'search', value: words,
          oninput: () => { words = input.value; fill(); }, onclick: () => setLevel('full') });        // the keyboard takes the lower half of the screen
        input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });             // and goes away again
        return el('div', { class: 'find' }, input, kinds);
      },
      build() {
        const list = el('ul', { class: 'rows' });
        fill = () => {
          const rows = words.trim() ? find(words) : GROUPS[group][1]();
          if (!rows) {                                                              // the list of all Minnesota is read when it is needed for the first time
            list.replaceChildren(el('li', { class: 'meta' }, 'Reading the list'));
            lands().then(() => { search = null; if (list.isConnected) fill(); }, () => list.replaceChildren(el('li', { class: 'meta' }, 'The list did not load')));
            return;
          }
          list.replaceChildren(...(rows.length ? rows : [el('li', { class: 'meta' }, 'Nothing found. Try one word, such as a town, a lake, an animal or an activity like skiing')]));
          if (list.parentElement) list.parentElement.scrollTop = 0;
          kinds.hidden = Boolean(words.trim());
          [...kinds.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === group)));
        };
        fill();
        if (app.whole && !landsReady()) lands().then(() => { search = null; if (list.isConnected && words.trim()) fill(); }, () => {});
        requestAnimationFrame(() => { const b = kinds.children[group]; kinds.scrollLeft = b.offsetLeft - kinds.offsetLeft - (kinds.clientWidth - b.offsetWidth) / 2; });      // the chosen kind is in view
        return list;
      },
      focus: search ? () => input.focus() : undefined,
    };
  }

  // ---------- pieces of a card ----------
  const lines = items => el('ul', { class: 'plain' }, items.map(t => el('li', {}, t)));
  const section = (name, ...content) => (content.some(Boolean) ? [el('h3', {}, name), ...content] : []);

  function sources(ids) {
    const list = (ids || []).map(id => data.sources[id]).filter(Boolean);
    if (!list.length) return null;
    return el('details', { class: 'sources' }, el('summary', {}, 'Sources, read on ' + day(list.map(s => s.read).sort()[0])),
      el('ul', {}, list.map(s => el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title), el('small', {}, s.publisher)))));
  }

  /** What is closed or being built, with the day it was announced. A notice with an end is left out once that day has passed. */
  function notices(card) {
    const today = new Date().toLocaleDateString('en-CA');
    const list = data.notices.filter(n => (!card || n.on.includes(card)) && !(n.until && n.until < today));
    return list.length ? el('div', { class: 'notices' }, list.map(n => el('p', {}, n.text, el('small', {}, 'As of ' + day(n.asOf) + (n.still ? ', and still listed on ' + day(n.still) : '')
      + (!n.until && Date.now() - new Date(n.still || n.asOf) > 180 * 864e5 ? '. This was more than half a year ago, so call ' + data.refuge.phone + ' and ask' : ''))))) : null;
  }

  const walkIcon = 'M7 5l11 7-11 7z';
  const roundIcon = 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.5 3v4h-4';
  const wayIcon = 'M12 3 21 12l-9 9-9-9zM9 14v-2.5h5.5M12.5 9l2.5 2.5-2.5 2.5';
  const turnButton = main => el('button', { type: 'button', class: 'action turns' + (main ? ' main' : ''), onclick: () => app.lookAround() }, icon(roundIcon), 'Look around');
  const action = (words, path, go, main) => el('button', { type: 'button', class: 'action' + (main ? ' main' : ''), onclick: go }, icon(path), words);
  const directions = p => el('a', { class: 'action main', target: '_blank', rel: 'noopener', href: 'https://www.google.com/maps/dir/?api=1&destination=' + p.at[1].toFixed(6) + '%2C' + p.at[0].toFixed(6) }, icon(wayIcon), 'Directions');

  // ---------- cards ----------
  function unitPage(id) {
    const u = unit(id);
    return {
      key: 'unit-' + id, title: u.name + ' Unit',
      onLeave: () => app.pick(null),
      onReturn: () => app.lookAtUnit(u),
      build: () => el('div', {},
        el('p', { class: 'meta' }, number(u.acres) + ' acres' + (u.near ? ', near ' + u.near : '')),
        el('div', { class: 'actions' }, turnButton(true),
          u.mile !== undefined ? action('Fly from here', walkIcon, () => app.flyRiver(u.mile)) : null),
        el('p', { class: 'lead' }, u.text),
        notices('unit-' + id),
        section('What you may see', el('ul', { class: 'plain' }, u.see.map(([name, words]) => el('li', {}, el('strong', {}, name), words ? el('span', {}, words) : null)))),
        section('What you can do', el('p', {}, sentence(u.do))),
        section('Getting in', u.access ? el('p', {}, u.access) : null),
        u.know ? section('Good to know', el('p', {}, u.know)) : null,
        u.hunt ? section('Hunting', ...hunting(u)) : null,
        u.trails.length ? section('Trails', el('ul', { class: 'rows' }, u.trails.map(t => trailRow(trail(t), u.id)))) : null,
        u.places.length ? section('Parking and places', el('ul', { class: 'rows' }, u.places.map(p => spotRow(spot(p), u.id)))) : null,
        section('Who holds the land', landShare(u)),
        sources(u.src)),
    };
  }

  function hunting(u) {
    const parts = u.hunt.map(h => (h.area ? h.area.charAt(0).toUpperCase() + h.area.slice(1) + ': ' + h.text : h.text));
    return [parts.length > 1 ? lines(parts) : el('p', {}, parts[0]),
      u.hunt.some(h => h.open === 'open') ? el('p', { style: 'margin-top:8px' }, u.trails.length ? 'In the hunting seasons stay on the trails and wear bright orange or pink. Dogs must be on a leash all year.'
        : 'There are no trails here, and in the hunting seasons the refuge does not allow walking off a trail, so call ' + data.refuge.phone + ' before you go.') : null,
      u.hunt.some(h => h.open !== 'closed') ? el('div', { class: 'actions' }, action('Show these areas on the map', ICON.unit, () => app.lookAtHunting(u))) : null,
      el('p', { class: 'meta', style: 'margin-top:8px' }, 'From the ', el('a', { href: data.refuge.hunting, target: '_blank', rel: 'noopener' }, 'refuge brochure for hunting and fishing in 2026 and 2027'), '. If a sign on the land says something else, follow the sign.')];
  }

  function landShare(u) {
    const parts = LAND.map(([k, words, color]) => [u.land[k] || 0, words, color]).filter(p => p[0] >= 0.5);
    const total = parts.reduce((s, p) => s + p[0], 0);
    return el('div', {},
      parts.length > 1 ? el('div', { class: 'share', 'aria-hidden': 'true' }, parts.map(([n, , color]) => el('i', { style: 'background:' + color + ';width:' + (n / total * 100) + '%' }))) : null,
      el('ul', { class: parts.length > 1 ? 'key' : 'key one' }, parts.map(([n, words, color]) => el('li', {}, parts.length > 1 ? el('i', { style: 'background:' + color }) : null, el('span', {}, words), el('span', {}, number(n) + ' acres')))));
  }

  function trailPage(id) {
    const t = trail(id), u = t.unit && unit(t.unit);
    return {
      key: 'trail-' + id, title: t.name,
      onLeave: () => app.pick(null),
      onReturn: () => app.lookAtTrail(t),
      build: () => el('div', {},
        el('p', { class: 'meta' }, [t.short, t.level].filter(Boolean).join(', ')),
        el('div', { class: 'actions' }, action('Walk it in 3D', walkIcon, () => app.walkTrail(t), true), turnButton()),
        notices('trail-' + id),
        el('p', { class: 'lead' }, t.text),
        t.note ? el('p', {}, t.note) : null,
        t.up ? section('Up and down', profile(t)) : null,
        section('On the trail', el('dl', { class: 'facts' }, [['Length', t.length], ['Surface', t.surface], ['Open to', t.uses && t.uses.length ? sentence(t.uses) : null], ['Dogs', t.dogs], ['Cared for by', t.manager]]
          .map(([k, v]) => (v ? [el('dt', {}, k), el('dd', {}, v)] : null)))),
        t.startAt ? section('Where it starts', el('ul', { class: 'rows' }, t.startAt.map(p => spotRow(spot(p), t.unit)))) : t.start ? section('Where it starts', el('p', {}, t.start)) : null,
        u ? section('Refuge unit', el('ul', { class: 'rows' }, unitRow(u))) : null,
        sources(t.src)),
    };
  }

  /** Height along the trail; sliding a finger over it moves a marker on the map. */
  function profile(t) {
    const W = 340, H = 140, L = 46, R = 4, T = 14, B = 24, up = t.up, n = up.length, long = t.pathMiles || t.miles;
    const lo = Math.min(...up), hi = Math.max(...up), step = [10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(s => Math.max(hi - lo, 30) / s <= 3.4);
    const low = Math.floor(lo / step) * step, high = Math.max(low + 2 * step, Math.ceil(hi / step) * step);
    const x = i => L + i / (n - 1) * (W - L - R), y = v => T + (high - v) / (high - low) * (H - T - B);
    const path = up.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    const lines = [];
    for (let v = low; v <= high; v += step) {
      lines.push(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === low ? 'base' : 'level' }), svg('text', { x: L - 7, y: y(v) + 4.5, 'text-anchor': 'end' }, number(v) + ' ft'));
    }
    const mark = svg('line', { y1: T - 4, y2: H - B, class: 'mark', visibility: 'hidden' });
    const dot = svg('circle', { r: 5, class: 'dot', visibility: 'hidden' });
    const read = el('p', { class: 'read', 'aria-live': 'polite' }, 'Lowest ' + number(lo) + ' ft, highest ' + number(hi) + ' ft above sea level');
    const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Height of the ground along the trail, from ' + number(up[0]) + ' feet at the start to ' + number(up[n - 1]) + ' feet at the end. The arrow keys move along it' },
      ...lines, svg('path', { d: path + `L${x(n - 1)} ${H - B}L${x(0)} ${H - B}Z`, class: 'ground' }), svg('path', { d: path, class: 'top' }), mark, dot,
      svg('text', { x: L, y: H - 5 }, 'start'), svg('text', { x: W - R, y: H - 5, 'text-anchor': 'end' }, miles(long)));
    let at = 0;
    const show = k => {
      at = clamp(k, 0, 1);
      const i = Math.round(at * (n - 1));
      for (const [node, set] of [[mark, { x1: x(i), x2: x(i) }], [dot, { cx: x(i), cy: y(up[i]) }]]) {
        for (const [a, v] of Object.entries(set)) node.setAttribute(a, v);
        node.setAttribute('visibility', 'visible');
      }
      read.replaceChildren(el('strong', {}, number(up[i]) + ' ft'), ' above sea level, ' + miles(at * long) + ' from the start');
      app.markTrail(t, at);
    };
    const move = e => {
      const r = drawing.getBoundingClientRect();
      show(((e.clientX - r.left) / r.width * W - L) / (W - L - R));
    };
    drawing.addEventListener('pointerdown', e => { drawing.setPointerCapture(e.pointerId); move(e); });
    drawing.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') move(e); });
    drawing.addEventListener('keydown', e => {
      const by = { ArrowRight: 0.02, ArrowLeft: -0.02 }[e.key];
      if (by) { e.preventDefault(); show(at + by); }
    });
    const lower = (t.short.startsWith('Loop') ? 'a ' : '') + t.short.charAt(0).toLowerCase() + t.short.slice(1);
    const short = t.drawn - long > 0.15 && /^(Two|Several) /.test(t.short) ? [el('p', { class: 'meta' }, 'This drawing and the walk follow one way through, ' + miles(long) + '. The other parts are left out')] : [
      t.drawn - long > 0.15 ? 'This is the longest way through, ' + miles(long) + (t.beyond ? ', with the part on private and city land' : '') + '. Side paths are left out' : '',
      t.official && !t.goesOn && Math.abs(long - t.miles) > 0.15 ? 'The refuge gives another length, ' + lower + '. This drawing follows the line in the refuge’s map data' : '',
    ].filter(Boolean).map(s => el('p', { class: 'meta' }, s));
    return el('div', { class: 'profile' }, read, drawing, ...short);
  }

  function placePage(id) {
    const p = spot(id), u = p.unit && unit(p.unit);
    return {
      key: 'place-' + id, title: p.name, level: 'half',
      onLeave: () => app.pick(null),
      onReturn: () => app.lookAtPlace(p),
      build: () => el('div', {},
        el('p', { class: 'meta' }, KIND[p.kind] + (u ? ', ' + u.name + ' Unit' : '')),
        el('div', { class: 'actions' }, directions(p), turnButton()),
        notices('place-' + id),
        p.text ? el('p', { class: 'lead' }, p.text) : null,
        p.note ? el('p', {}, p.note) : null,
        el('dl', { class: 'facts', style: 'margin-top:14px' },
          p.address ? [el('dt', {}, 'Address'), el('dd', {}, p.address)] : null,
          p.phone ? [el('dt', {}, 'Phone'), el('dd', {}, el('a', { href: 'tel:+1' + p.phone.replace(/\D/g, '') }, p.phone))] : null,
          p.hours ? [el('dt', {}, 'Hours'), el('dd', {}, p.hours)] : null,
          p.parking ? [el('dt', {}, 'Parking'), el('dd', {}, p.parking)] : null,
          el('dt', {}, 'Position'), el('dd', {}, p.at[1].toFixed(5) + ' N, ' + Math.abs(p.at[0]).toFixed(5) + ' W')),
        p.trails ? section('Trails from here', el('ul', { class: 'rows' }, p.trails.map(t => trailRow(trail(t), p.unit)))) : null,
        u ? section('Refuge unit', el('ul', { class: 'rows' }, unitRow(u))) : null,
        sources(p.src)),
    };
  }

  // ---------- layers ----------
  function layersPage() {
    return {
      key: 'layers', title: 'Layers', level: 'half',
      build() {
        const s = app.settings;
        const choice = el('div', { class: 'choice', role: 'group', 'aria-label': 'What the ground shows' }, [
          ['map', 'img/choice-map.webp', 'Map', 'drawn, like a wall map'], ['aerial', 'img/choice-photo.webp', 'Summer', 'photo from 2025'], ['spring', 'img/choice-spring.webp', 'Spring', 'photo from 2025, before the leaves'],
        ].filter(([k]) => k === 'map' || app.has(k)).map(([k, src, name, words]) => el('button', { type: 'button', 'aria-pressed': String(s.ground === k), onclick: async e => {
          const button = e.currentTarget;
          if (await app.setGround(k)) for (const b of document.querySelectorAll('.choice button')) b.setAttribute('aria-pressed', String(b === button));
        } }, el('img', { src, alt: '', width: 400, height: 244 }), el('span', {}, name, el('small', {}, words)))));
        const kept = el('p', { class: 'meta' });                                    // what earlier views have left on the phone
        const measure = async () => {
          const mb = (await app.keptBytes()) / 1e6;
          kept.replaceChildren(...(mb < 0.5 ? [] : ['Stored from earlier views, which also show without a connection: ' + number(mb) + ' MB ', el('button', { type: 'button', class: 'plain-link', onclick: async () => { await app.forgetPieces(); measure(); } }, 'Delete')]));
        };
        if (IN_APP) measure();
        const online = IN_APP ? [el('h3', {}, 'From the internet'), el('div', { class: 'choice many', role: 'group', 'aria-label': 'Maps from the internet' }, Object.entries(LIVE).map(([k, m]) => el('button', { type: 'button', 'aria-pressed': String(s.ground === k), onclick: async e => {
          const button = e.currentTarget;
          if (await app.setGround(k)) for (const b of document.querySelectorAll('.choice button')) b.setAttribute('aria-pressed', String(b === button));
        } }, el('img', { src: m.img, alt: '', width: 400, height: 244 }), el('span', {}, m.name, el('small', {}, m.words))))),
          el('label', { class: 'switch' }, el('span', {}, 'Use the internet for these maps', el('small', {}, 'the makers of a map then see your phone’s internet address and the place you look at, but not your photos, notes or routes')),
            el('input', { type: 'checkbox', role: 'switch', checked: Boolean(s.online), onchange: async e => { await app.allowOnline(e.currentTarget.checked); app.openLayers(); } })),
          kept, app.hasKey() ? el('ul', { class: 'rows' }, row({ path: ABOUT, name: 'Microsoft aerial photo', detail: 'your key, and how much you have loaded this month', go: () => app.openMicrosoft() })) : null] : null;
        const looks = el('div', { class: 'three', role: 'group', 'aria-label': 'Colors' }, [['auto', 'As on the phone'], ['light', 'Light'], ['dark', 'Dark']].map(([k, name]) =>
          el('button', { type: 'button', 'aria-pressed': String(s.look === k), onclick: e => {
            app.setLook(k);
            for (const b of looks.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
          } }, name)));
        const flip = (key, name, words) => el('label', { class: 'switch' }, el('span', {}, name, words ? el('small', {}, words) : null),
          el('input', { type: 'checkbox', role: 'switch', checked: s.show[key], onchange: e => app.setShown(key, e.currentTarget.checked) }));
        const say = el('p', { class: 'meta' });
        const words = v => { say.textContent = v < 1.05 ? 'Hills are drawn at their real height' : 'Hills are drawn ' + number(v, 1) + ' times their real height, so that the shape of the valley can be seen'; };
        const range = el('input', { type: 'range', id: 'rise', min: 1, max: 5, step: 0.25, value: s.rise, 'aria-label': 'Height of the hills', oninput: () => {
          const v = +range.value;
          range.style.setProperty('--at', (v - 1) / 4 * 100 + '%');
          words(v);
          app.setRise(v);
        } });
        range.style.setProperty('--at', (s.rise - 1) / 4 * 100 + '%');
        let before = s.rise;                                                        // a finger that only wanted to scroll the page changes nothing
        range.addEventListener('pointerdown', () => { before = s.rise; });
        range.addEventListener('pointercancel', () => { range.value = before; range.oninput(); });
        words(s.rise);
        return el('div', {}, choice, online, el('h3', {}, 'My own'), photosPart(), flip('notes', 'My notes'), flip('routes', 'My routes'),
          el('h3', {}, 'Colors'), looks, el('h3', {}, 'On the map'),
          flip('units', 'Refuge land', 'all 13 units'), flip('approved', 'Approved boundary', 'land the refuge is allowed to buy from willing owners; most of it is private'),
          flip('hunting', 'Hunting areas', el('span', { class: 'legend' }, [['--hunt-open', 'open to the public'], ['--hunt-special', 'special hunts only']].map(([color, name]) => el('span', {}, el('i', { style: 'background:var(' + color + ')' }), name)))),
          flip('trails', 'Trails'), flip('places', 'Parking, visitor centers and sights'), ...(app.whole ? [flip('parks', 'Parks', 'national, state, regional, county and city parks'), flip('wild', 'Wildlife lands and natural areas'), flip('forests', 'State and national forests'), flip('play', 'Playgrounds'),
            flip('owners', 'Owners of land', el('span', { class: 'legend' }, 'seven counties of the Twin Cities, from tax records; the names appear when you are close', [['--own-public', 'public'], ['--own-firm', 'companies and organizations']].map(([color, name]) => el('span', {}, el('i', { style: 'background:var(' + color + ')' }), name))))] : [flip('parks', 'State and regional parks')]), flip('roads', 'Roads and railroads'), flip('buildings', 'Buildings', 'on the drawn map, at their real height'), flip('names', 'Names of towns, lakes and streams'),
          el('h3', {}, 'Height of the hills'), range, say,
          el('h3', {}, 'About'), el('ul', { class: 'rows' }, row({ path: ABOUT, name: 'About the refuge and this map', detail: 'rules, sources, and what to check before you go', go: () => app.openAbout() })));
      },
    };
  }

  // ---------- about ----------
  /** With `topic` the page opens at that rule. */
  function aboutPage(topic) {
    const r = data.refuge;
    let rule;
    return {
      key: 'about', title: 'About', level: 'full',
      focus: topic ? () => { rule.scrollIntoView(); rule.focus({ preventScroll: true }); } : undefined,
      build: () => el('div', {},
        el('p', { class: 'lead' }, r.text),
        el('p', { class: 'meta' }, data.about[0]),
        section('Before you go', el('p', {}, r.hours), el('p', {}, r.fees),
          el('p', {}, 'High water, hunting seasons and repairs can close places at any time. Look at the refuge’s ', el('a', { href: r.url.replace(/\/$/, '') + '/trails', target: '_blank', rel: 'noopener' }, 'page about its trails'), ' or call ', el('a', { href: 'tel:+1' + r.phone.replace(/\D/g, '') }, r.phone), ' before you go.')),
        section('Closings and work', notices()),
        section('Rules', el('dl', { class: 'rules' }, r.rules.map(([name, words]) => { const dt = el('dt', { tabindex: name === topic ? -1 : null }, name); if (name === topic) rule = dt; return [dt, el('dd', {}, words)]; }))),
        section('Your photos, notes and routes', ...(IN_APP ? [
          el('p', {}, 'They stay on this phone, and nothing of yours goes into a cloud backup. The app uses the internet only for the maps that you switch on under Layers, From the internet. Their makers then see, as every website does, the internet address of the phone and which piece of the map you look at. Microsoft also sees your key, and through it whose account it is.'),
          el('p', {}, 'For the heat map the app reads the position and the time that the camera has written into each photo and video. It changes nothing in them.'),
          el('p', {}, 'Notes and routes are deleted together with the app. So save them as a file from time to time: My map, at the bottom of the page.'),
          el('p', {}, 'The length of a route comes from the satellites. Under dense trees, beside steep slopes and between high buildings it can be a few percent too long or too short.')]
          : [el('p', {}, 'They stay in this browser and are not sent anywhere. Notes and routes are lost when the data of this page is deleted, so save them as a file from time to time: My map, at the bottom of the page.')])),
        section('About this map', ...data.about.slice(1).map(t => el('p', {}, t))),
        app.whole ? section('All of Minnesota', ...STATE.map(t => el('p', {}, t))) : null,
        section('Where the information comes from', lines(data.credits)),
        app.whole ? section('Outside of the refuge map, and for all parks, playgrounds and owners', lines(CREDITS)) : null,
        IN_APP ? section('Maps from the internet', lines(LIVE_CREDITS)) : null,
        sources(r.src)),
    };
  }

  return { placesPage, unitPage, trailPage, placePage, layersPage, aboutPage, unit, trail, spot, row, profile };
}

/** 2026-12-01 as December 1, 2026 */
const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** Joins words into one sentence part: a, b and c. */
function sentence(items, capital = true) {
  const s = items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  return capital ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

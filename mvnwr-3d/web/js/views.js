// What the sheet can show: the list of places, one card per refuge unit, trail and place, the layers, and the notes about the map.
import { el, svg, icon, number, miles, clamp } from './dom.js';
import { ICON } from './signs.js';
import { C } from './style.js';

export const KIND = {
  visitor_center: 'Visitor center', trailhead: 'Parking and trailhead', boat_launch: 'Boat launch', overlook: 'Overlook', fishing: 'Fishing spot',
  historic: 'Historic place', restroom: 'Restroom', kiosk: 'Information board', picnic: 'Picnic place', park: 'Park', nature: 'Nature center or garden', natural: 'Natural feature', landmark: 'Landmark',
};
const TONE = { boat_launch: 'water', fishing: 'water', historic: 'old', landmark: 'old', visitor_center: 'house' };
const LAND = [
  ['fee', 'Owned by the U.S. Fish and Wildlife Service', '#3F6B2A'],
  ['agreement', 'Managed under an agreement with the owner', '#2E86B8'],
  ['easement', 'Protected by an easement on private land', '#D69A2D'],
];

export function makeViews(app) {
  const { data } = app;
  const unit = id => data.units.find(u => u.id === id);
  const trail = id => data.trails.find(t => t.id === id);
  const spot = id => data.places.find(p => p.id === id);

  // ---------- lists ----------
  function row({ path, tone = '', name, detail, go }) {
    return el('li', {}, el('button', { class: 'row ' + tone, type: 'button', onclick: go },
      icon(path), el('span', {}, el('strong', {}, name), detail ? el('small', {}, detail) : null)));
  }
  const unitRow = u => row({ path: ICON.unit, name: u.name + ' Unit', detail: number(u.acres) + ' acres' + (u.near ? ', near ' + u.near : ''), go: () => app.openUnit(u.id) });
  const inUnit = (thing, here) => (thing.unit && thing.unit !== here ? ', ' + unit(thing.unit).name + ' Unit' : '');
  const trailRow = (t, here) => row({ path: ICON.trail, tone: 'path', name: t.name, detail: miles(t.miles) + inUnit(t, here), go: () => app.openTrail(t.id) });
  const spotRow = (p, here) => row({ path: ICON[p.kind], tone: TONE[p.kind], name: p.name, detail: KIND[p.kind] + inUnit(p, here), go: () => app.openPlace(p.id) });
  const townRow = t => row({ path: ICON.town, tone: 'old', name: t.name, detail: { city: 'City', township: 'Township' }[t.kind] || 'Community', go: () => app.openTown(t) });
  const valleyRow = () => row({ path: 'M3 18.5c4 0 3.5-5 7.5-5s3.5-6 10.5-6.5M3 7.5h4M17 18.5h4', name: 'The whole valley', detail: 'from Fort Snelling to Henderson', go: () => app.lookAtValley() });

  const GROUPS = [
    ['Refuge units', () => [valleyRow(), ...data.units.map(unitRow)]],
    ['Trails', () => [...data.trails].sort((a, b) => a.name.localeCompare(b.name)).map(t => trailRow(t))],
    ['Visitor centers and parking', () => data.places.filter(p => p.kind === 'visitor_center' || p.kind === 'trailhead').map(p => spotRow(p))],
    ['Boat launches', () => data.places.filter(p => p.kind === 'boat_launch').map(p => spotRow(p))],
    ['Sights', () => data.places.filter(p => !['visitor_center', 'trailhead', 'boat_launch', 'restroom', 'kiosk'].includes(p.kind)).map(p => spotRow(p))],
  ];
  let group = 0;

  function find(words) {
    const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
    const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
    const score = (name, more = '') => {
      const n = plain(name), all = n + ' ' + plain(more);
      if (!parts.every(p => all.includes(plain(p)))) return 0;
      return (parts.every(p => n.includes(plain(p))) ? 3 : 1) + (n.startsWith(plain(parts[0])) ? 1 : 0);
    };
    const hits = [];
    for (const u of data.units) hits.push([score(u.name + ' Unit', u.near), 0, () => unitRow(u)]);
    for (const p of data.places) hits.push([score(p.name, KIND[p.kind] + ' ' + (p.address || '')), 1, () => spotRow(p)]);
    for (const t of data.trails) hits.push([score(t.name + ' trail'), 2, () => trailRow(t)]);
    for (const t of data.towns) hits.push([score(t.name), 3, () => townRow(t)]);
    return hits.filter(h => h[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 40).map(h => h[2]());
  }

  function placesPage({ search = false } = {}) {
    let input, kinds, fill;
    let words = '';
    return {
      key: 'places', title: 'Places', level: search ? 'full' : 'half',
      top() {
        kinds = el('div', { class: 'kinds', role: 'group', 'aria-label': 'Kinds of places' }, GROUPS.map(([name], i) =>
          el('button', { type: 'button', 'aria-pressed': String(i === group), onclick: () => { group = i; input.value = words = ''; fill(); } }, name)));
        input = el('input', { type: 'search', id: 'find', placeholder: 'Name of a unit, trail, town or place', 'aria-label': 'Search', autocomplete: 'off', enterkeyhint: 'search', value: words,
          oninput: () => { words = input.value; fill(); } });
        return el('div', { class: 'find' }, input, kinds);
      },
      build() {
        const list = el('ul', { class: 'rows' });
        fill = () => {
          const rows = words.trim() ? find(words) : GROUPS[group][1]();
          list.replaceChildren(...(rows.length ? rows : [el('li', { class: 'meta' }, 'Nothing on this map has that name')]));
          if (list.parentElement) list.parentElement.scrollTop = 0;
          kinds.hidden = Boolean(words.trim());
          [...kinds.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === group)));
        };
        fill();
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
    return list.length ? el('div', { class: 'notices' }, list.map(n => el('p', {}, n.text, el('small', {}, 'As of ' + day(n.asOf) + (n.still ? ', and still listed on ' + day(n.still) : ''))))) : null;
  }

  const walkIcon = 'M7 5l11 7-11 7z';
  const roundIcon = 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.5 3v4h-4';
  const wayIcon = 'M12 3 21 12l-9 9-9-9zM9 14v-2.5h5.5M12.5 9l2.5 2.5-2.5 2.5';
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
        el('div', { class: 'actions' }, action('Look around', roundIcon, () => app.lookAround(), true),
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
      u.hunt.some(h => h.open === 'open') ? el('p', { style: 'margin-top:8px' }, 'In the hunting seasons wear something in blaze orange or bright pink, stay on the trails and keep dogs on a leash.') : null,
      u.hunt.some(h => h.open !== 'closed') ? el('div', { class: 'actions' }, action('Show these areas on the map', ICON.unit, () => app.lookAtHunting(u))) : null,
      el('p', { class: 'meta', style: 'margin-top:8px' }, 'From the ', el('a', { href: data.refuge.hunting, target: '_blank', rel: 'noopener' }, 'refuge brochure for hunting and fishing in 2026 and 2027'), '. If a sign on the land says something else, follow the sign.')];
  }

  function landShare(u) {
    const parts = LAND.map(([k, words, color]) => [u.land[k] || 0, words, color]).filter(p => p[0] >= 0.5);
    const total = parts.reduce((s, p) => s + p[0], 0);
    return el('div', {},
      parts.length > 1 ? el('div', { class: 'share', 'aria-hidden': 'true' }, parts.map(([n, , color]) => el('i', { style: 'background:' + color + ';width:' + (n / total * 100) + '%' }))) : null,
      el('ul', { class: 'key' }, parts.map(([n, words, color]) => el('li', {}, el('i', { style: 'background:' + color }), el('span', {}, words), el('span', {}, number(n) + ' acres')))));
  }

  function trailPage(id) {
    const t = trail(id), u = t.unit && unit(t.unit);
    return {
      key: 'trail-' + id, title: t.name,
      onLeave: () => app.pick(null),
      onReturn: () => app.lookAtTrail(t),
      build: () => el('div', {},
        el('p', { class: 'meta' }, [miles(t.miles), t.level, t.route].filter(Boolean).join(', ')),
        el('div', { class: 'actions' }, action('Walk it in 3D', walkIcon, () => app.walkTrail(t), true), action('Look around', roundIcon, () => app.lookAround())),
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
    const lo = Math.min(...up), hi = Math.max(...up), step = [10, 20, 25, 50, 100, 200].find(s => Math.max(hi - lo, 30) / s <= 3.4);
    const low = Math.floor(lo / step) * step, high = Math.max(low + 2 * step, Math.ceil(hi / step) * step);
    const x = i => L + i / (n - 1) * (W - L - R), y = v => T + (high - v) / (high - low) * (H - T - B);
    const path = up.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    const lines = [];
    for (let v = low; v <= high; v += step) {
      lines.push(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === low ? '#BFB196' : '#E3D9C5' }), svg('text', { x: L - 7, y: y(v) + 4.5, 'text-anchor': 'end' }, number(v) + ' ft'));
    }
    const mark = svg('line', { y1: T - 4, y2: H - B, stroke: '#7A3E2C', 'stroke-width': 1.5, visibility: 'hidden' });
    const dot = svg('circle', { r: 5, fill: '#7A3E2C', stroke: '#F8F2E5', 'stroke-width': 2, visibility: 'hidden' });
    const read = el('p', { class: 'read', 'aria-live': 'polite' }, 'Lowest ' + number(lo) + ' ft, highest ' + number(hi) + ' ft above sea level');
    const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Height of the ground along the trail, from ' + number(up[0]) + ' feet at the start to ' + number(up[n - 1]) + ' feet at the end. The arrow keys move along it' },
      ...lines, svg('path', { d: path + `L${x(n - 1)} ${H - B}L${x(0)} ${H - B}Z`, fill: '#4D6B3C', 'fill-opacity': 0.14 }),
      svg('path', { d: path, fill: 'none', stroke: '#4D6B3C', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), mark, dot,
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
    const short = t.drawn - long > 0.15 ? el('p', { class: 'meta' }, 'This is the longest way through, ' + miles(long) + (t.beyond ? ', with the part on private and city land' : '') + '. Side paths are left out') : null;
    return el('div', { class: 'profile' }, read, drawing, short);
  }

  function placePage(id) {
    const p = spot(id), u = p.unit && unit(p.unit);
    return {
      key: 'place-' + id, title: p.name, level: 'half',
      onLeave: () => app.pick(null),
      onReturn: () => app.lookAtPlace(p),
      build: () => el('div', {},
        el('p', { class: 'meta' }, KIND[p.kind] + (u ? ', ' + u.name + ' Unit' : '')),
        el('div', { class: 'actions' }, directions(p), action('Look around', roundIcon, () => app.lookAround())),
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
          ['map', 'img/choice-map.webp', 'Map', 'as on the printed wall map'], ['aerial', 'img/choice-photo.webp', 'Aerial photo', 'taken in summer 2025'],
        ].map(([k, src, name, words]) => el('button', { type: 'button', 'aria-pressed': String(s.ground === k), onclick: async e => {
          const button = e.currentTarget;
          if (await app.setGround(k)) for (const b of choice.children) b.setAttribute('aria-pressed', String(b === button));
        } }, el('img', { src, alt: '', width: 320, height: 148 }), el('span', {}, name, el('small', {}, words)))));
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
        words(s.rise);
        return el('div', {}, choice,
          flip('units', 'Refuge land', 'all 13 units'), flip('approved', 'Approved boundary', 'land the refuge is allowed to buy from willing owners; most of it is private'),
          flip('hunting', 'Hunting areas', el('span', { class: 'legend' }, [[C.huntOpen, 'open to the public'], [C.huntSpecial, 'special hunts only']].map(([color, name]) => el('span', {}, el('i', { style: 'background:' + color }), name)))),
          flip('trails', 'Trails'), flip('places', 'Parking, visitor centers and sights'), flip('parks', 'State and regional parks'), flip('roads', 'Roads and railroads'), flip('names', 'Names of towns, lakes and streams'),
          el('h3', {}, 'Height of the hills'), range, say,
          el('h3', {}, 'About'), el('ul', { class: 'rows' }, row({ path: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5.5M12 7.6v.1', name: 'About the refuge and this map', detail: 'rules, sources, and what to check before you go', go: () => app.openAbout() })));
      },
    };
  }

  // ---------- about ----------
  function aboutPage() {
    const r = data.refuge;
    return {
      key: 'about', title: 'About', level: 'full',
      build: () => el('div', {},
        el('p', { class: 'lead' }, r.text),
        el('p', { class: 'meta' }, data.about[0]),
        section('Before you go', el('p', {}, r.hours), el('p', {}, r.fees),
          el('p', {}, 'High water, hunting seasons and repairs can close places at any time. Check ', el('a', { href: r.url, target: '_blank', rel: 'noopener' }, 'fws.gov'), ' or call ', el('a', { href: 'tel:+1' + r.phone.replace(/\D/g, '') }, r.phone), ' before you go.')),
        section('Closings and work', notices()),
        section('Rules', el('dl', { class: 'rules' }, r.rules.map(([topic, words]) => [el('dt', {}, topic), el('dd', {}, words)]))),
        section('About this map', ...data.about.slice(1).map(t => el('p', {}, t))),
        section('Where the information comes from', lines(data.credits)),
        sources(r.src)),
    };
  }

  return { placesPage, unitPage, trailPage, placePage, layersPage, aboutPage, unit, trail, spot };
}

/** 2026-12-01 as December 1, 2026 */
const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** Joins words into one sentence part: a, b and c. */
function sentence(items, capital = true) {
  const s = items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  return capital ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

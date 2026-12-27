// "My map": the person's own notes and routes, their lists and cards, and the recording of a new route.
import { $, el, icon, number, note } from './dom.js';
import { metres, simplify, frameOf } from './geo.js';
import { heightsAt } from './tiles.js';
import { empty } from './style.js';
import { show, goBack, close, setLevel } from './sheet.js';
import { load, save, giveOut, chooseFiles, whenOthersSave } from './store.js';
import { readGpx, writeGpx } from './gpx.js';
import { listZip, readText } from './zip.js';
import { photosPart, photosPage, photosBetween, photosReady, watchPhotos } from './photos.js';
import { ICON } from './signs.js';

const IN_APP = /MVNWRApp\//.test(navigator.userAgent);
const FEET = 3.28084, MILE = 1609.344;
export const SIGNS = [['note', 'Note'], ['star', 'Favorite'], ['view', 'View'], ['bird', 'Animal'], ['leaf', 'Plant'], ['fish', 'Fishing'], ['camera', 'Photo spot'], ['flag', 'Start'], ['care', 'Take care']];
export const KINDS = [['walk', 'Walk'], ['run', 'Run'], ['hike', 'Hike'], ['bike', 'Bike']];
const OTHER = { ski: 'Ski tour', paddle: 'Paddling' }, PACED = new Set(['walk', 'run', 'hike']);
const kindName = k => (KINDS.find(([x]) => x === k) || [])[1] || OTHER[k] || 'Route';
const tell = what => fetch('/shell?' + what).catch(() => {});

let map, app, nameOf, notes = [], routes = [], onLists = () => {};
let live = null, points = [], thin = [], read = 0, timer = 0, clockTimer = 0;       // the route that is being recorded: its state, its last points, and as few of the older ones as its line needs
let wanted = false, awakened = 0;                                                   // the person has just pressed Start; when the recording was last started again by itself
let here = () => {}, taking = false;
const ready = new Promise(ok => { here = ok; });                                    // the lists have been read; nothing may be written before that

export async function startMine(m, a, placeName) {
  [map, app, nameOf] = [m, a, placeName];
  notes = await load('notes', []);
  routes = await load('routes', []);
  here();
  drawNotes();
  drawRoutes();
  onLists();
  whenOthersSave(async name => {                                                    // the same page is open in another window
    if (name !== 'notes' && name !== 'routes') return;
    const old = name === 'notes' ? notes : routes, list = (await load(name, [])).map(x => Object.assign(old.find(y => y.id === x.id) || {}, x));
    if (name === 'notes') { notes = list; drawNotes(); } else { routes = list; drawRoutes(); }
    onLists();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
  if (!IN_APP) return;
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    await follow();
    takeLeft();
  });
  await follow();
  takeLeft();
}

let pending = null, since = 0, waiting = 0;
/** Keeps what is being typed: a moment after the last letter, at the latest after two seconds, and at once when the page goes away. */
function soon(f) {
  if (!pending) since = Date.now();
  pending = f;
  clearTimeout(waiting);
  waiting = setTimeout(flush, Math.max(0, Math.min(400, since + 2000 - Date.now())));
}
function flush() {
  clearTimeout(waiting);
  const f = pending;
  pending = null;
  if (f) f();
}

export const myNotes = () => notes;
export const myRoutes = () => routes;
/** `f` is called when the lists have changed, for the search. */
export const whenMineChanges = f => { onLists = f; };

// ---------- on the map ----------

function drawNotes() {
  map.getSource('notes').setData({ type: 'FeatureCollection', features: notes.map(n => ({ type: 'Feature', properties: { id: n.id, n: n.name || 'Note', icon: 'my-' + n.sign }, geometry: { type: 'Point', coordinates: n.at } })) });
}
function drawRoutes() {
  map.getSource('routes').setData({ type: 'FeatureCollection', features: routes.filter(r => r.lines).map(r => ({ type: 'Feature', properties: { id: r.id }, geometry: { type: 'MultiLineString', coordinates: r.lines } })) });
}
const parts = list => {
  const out = [];
  let part = null;
  for (const p of list) {
    if (p[4] !== part) out.push([]);
    part = p[4];
    out[out.length - 1].push([p[0], p[1]]);
  }
  return out.map(l => (l.length > 1 ? l : [...l, l[0]]));
};

// ---------- notes ----------

let lastId = 0;
const newId = letter => letter + (lastId = Math.max(Date.now(), lastId + 1)).toString(36);      // never the same twice, also when hundreds come from a file at once

/** A new note at a point of the map; its card opens for writing. */
export async function addNote(at, fresh = true) {
  await ready;
  const n = { id: newId('n'), at: [+at[0].toFixed(6), +at[1].toFixed(6)], name: '', text: '', sign: 'note', made: Date.now() };
  notes.unshift(n);
  keepNotes();
  if (!app.settings.show.notes) app.setShown('notes', true);
  openNote(n.id, fresh, true);
}
const blank = n => !n.name && !n.text.trim() && n.sign === 'note';

function keepNotes() {
  drawNotes();
  onLists();
  save('notes', notes).then(ok => { if (!ok) note('There is no room to keep your notes. Save them as a file on the page My map', 9000); });
}

export function openNote(id, fresh, isNew) {
  const n = notes.find(x => x.id === id);
  if (!n) return;
  show(notePage(n, isNew), { fresh });
  if (!app.reaches(n.at)) app.goBeyond([n.at]);
  app.lookAtNote(n);
}
const position = at => Math.abs(at[1]).toFixed(5) + (at[1] < 0 ? ' S, ' : ' N, ') + Math.abs(at[0]).toFixed(5) + (at[0] < 0 ? ' W' : ' E');

function notePage(n, isNew) {
  const keep = () => soon(keepNotes);
  const height = el('span', {});
  heightsAt([n.at]).then(([h]) => { if (Number.isFinite(h)) height.textContent = ', ' + number(Math.round(h * FEET / 5) * 5) + ' ft above sea level'; }).catch(() => {});
  const name = el('input', { class: 'field', type: 'text', value: n.name, placeholder: 'Name of this place', 'aria-label': 'Name', maxlength: 80, enterkeyhint: 'done', oninput: () => { n.name = name.value.trim(); keep(); } });
  const text = el('textarea', { class: 'field', rows: 4, placeholder: 'What do you want to remember?', 'aria-label': 'Note', oninput: () => { n.text = text.value; keep(); } });
  text.value = n.text;
  name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  for (const f of [name, text]) f.addEventListener('focus', () => { if (matchMedia('(pointer: coarse)').matches) setLevel('full'); });      // the keyboard takes the lower half
  const signs = el('div', { class: 'signs', role: 'group', 'aria-label': 'Sign on the map' }, SIGNS.map(([k, words]) => el('button', { type: 'button', 'aria-pressed': String(n.sign === k), 'aria-label': words, title: words, onclick: e => {
    n.sign = k;
    for (const b of signs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    keep();
  } }, icon(ICON['my-' + k]))));
  return {
    key: 'note-' + n.id, title: isNew ? 'New note' : 'Note', level: 'half',
    onLeave: () => {
      pending = null;
      if (isNew && notes.includes(n) && blank(n)) {
        notes = notes.filter(x => x !== n);
        note('The note was empty and is gone again');
      }
      keepNotes();
    },
    onReturn: () => app.lookAtNote(n),
    build: () => el('div', {}, name, text, signs,
      app.reaches(n.at) ? null : el('p', { class: 'meta' }, 'This place lies outside of the area that this map shows'),
      el('p', { class: 'meta' }, position(n.at), height, el('br'), 'Written on ' + day(n.made)),
      el('div', { class: 'actions' }, el('a', { class: 'action', target: '_blank', rel: 'noopener', href: 'https://www.google.com/maps/dir/?api=1&destination=' + n.at[1].toFixed(6) + '%2C' + n.at[0].toFixed(6) }, icon('M12 3 21 12l-9 9-9-9zM9 14v-2.5h5.5M12.5 9l2.5 2.5-2.5 2.5'), 'Directions'),
        sure('Delete', 'Tap again to delete', () => { notes = notes.filter(x => x !== n); keepNotes(); goBack(); }))),
  };
}

/** A button that wants to be pressed twice. */
function sure(name, again, go) {
  let armed = 0, first = 0;
  const b = el('button', { type: 'button', class: 'action warn', onclick: () => {
    if (armed && Date.now() - first < 600) return;                                  // a quick double tap was meant as one press
    if (armed) { clearTimeout(armed); return go(); }
    first = Date.now();
    b.textContent = again;
    armed = setTimeout(() => { armed = 0; b.textContent = name; }, 4000);
  } }, name);
  return b;
}

// ---------- recording ----------

/** Brings the state of the phone's recording into the page, and goes on doing so while it runs. */
async function follow() {
  clearTimeout(timer);
  if (document.hidden) return;
  let s;
  try { s = await (await fetch('/route/state?from=' + read)).json(); } catch {
    if (live || wanted) timer = setTimeout(follow, 3000);
    return;
  }
  const r = s.route && !s.route.finished ? s.route : null;
  if (r && read && (!live || live.id !== r.id || live.era !== r.era)) {             // another route than the one whose points are here, or its beginning was wrong and is gone
    read = 0;
    return follow();
  }
  if (r) {
    if (!read) points = thin = [];
    points = points.concat(r.points);
    if (points.length > 900) {
      thin = thin.concat(fewer(points.slice(0, -300)));
      points = points.slice(-301);                                                  // the point at the border belongs to both, so that the line has no gap
    }
    if (!live || r.points.length) map.getSource('live').setData({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: points.length ? parts(thin.concat(points)) : [] } });
    read = r.count;
    live = { ...r, points: null, trouble: s.trouble, saver: s.saver, at: Date.now() };
    if (!r.paused && !s.running && !s.asking && !s.trouble && Date.now() - awakened > 8000) {      // Android has ended the recording, or the phone was off for a moment
      awakened = Date.now();
      tell('route=start&kind=' + r.kind);
    }
  } else if (live) {
    live = null;
    points = thin = [];
    read = 0;
    map.getSource('live').setData(empty());
    app.stopFollowing();
    takeLeft();                                                                     // it was finished, but not by this page
  }
  bar();
  if (wanted && !s.asking && (live || s.trouble)) {
    if (live && s.trouble === 'off') {
      if (wanted !== 'told') note('Location is turned off on this phone', 20000, ['Turn it on', () => tell('route=location')]);
      wanted = 'told';                                                              // the map follows as soon as positions come
      timer = setTimeout(follow, 1500);
      return;
    }
    wanted = false;
    if (live) app.followMe();
    else if (s.trouble === 'storage') note('The route cannot be recorded, because this phone has no room left to store it', 9000);
    else note('A route needs your exact position, and the app may not see it yet', 12000, ['Open the phone’s settings', () => tell('photos=settings')]);
  }
  if (live || s.asking || wanted) timer = setTimeout(follow, live && !s.asking ? 1500 : 600);
}

/** The same line with fewer points; none is off by more than a metre and a half. */
function fewer(list) {
  const out = [];
  for (let from = 0, i = 1; i <= list.length; i++) {
    if (i < list.length && list[i][4] === list[from][4]) continue;
    out.push(...simplify(list.slice(from, i), 1.5));
    from = i;
  }
  return out;
}

export const recording = () => live !== null;

function startRecording(kind) {
  app.settings.kind = kind;
  app.remember();
  tell('route=start&kind=' + kind);
  close();
  wanted = true;
  timer = setTimeout(follow, 500);
  setTimeout(() => { wanted = false; }, 60000);
}

const sofar = () => long(live.metres) + ' miles in ' + time(spent()) + (live.trouble === 'off' ? '. Location is turned off on this phone'
  : live.trouble === 'permission' ? '. The app may not see your exact position any more, so the route does not grow'
    : live.trouble === 'storage' ? '. This phone has no room left, so finish the route before you close the app'
      : live.silent > 20000 && !live.paused ? (live.accuracy > 35 ? '. The phone knows its position only roughly right now' : '. The phone has no position right now')
        : live.saver ? '. The battery saver is on, and with it this phone looks for no position while the screen is dark' : '');
const spent = () => live.elapsed + (live.paused ? 0 : Date.now() - live.at);
const time = ms => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const long = m => number(m / MILE, m / MILE < 10 ? 2 : 1);
/** Minutes for a mile, or miles an hour on a bicycle. */
const speed = (kind, m, ms) => (m < 60 || ms < 20000 ? '–' : PACED.has(kind) || !kind ? time(ms / (m / MILE)) : number(m / MILE / (ms / 3600000), 1));
const speedWord = kind => (PACED.has(kind) || !kind ? 'min a mile' : 'miles an hour');

/** The line with distance, time and speed above the buttons of the map. arrange() in app.js hides it under an open sheet or panel. */
function bar() {
  const box = $('recorder'), shown = box.dataset.state;
  clearInterval(clockTimer);
  if (!live) {
    delete box.dataset.state;
    if (shown) app.fit();
    return;
  }
  const state = live.trouble === 'off' ? 'off' : live.trouble ? 'trouble' : live.paused ? 'paused' : 'on';
  if (shown !== state) {
    box.dataset.state = state;
    const cell = (id, words) => el('span', {}, el('b', { id }), el('small', {}, words));
    box.replaceChildren(
      el('button', { type: 'button', class: 'numbers', 'aria-label': 'Your route', onclick: () => app.openMine() }, cell('rec-long', 'miles'), cell('rec-time', state === 'paused' ? 'paused' : state === 'off' ? 'location is off' : state === 'trouble' ? 'tap here' : 'time'), cell('rec-speed', speedWord(live.kind))),
      el('button', { type: 'button', class: 'round', 'aria-label': live.paused ? 'Go on' : 'Pause', onclick: () => { tell('route=' + (live.paused ? 'resume' : 'pause')); setTimeout(follow, 350); } }, icon(live.paused ? 'M8 5.5l10 6.5-10 6.5z' : 'M8.5 6v12M15.5 6v12')),
      el('button', { type: 'button', class: 'round stop', 'aria-label': 'Finish', onclick: () => app.openMine() }, icon('M7 7h10v10H7z')));
    if (shown) app.arrange();
    else app.fit();
  }
  const tick = () => {
    if (!live || !$('rec-time')) return;
    if ($('rec-now')) $('rec-now').textContent = sofar();
    $('rec-long').textContent = long(live.metres);
    $('rec-time').textContent = time(spent());
    $('rec-speed').textContent = speed(live.kind, live.metres, live.moving);
  };
  tick();
  if (!live.paused) clockTimer = setInterval(tick, 1000);
}

async function finish(e) {
  if (!live) return;
  e.currentTarget.disabled = true;                                                  // one press is enough
  const id = live.id;
  taking = true;
  let kept = null;
  try {
    tell('route=finish');
    let r = null;
    for (let i = 0; i < 40 && !r; i++) {
      await new Promise(ok => setTimeout(ok, 250));
      const s = await fetch('/route/state?from=0').then(x => x.json()).catch(() => null);
      if (s && s.route && s.route.id === id && s.route.finished) r = s.route;
    }
    if (!r) return note('The phone has not finished the route yet. It is not lost, and appears on this page a little later', 9000);
    follow();
    if (r.points.length < 2) {
      tell('route=forget&id=' + id);
      note('Nothing was recorded, because no position came', 6000);
      return app.openMine();
    }
    kept = await takeRoute(r);
  } finally {
    taking = false;
  }
  if (kept) openRoute(kept.id, true);
}

/** Routes that were finished, but not taken over: the app was closed in that moment, or ended by the phone. */
async function takeLeft() {
  if (taking) return;
  taking = true;
  try {
    for (const id of await (await fetch('/route/left')).json()) {
      if (routes.some(r => r.id === id)) { tell('route=forget&id=' + id); continue; }
      const r = await (await fetch('/route/read?id=' + id)).json();
      if (r.points.length > 1) await takeRoute(r);
      else tell('route=forget&id=' + id);
    }
  } catch { /* the phone has no answer now; it is asked again the next time */ } finally {
    taking = false;
  }
}

async function takeRoute(r) {
  await app.ready();                                                                // the names of all cities
  const at = r.points[0], hour = new Date(r.begin).getHours(), when = hour < 5 ? 'Night' : hour < 11 ? 'Morning' : hour < 14 ? 'Midday' : hour < 18 ? 'Afternoon' : 'Evening';
  const kept = await addRoute({ id: r.id, name: when + ' ' + kindName(r.kind).toLowerCase() + (nameOf(at) ? ', ' + nameOf(at) : ''), kind: r.kind, text: '', begin: r.begin, end: r.finished || r.points[r.points.length - 1][3], metres: r.metres, moving: r.moving, elapsed: r.elapsed }, r.points);
  if (kept) tell('route=forget&id=' + r.id);
  return kept;
}

// ---------- routes ----------

/** Metres from the start up to each point; what lies between two parts does not count. */
function lengths(list) {
  const run = [0];
  for (let i = 1; i < list.length; i++) run.push(run[i - 1] + (list[i][4] === list[i - 1][4] ? metres(list[i - 1], list[i]) : 0));
  return run;
}

/** Milliseconds under way up to each point. In a stretch of 15 seconds or more that brought the person less than half a metre a second forward, they mostly rested. */
function underWay(list, run) {
  const go = new Array(list.length).fill(0);
  for (let i = 0; i < list.length - 1;) {
    let j = i + 1;
    while (j < list.length - 1 && list[j + 1][4] === list[i][4] && list[j][4] === list[i][4] && list[j][3] - list[i][3] < 15000) j++;
    const same = list[j][4] === list[i][4], t = same && list[i][3] && list[j][3] ? Math.max(0, list[j][3] - list[i][3]) : 0, d = run[j] - run[i];
    const share = !t ? 0 : d / (t / 1000) >= 0.5 ? 1 : Math.min(1, d / 1.2 * 1000 / t);
    for (let k = i + 1; k <= j; k++) go[k] = Math.max(go[k - 1], go[i] + share * (t && list[k][3] ? list[k][3] - list[i][3] : 0));
    i = j;
  }
  return go;
}

/** `values` at n places that lie evenly along the way. */
function evenly(values, run, n) {
  const out = [], all = run[run.length - 1];
  for (let i = 0, k = 0; i < n; i++) {
    const d = i / (n - 1) * all;
    while (k < run.length - 2 && run[k + 1] < d) k++;
    const f = Math.min(1, Math.max(0, (d - run[k]) / (run[k + 1] - run[k] || 1)));
    out.push(values[k] + (values[k + 1] - values[k]) * f);
  }
  return out;
}

/** Works out what the card needs, and keeps the route. */
async function addRoute(r, list) {
  const clean = list.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] === null || p[2] === undefined ? null : +p[2].toFixed(1), p[3] || null, p[4] || 0]);
  const run = lengths(clean), all = run[run.length - 1], times = clean.map(p => p[3]).filter(Boolean);
  if (r.metres === undefined) r.metres = all;
  if (r.begin === undefined) {                                                      // a planned way has no times at all
    r.begin = times.length ? times[0] : null;
    r.end = times.length ? times[times.length - 1] : null;
    r.elapsed = times.length ? r.end - r.begin : 0;
  }
  if (r.moving === undefined) r.moving = underWay(clean, run)[clean.length - 1];
  // the ground model knows the heights better than a phone; outside of it, or when its tiles do not come, the phone's own count
  const ground = await Promise.race([heightsAt(clean), new Promise(ok => { setTimeout(ok, 8000, null); })]).catch(() => null), h = clean.map((p, i) => (ground && Number.isFinite(ground[i]) ? ground[i] : p[2]));
  if (h.filter(v => v !== null).length > h.length * 0.8 && all > 40) {
    let last = h.find(v => v !== null);
    const full = h.map(v => (v === null ? last : (last = v))), up = evenly(full, run, Math.max(12, Math.min(20000, Math.round(all / 25))));
    let level = up[0], climb = 0;
    for (let i = 1; i < up.length; i++) {                                            // only real ups count, not every ripple of 3 metres
      const v = (up[i - 1] + up[i] + (up[i + 1] === undefined ? up[i] : up[i + 1])) / 3;
      if (v - level > 3) { climb += v - level; level = v; } else if (v < level) level = v;
    }
    r.climb = Math.round(climb * FEET);
    r.up = (up.length > 160 ? evenly(full, run, 160) : up).map(v => Math.round(v * FEET));
  }
  r.lines = parts(clean).map(l => simplify(l, 4));
  if (!await save('route-' + r.id, clean)) {
    note('There is no room to keep this route. Delete something on this phone, then open the app again', 12000);
    return null;
  }
  const before = routes;
  routes = [r, ...routes.filter(x => x.id !== r.id)].sort((a, b) => (b.begin || 0) - (a.begin || 0));
  if (!await save('routes', routes)) {                                              // the points alone would be lost; the phone's own copy of the route stays until there is room
    routes = before;
    save('route-' + r.id, null);
    note('There is no room to keep this route. Delete something on this phone, then open the app again', 12000);
    return null;
  }
  if (!app.settings.show.routes) app.setShown('routes', true);
  drawRoutes();
  onLists();
  return r;
}
async function keepRoutes() {
  drawRoutes();
  onLists();
  const ok = await save('routes', routes);
  if (!ok) note('There is no room on this phone to keep the change', 9000);
  return ok;
}
async function dropRoute(r) {
  const before = routes;
  routes = routes.filter(x => x !== r);
  if (await keepRoutes()) return save('route-' + r.id, null);
  routes = before;
  drawRoutes();
  onLists();
}

/** What the trail pages need, for a route: the same drawing of the heights, the same walk in 3D. */
const asTrail = r => {
  const path = r.lines.flat();
  return { id: r.id, name: r.name, path, lines: r.lines, pathMiles: r.metres / MILE, miles: r.metres / MILE, drawn: r.metres / MILE, short: '', up: r.up && r.up.length > 1 ? r.up : null, frame: frameOf(path) };
};

export function openRoute(id, fresh, stay) {
  const r = routes.find(x => x.id === id);
  if (!r) return;
  show(routePage(r), { fresh });
  const t = asTrail(r);
  if (!app.reaches(t.frame.at)) app.goBeyond(t.path);
  app.lookAtTrail(t, stay);
}

function routePage(r) {
  const t = asTrail(r);
  const name = el('input', { class: 'field', type: 'text', value: r.name, 'aria-label': 'Name of the route', maxlength: 100, enterkeyhint: 'done', oninput: () => { r.name = $('sheet-title').textContent = t.name = name.value.trim() || kindName(r.kind); soon(keepRoutes); } });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  const fact = (value, words) => el('div', {}, el('b', {}, value), el('small', {}, words)), miles_ = r.metres / MILE;
  const kinds = el('div', { class: 'three', role: 'group', 'aria-label': 'Kind' }, [...KINDS, ...(OTHER[r.kind] ? [[r.kind, OTHER[r.kind]]] : [])].map(([k, words]) => el('button', { type: 'button', 'aria-pressed': String(r.kind === k), onclick: () => { r.kind = k; keepRoutes(); show(routePage(r)); app.lookAtTrail(t); } }, words)));
  const splits = el('div', {}), pictures = el('button', { type: 'button', class: 'action', hidden: true, onclick: () => show(photosPage(photosBetween(r.begin, r.end), pictures.lastChild.textContent, 'Taken during this route')) }, icon(ICON['my-camera']), '');
  if (r.begin) {
    watchPhotos(pictures, () => {
      const n = photosBetween(r.begin, r.end).length;
      pictures.hidden = !n;
      pictures.lastChild.textContent = number(n) + (n === 1 ? ' photo' : ' photos');
    });
    photosReady();
  }
  if (miles_ > 1.05 && r.moving > 60000) {
    load('route-' + r.id, []).then(list => {
      const rows = perMile(list, r);
      if (rows.length > 1) splits.append(el('h3', {}, 'Mile by mile'), el('table', { class: 'miles' }, rows.map(([words, ms, share]) => el('tr', {}, el('td', {}, words), el('td', {}, el('i', { style: 'width:' + Math.round(share * 100) + '%' })), el('td', {}, ms)))));
    });
  }
  return {
    key: 'route-' + r.id, get title() { return r.name; }, level: 'half',
    onLeave: () => { pending = null; app.pick(null); if (routes.includes(r)) keepRoutes(); },
    onReturn: () => app.lookAtTrail(t),
    build: () => el('div', {},
      el('p', { class: 'meta' }, kindName(r.kind) + ', ' + (r.begin ? day(r.begin) + ', ' + new Date(r.begin).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'without a date in the file')),
      app.reaches(t.frame.at) ? null : el('p', { class: 'meta' }, 'This route lies outside of the area that this map shows, so only its line can be seen'),
      el('div', { class: 'numbers four' }, fact(long(r.metres), 'miles'), fact(r.moving ? time(r.moving) : '–', 'moving'), fact(speed(r.kind, r.metres, r.moving), speedWord(r.kind)), fact(r.climb === undefined ? '–' : number(r.climb), 'ft up')),
      el('div', { class: 'actions' }, r.metres > 30 ? el('button', { type: 'button', class: 'action main', onclick: () => app.walkTrail(t) }, icon('M7 5l11 7-11 7z'), 'Watch it in 3D') : null,
        pictures),
      t.up ? [el('h3', {}, 'Up and down'), app.profile(t)] : null,
      splits,
      el('h3', {}, 'Name and kind'), name, kinds,
      r.begin && r.end - r.begin - r.moving > 60000 ? el('p', { class: 'meta', style: 'margin-top:10px' }, 'From start to finish it took ' + time(r.end - r.begin) + ', with the rests and pauses') : null,
      el('div', { class: 'actions' }, IN_APP ? el('button', { type: 'button', class: 'action', onclick: () => out([], [r], 'app') }, 'Send to another app') : null, el('button', { type: 'button', class: 'action', onclick: () => out([], [r], 'file') }, 'Save as a file'),
        sure('Delete', 'Tap again to delete', async () => { await dropRoute(r); goBack(); }))),
  };
}

/** [["Mile 1", "9:41", length of the bar], ...] */
function perMile(list, r) {
  const run = lengths(list), go = underWay(list, run), all = run[run.length - 1], mile = MILE * all / (r.metres || all), out = [];
  if (!go[go.length - 1]) return [];
  let k = 0, before = 0;
  const until = d => {
    while (k < run.length - 2 && run[k + 1] < d) k++;
    return go[k] + (go[k + 1] - go[k]) * Math.min(1, Math.max(0, (d - run[k]) / (run[k + 1] - run[k] || 1)));
  };
  for (let i = 1; i * mile <= all; i++) {
    const ms = until(i * mile);
    out.push(['Mile ' + i, ms - before]);
    before = ms;
  }
  const rest = all / mile - out.length;
  if (rest > 0.05) out.push(['Last ' + number(rest, 2) + ' miles', (go[go.length - 1] - before) / rest]);
  const slow = Math.max(...out.map(x => x[1])), fast = Math.min(...out.map(x => x[1])), paced = PACED.has(r.kind);
  return out.map(([words, v]) => [words, paced ? time(v) : number(3600000 / v, 1) + ' mph', paced ? v / slow : fast / v]);      // a longer bar always stands for a larger number
}

// ---------- files ----------

async function out(someNotes, someRoutes, to) {
  const full = [];
  for (const r of someRoutes) full.push({ ...r, points: await load('route-' + r.id, []) });
  const one = someRoutes.length === 1 && !someNotes.length;
  await giveOut((one ? someRoutes[0].name.replace(/[^\w ,-]/g, '').trim().slice(0, 60) || 'Route' : 'My map ' + new Date().toLocaleDateString('en-CA')) + '.gpx', writeGpx(someNotes, full), to).catch(e => note(e.message, 9000));
}

let bringing = false;
async function bring() {
  if (bringing) return note('The first files are still being read');
  const files = await chooseFiles(IN_APP ? '' : '.gpx,.zip,.xml', true);
  if (bringing || !files.length) return;
  bringing = true;
  note('Reading ' + (files.length === 1 ? 'the file' : number(files.length) + ' files'), 30000);
  try { await take(files); } finally { bringing = false; }
}

/** The texts of the GPX files in a file: itself, or what an archive holds. */
async function gpxIn(f) {
  if (!/\.zip$/i.test(f.name)) return [await f.text()];
  const inside = (await listZip(f)).filter(x => /\.gpx$/i.test(x.name));
  if (!inside.length) throw new Error('There is no GPX file in this archive');
  return Promise.all(inside.map(x => readText(f, x)));
}

/** Is this route here already? */
function known(x) {
  const times = x.points.map(p => p[3]).filter(Boolean);
  if (x.id && routes.some(y => y.id === x.id)) return true;
  if (times.length) return routes.some(y => y.begin && times[0] >= y.begin - 2000 && times[times.length - 1] <= y.end + 2000);
  const all = lengths(x.points).pop();
  return routes.some(y => !y.begin && y.name === x.name && y.lines && metres(y.lines[0][0], x.points[0]) < 10 && Math.abs(y.metres - all) < all / 100 + 5);
}

async function take(files) {
  let n = 0, k = 0, had = 0, full = false, first = null;
  const bad = [];
  await ready;
  for (const f of files) {
    try {
      for (const text of await gpxIn(f)) {
        const g = readGpx(text);
        for (const x of g.notes) {
          if (notes.some(y => y.name === x.name && y.text === x.text && metres(y.at, x.at) < 3)) { had++; continue; }
          notes.unshift({ id: newId('n'), at: x.at, name: x.name, text: x.text, sign: SIGNS.some(([s]) => s === x.sign) ? x.sign : 'star', made: x.made });
          n++;
        }
        for (const x of g.routes) {
          if (known(x)) { had++; continue; }
          const { points: list, ...rest } = x, r = await addRoute({ ...rest, id: x.id || newId('g') }, list);
          if (r) { k++; first = first || r; } else full = true;
        }
      }
    } catch (e) {
      bad.push(f.name + ': ' + e.message);
    }
  }
  if (n) keepNotes();
  const said = n || k ? 'Added: ' + [n ? number(n) + (n === 1 ? ' note' : ' notes') : '', k ? number(k) + (k === 1 ? ' route' : ' routes') : ''].filter(Boolean).join(' and ')
    : had ? 'Everything in ' + (files.length === 1 ? 'this file' : 'these files') + ' was here already' : bad.length ? '' : 'There are no notes and no routes in ' + (files.length === 1 ? 'this file' : 'these files');
  if (!full || n || k) note([said, ...bad].filter(Boolean).join('. '), bad.length ? 12000 : 6000);
  if (k === 1 && !n) openRoute(first.id);
  else if (n || k) app.openMine();
}

// ---------- the page ----------

/** The point in the middle of the part of the map that is not covered. */
function middle() {
  const free = app.padding(), p = map.unproject([(free.left + innerWidth - free.right) / 2, (free.top + innerHeight - free.bottom) / 2]);
  return [p.lng, p.lat];
}

const day = ms => new Date(ms).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
export const noteRow = (n, row) => row({ path: ICON['my-' + n.sign], tone: 'mine', name: n.name || 'Note', detail: n.text ? n.text.replace(/\s+/g, ' ').slice(0, 70) : 'Written on ' + day(n.made), go: () => openNote(n.id) });
export const routeRow = (r, row) => row({ path: ICON.trail, tone: 'mine', name: r.name, detail: long(r.metres) + ' miles' + (r.moving ? ' in ' + time(r.moving) : '') + (r.begin ? ', ' + day(r.begin) : ''), go: () => openRoute(r.id) });

export function minePage(row) {
  const s = app.settings, flip = (key, name, words) => el('label', { class: 'switch' }, el('span', {}, name, words ? el('small', {}, words) : null), el('input', { type: 'checkbox', role: 'switch', checked: s.show[key], onchange: e => app.setShown(key, e.currentTarget.checked) }));
  const FEW = 6;
  const some = (list, make) => {
    const ul = el('ul', { class: 'rows' }, list.slice(0, FEW).map(x => make(x, row)));
    return [ul, list.length > FEW ? el('button', { type: 'button', class: 'action wide', onclick: e => { ul.append(...list.slice(FEW).map(x => make(x, row))); e.currentTarget.remove(); } }, 'Show all ' + number(list.length)) : null];
  };
  return {
    key: 'mine', title: 'My map', level: 'half',
    build() {
      const all = routes.reduce((m, r) => m + r.metres, 0);
      let kind = s.kind && KINDS.some(([k]) => k === s.kind) ? s.kind : 'walk';
      const kinds = el('div', { class: 'three', role: 'group', 'aria-label': 'What you are doing' }, KINDS.map(([k, words]) => el('button', { type: 'button', 'aria-pressed': String(k === kind), onclick: e => {
        kind = k;
        for (const b of kinds.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      } }, words)));
      const record = !IN_APP ? null : live ? el('div', { class: 'rec' }, el('h3', {}, live.paused ? 'Your route is paused' : 'Your route is being recorded'), el('p', { id: 'rec-now' }, sofar()),
        live.trouble === 'off' ? el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action', onclick: () => tell('route=location') }, 'Turn on location')) : null,
        el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action main', onclick: finish }, 'Finish and keep it'),
          el('button', { type: 'button', class: 'action', onclick: () => { tell('route=' + (live.paused ? 'resume' : 'pause')); close(); setTimeout(follow, 350); } }, live.paused ? 'Go on' : 'Pause')))
        : el('div', { class: 'rec' }, el('h3', {}, 'Record a route'), kinds, el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action main', onclick: () => startRecording(kind) }, icon('M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z'), 'Start')), el('p', { class: 'meta' }, 'It goes on while the screen is off or another app is open'));
      return el('div', {}, record,
        el('h3', {}, 'My photos'), photosPart(),
        el('h3', {}, 'My notes'), el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action', onclick: () => addNote(middle(), false) }, 'Write a note for the middle of the map')),
        el('p', { class: 'meta' }, 'Or hold a finger on the map where the note belongs'), notes.length ? [flip('notes', 'Show my notes on the map'), some(notes, noteRow)] : null,
        el('h3', {}, 'My routes'), routes.length ? [flip('routes', 'Show my routes on the map', number(routes.length) + (routes.length === 1 ? ' route, ' : ' routes, ') + number(all / MILE, 1) + ' miles in all'), some(routes, routeRow)] : el('p', { class: 'meta' }, IN_APP ? 'The routes that you record appear here' : 'Routes from a GPX file appear here'),
        el('h3', {}, 'Files'), el('p', { class: 'meta' }, 'Notes and routes as a GPX file, which OsmAnd and most other map apps can read and write' + (IN_APP ? '' : '. This page saves it inside a .zip archive, and opens such an archive too')),
        el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action', onclick: bring }, 'Open a GPX file'), notes.length + routes.length ? [el('button', { type: 'button', class: 'action', onclick: () => out(notes, routes, 'file') }, 'Save everything as a file'), IN_APP ? el('button', { type: 'button', class: 'action', onclick: () => out(notes, routes, 'app') }, 'Send everything to another app') : null] : null));
    },
  };
}

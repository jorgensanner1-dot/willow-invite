// The person's own photos: a heat map of where they were taken, over any ground, and the pictures of one spot.
// The Android app reads the positions from the photos on the phone (PhotoIndex.java); photos that are only in Google Photos
// come from the copy that Google makes for download. Nothing of it leaves the device.
import { $, el, icon, number, note } from './dom.js';
import { setPhotos, setGlow } from './tiles.js';
import { metres } from './geo.js';
import { load, save, chooseFiles } from './store.js';
import { canUnpack, listZip, readText } from './zip.js';

const IN_APP = /MVNWRApp\//.test(navigator.userAgent);
const LON = 0, LAT = 1, TIME = 2, ID = 3, VIDEO = 4, URL_ = 5;                      // one photo is a short list, because there can be many thousands
let map, app, fromPhone = [], fromGoogle = [], list = [], state = null, seen = -1, asked = false, polling = 0, drawing = 0, level = 0, far = 0, reading = null;
const heard = new Set();
const tell = what => fetch('/shell?' + what).catch(() => {});
const changed = () => heard.forEach(f => f());

export async function startPhotos(m, a) {
  [map, app] = [m, a];
  fromGoogle = await load('google-photos', []);
  if (app.settings.show.photos) refresh();
  map.on('zoom', () => { if (app.settings.show.photos && list.length && Math.abs(map.getZoom() - level) > 0.75) draw(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.settings.show.photos) refresh(); });      // new photos since the last time
}

/** Looks for the photos when the person has allowed it before, without asking for it, also while the heat map is not shown. */
export async function photosReady() {
  if (IN_APP) {
    await poll();
    if (state && state.allowed !== 'no') return refresh();                          // also for photos that were taken a moment ago
  }
  if (fromGoogle.length && !list.length) merge();
}

/** Calls `f` now and whenever the photos change, as long as `node` is on the page. */
export function watchPhotos(node, f) {
  let was = false;
  const hear = () => {
    if (node.isConnected) was = true;
    else if (was) return heard.delete(hear);                                        // the page has been left
    f();
  };
  heard.add(hear);
  hear();
}

/** The switch has been moved. */
export function photosSwitched(on) {
  if (on) refresh(true);
}

function refresh(ask) {
  if (!IN_APP) return merge();
  poll().then(() => {
    if (state && state.allowed === 'no') {
      if (ask) allow();
      else merge();
    } else {
      tell('photos=refresh');
      watch();
    }
  });
}

function allow() {
  asked = true;
  tell('photos=ask');
  watch();
}

/** Asks the app twice a second how far it is, until it has nothing more to do. */
function watch() {
  clearTimeout(polling);
  let quiet = 0;
  const step = async () => {
    await poll();
    quiet = state && (state.running || state.asking) ? 0 : quiet + 1;
    if (quiet < 4) polling = setTimeout(step, 550);
  };
  polling = setTimeout(step, 350);
}

async function poll() {
  try {
    state = await (await fetch('/photos/state')).json();
    if (state.version !== seen && state.allowed !== 'no') {
      const v = state.version;
      fromPhone = await (await fetch('/photos/points')).json();
      seen = v;
      await merge();
    }
  } catch { /* the app is being closed */ }
  changed();
}

/** Photos that are on the phone and in Google's copy count once. */
async function merge() {
  const at = new Map(), key = (t, d) => t + d;
  for (const p of fromPhone) at.set(p[TIME], [...(at.get(p[TIME]) || []), p]);
  const more = fromGoogle.filter(g => {
    for (const d of [0, -1, 1]) {
      const twin = (at.get(key(g[TIME], d)) || []).find(p => metres(p, g) < 60);
      if (twin) {
        twin[URL_] = twin[URL_] || g[URL_];
        return false;
      }
    }
    return true;
  });
  list = [...fromPhone, ...more];
  far = list.filter(p => !app.reaches(p)).length;
  const flat = new Float64Array(list.length * 2);
  list.forEach((p, i) => { flat[2 * i] = p[LON]; flat[2 * i + 1] = p[LAT]; });
  await setPhotos(flat);
  draw();
  changed();
}

/** The glow has the same size on the screen at every zoom level, so it is drawn anew for each of them. */
function draw() {
  level = Math.round(map.getZoom());
  setGlow(level);
  map.getSource('heat').setTiles(['mv://heat/{z}/{x}/{y}/' + ++drawing]);
}

const pointSize = at => 78271.517 * Math.cos(at[1] * Math.PI / 180) / 2 ** map.getZoom();      // metres in one point of the screen
/** The photos taken within some points of the screen around a place. */
function photosNear(at, points) {
  const reach = Math.max(7, points * pointSize(at));
  return list.filter(p => Math.abs(p[LAT] - at[1]) < reach / 111000 && metres(p, at) < reach);
}

/** The photos that a finger on the heat map means: those right there, or the middle of the glow that it has touched. */
export function photosAt(at) {
  const near = photosNear(at, 22);
  if (near.length) return near;
  const point = pointSize(at), sigma = Math.max(8 * 2 ** (map.getZoom() - level), 6 / point);      // as in tiles-worker.js
  let glow = 0, best = null, off = Infinity;
  for (const p of photosNear(at, 5 * sigma)) {
    const d = metres(p, at) / point;
    glow += Math.exp(-d * d / (2 * sigma * sigma));
    if (d < off) [best, off] = [p, d];
  }
  return glow > 0.3 ? photosNear(best, 22) : [];
}
export const photosBetween = (from, to) => list.filter(p => p[TIME] * 1000 >= from && p[TIME] * 1000 <= to);
export const photoCount = () => list.length;

// ---------- the copy from Google Photos ----------

async function readGoogle() {
  if (reading) return note('The first files are still being read');
  if (!canUnpack()) return note('For this, the part of Android that shows web pages is too old. Look for an update of Android System WebView in the Play Store', 12000);
  const files = await chooseFiles('.zip,.json', true);
  if (!files.length || reading) return;
  const found = new Map(), bad = [];
  let all = 0, lost = 0;
  const seenIds = new Set();
  reading = { done: 0, all: 0 };
  changed();
  const take = text => {
    let j;
    try { j = JSON.parse(text); } catch { lost++; return; }
    if (!j || !j.photoTakenTime) return;                                            // the description of an album
    const id = j.url || (j.title || '') + ' ' + j.photoTakenTime.timestamp;         // a photo lies in the copy once more for every album
    if (seenIds.has(id)) return;
    seenIds.add(id);
    all++;
    const g = [j.geoData, j.geoDataExif].find(q => q && (Math.abs(q.latitude) > 1e-4 || Math.abs(q.longitude) > 1e-4));
    if (g) found.set(id, [+g.longitude.toFixed(6), +g.latitude.toFixed(6), +j.photoTakenTime.timestamp, null, /\.(mp4|mov|3gp|m4v|webm)$/i.test(j.title || '') ? 1 : 0, j.url || null]);
  };
  for (const f of files) {
    try {
      if (/\.json$/i.test(f.name)) { take(await f.text()); continue; }
      const small = (await listZip(f)).filter(x => /\.json$/i.test(x.name) && x.size < 200000);
      reading.all += small.length;
      for (let i = 0; i < small.length; i += 24) {
        for (const t of await Promise.all(small.slice(i, i + 24).map(x => readText(f, x).catch(() => 'damaged')))) take(t);
        reading.done += Math.min(24, small.length - i);
        changed();
      }
    } catch (e) {
      bad.push(e.message);
    }
  }
  reading = null;
  const before = new Map(fromGoogle.map(p => [p[URL_] || p[TIME] + ' ' + p[LON] + ' ' + p[LAT], p]));
  for (const p of found.values()) before.set(p[URL_] || p[TIME] + ' ' + p[LON] + ' ' + p[LAT], p);
  fromGoogle = [...before.values()];
  const kept = !found.size || await save('google-photos', fromGoogle);
  if (lost) bad.push(number(lost) + (lost === 1 ? ' entry was damaged and is' : ' entries were damaged and are') + ' left out');
  const said = all ? number(all) + ' photos read, ' + number(found.size) + ' of them with a position' + (kept ? '' : '. There was no room to keep them, so they are gone when the app is closed')
    : bad.length ? '' : 'There are no positions of photos in ' + (files.length === 1 ? 'this file' : 'these files') + '. Choose the .zip files from takeout.google.com';
  note([said, ...bad].filter(Boolean).join('. '), bad.length ? 14000 : 9000);
  if (found.size && !app.settings.show.photos) app.setShown('photos', true);
  await merge();
}

// ---------- what the page "My map" says about it ----------

/** The switch with the present state below it. */
export function photosPart() {
  const s = app.settings, words = el('small', {}), box = el('div', {}), more = el('div', { class: 'under' });
  const input = el('input', { type: 'checkbox', role: 'switch', checked: s.show.photos, onchange: e => { app.setShown('photos', e.currentTarget.checked); tellState(); } });
  const button = (name, go) => el('button', { type: 'button', class: 'action', onclick: go }, name);
  const tellState = () => {
    input.checked = s.show.photos;
    const n = list.length, parts = [];
    if (!s.show.photos) words.textContent = 'colors show where you have taken the most photos, over any map';
    else if (IN_APP && state && state.asking) words.textContent = 'Waiting for your answer to the phone’s question';
    else if (IN_APP && state && state.running) words.textContent = state.all ? 'Reading the positions of your photos, ' + number(state.done) + ' of ' + number(state.all) : 'Looking for your photos';
    else words.textContent = n ? number(n) + ' photos and videos with a position' + (far ? ', ' + number(n - far) + ' of them in the area of this map' : '') : 'There are no photos with a position yet';
    if (s.show.photos && IN_APP && state && !state.running && !state.asking) {
      if (state.allowed === 'no') {
        parts.push(el('p', {}, 'The app may not see your photos yet. When the phone asks, choose ', el('b', {}, 'Allow all'), '. Your photos stay on this phone. The app uses the internet only to load maps, and only when you have switched that on.'),
          asked ? button('Open the phone’s settings', () => { tell('photos=settings'); }) : button('Allow', allow));
      } else if (state.allowed === 'some') {
        parts.push(el('p', {}, 'You have allowed only some of your photos. To see all of them, choose ', el('b', {}, 'Allow all'), '.'), button('Allow all photos', () => { if (asked) tell('photos=settings'); else allow(); }));
      }
    }
    if (s.show.photos && !IN_APP && !n) parts.push(el('p', { class: 'meta' }, 'A web page may not look into the photos of a phone. The Android app reads them by itself. Here you can add the copy that Google Photos makes for you'));
    if (s.show.photos && n) parts.push(el('p', { class: 'scale' }, 'few', el('i'), 'many'), el('p', { class: 'meta' }, 'Tap a colored spot on the map to see the photos from there'));
    if (reading) parts.push(el('p', { class: 'meta' }, 'Reading the copy from Google, ' + number(reading.done) + ' of ' + number(reading.all)));
    more.replaceChildren(...parts);
  };
  const google = el('details', { class: 'more' }, el('summary', {}, 'Photos that are only in Google Photos'),
    el('p', { class: 'meta' }, 'When you use “Free up space”, Google Photos deletes the copies on this phone. Google gives you a copy that brings their positions here:'),
    el('ol', { class: 'steps' }, el('li', {}, 'Open ', el('a', { href: 'https://takeout.google.com/settings/takeout/custom/photos', target: '_blank', rel: 'noopener' }, 'takeout.google.com'), ' and ask for a copy of Google Photos as .zip files'),
      el('li', {}, 'When Google’s e-mail comes, download the files to this phone'), el('li', {}, 'Press the button and choose all of the .zip files' + (IN_APP ? ': hold a finger on the first one, tap the others, then tap Select' : '') + '. Only the small text files with the positions are read')),
    el('div', { class: 'actions' }, button('Choose the .zip files', readGoogle), fromGoogle.length ? button('Forget them', async () => { fromGoogle = []; await save('google-photos', null); await merge(); }) : null));
  box.append(el('label', { class: 'switch' }, el('span', {}, 'Heat map of my photos', words), input), more, google);
  watchPhotos(box, tellState);
  if (IN_APP && !state) poll();
  return box;
}

// ---------- the pictures ----------

const day = t => new Date(t * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const clock = t => new Date(t * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const source = (p, size) => '/photos/picture?id=' + p[ID] + '&video=' + (p[VIDEO] || 0) + '&size=' + size;

export function photosPage(photos, title, words) {
  const all = [...photos].sort((a, b) => b[TIME] - a[TIME]), first = all[all.length - 1], last = all[0], STEP = 90;
  return {
    key: 'photos', title: title || (all.length === 1 ? '1 photo' : number(all.length) + ' photos'), level: 'half',
    build() {
      const box = el('div', {}), page = el('div', {}, el('p', { class: 'meta' }, words || (day(first[TIME]) === day(last[TIME]) ? 'Taken here on ' + day(last[TIME]) : 'Taken here between ' + day(first[TIME]) + ' and ' + day(last[TIME]))), box);
      let shown = 0, before = '', grid = null;
      const more = () => {
        const next = all.slice(shown, shown + STEP);
        for (const p of next) {
          const d = day(p[TIME]);
          if (d !== before) {
            before = d;
            grid = el('div', { class: 'thumbs' });
            box.append(el('h3', { class: 'day' }, d), grid);
          }
          const i = shown++;
          grid.append(p[ID] === null
            ? el('a', { class: 'thumb cloud', href: p[URL_] || null, target: '_blank', rel: 'noopener', 'aria-label': 'Photo in Google Photos, ' + clock(p[TIME]) }, el('span', {}, clock(p[TIME])), el('small', {}, 'in Google Photos'))
            : el('button', { class: 'thumb' + (p[VIDEO] ? ' video' : ''), type: 'button', 'aria-label': (p[VIDEO] ? 'Video, ' : 'Photo, ') + clock(p[TIME]), onclick: () => view(all, i) }, el('img', { src: source(p, 320), alt: '', loading: 'lazy', width: 160, height: 160 })));
        }
        button.hidden = shown >= all.length;
      };
      const button = el('button', { type: 'button', class: 'action wide', onclick: more }, 'Show more');
      page.append(button);
      more();
      return page;
    },
  };
}

let open = null;
export const viewerOpen = () => open !== null;
export function closeViewer() { if (open) open(); }

/** One photo on the whole screen; a finger moves to the next. */
function view(all, at) {
  const v = $('viewer'), img = el('img', { alt: '' }), words = el('p', {}), out = el('button', { type: 'button', class: 'action' }, 'Open in the gallery');
  const here = all.filter(p => p[ID] !== null);
  let i = here.indexOf(all[at]);
  const showIt = () => {
    const p = here[i];
    img.src = source(p, p[VIDEO] ? 1024 : 1800);
    words.replaceChildren(el('b', {}, day(p[TIME])), ' ' + clock(p[TIME]) + (here.length > 1 ? ', ' + number(i + 1) + ' of ' + number(here.length) : ''));
    out.textContent = p[VIDEO] ? 'Play in the gallery' : 'Open in the gallery';
    out.onclick = () => tell('photo=' + p[ID] + '&video=' + (p[VIDEO] || 0));
  };
  const go = d => { if (here[i + d]) { i += d; showIt(); } };
  let x = null;
  v.onpointerdown = e => { x = e.clientX; };
  v.onpointerup = e => { if (x !== null && Math.abs(e.clientX - x) > 45) go(e.clientX < x ? 1 : -1); x = null; };
  const keys = e => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') { e.stopPropagation(); closeViewer(); } };
  addEventListener('keydown', keys, true);
  const back = document.activeElement;
  open = () => { open = null; v.hidden = true; v.replaceChildren(); removeEventListener('keydown', keys, true); if (back && back.isConnected) back.focus({ preventScroll: true }); };
  v.replaceChildren(el('div', { class: 'viewer-top' }, words, el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Close', onclick: closeViewer }, icon('M6 6l12 12M18 6 6 18'))), img, el('div', { class: 'viewer-foot' }, out));
  v.hidden = false;
  showIt();
}

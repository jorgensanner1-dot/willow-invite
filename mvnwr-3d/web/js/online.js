// Maps from the internet, only in the Android app: the switch, the question before the first one, the credit line and Microsoft's key.
// The app fetches the pieces (OnlineMaps.java); this page only says which ones.
import { $, el, number, note } from './dom.js';
import { hearOnline } from './tiles.js';
import { SHARP } from './style.js';
import { utm, within } from './geo.js';

export const IN_APP = /MVNWRApp\//.test(navigator.userAgent);
/** The kinds of ground that come from the internet. `sheet`: a complete map with its own roads and names. `alone`: a photo on which its makers allow no roads and names of other maps. */
export const LIVE = {
  sharpest: { name: 'Sharpest', words: 'aerial photos, 2013 to 2025', theme: 'live-sharpest', img: 'img/choice-sharpest.webp', finest: 19, tile: [342, 512], photos: 's' },
  newest: { name: 'Newest', words: 'aerial photos, 2025 and 2026', theme: 'live-newest', img: 'img/choice-newest.webp', finest: 19, tile: [342, 512], photos: 'n' },
  topo: { name: 'Topo', words: 'OpenTopo hiking map, heights in meters', theme: 'live-topo', img: 'img/choice-topo.webp', finest: 17, tile: [192, 256], sheet: true, credit: 'Map data: © OpenStreetMap contributors, SRTM. Map style: © OpenTopoMap (CC-⁠BY-⁠SA)' },
  usgs: { name: 'USGS', words: 'official U.S. map, heights in feet', theme: 'live-usgs', img: 'img/choice-usgs.webp', finest: 16, tile: [192, 256], sheet: true, credit: 'Map services and data available from U.S. Geological Survey, National Geospatial Program' },
  microsoft: { name: 'Microsoft', words: 'aerial photo, after a sign-up', theme: 'live-microsoft', img: 'img/choice-key.svg', finest: 19, tile: [342, 512], key: true, alone: true, credit: '© Microsoft and its suppliers' },
};
/** For the About page. */
export const LIVE_CREDITS = [
  'Sharpest and Newest: aerial photos that the counties, the Metropolitan Council and the U.S. Department of Agriculture had taken, from the public photo service of the Minnesota Geospatial Information Office. The line at the lower right of the map says whose photo is in the middle of the screen, and from which year. The photos of Dakota County belong to the company Nearmap US, Inc.; they may be used, but not sold',
  'Topo: OpenTopoMap (opentopomap.org), under the license CC-BY-SA. Map data: OpenStreetMap contributors, and heights from the SRTM space shuttle mission. Its heights are in meters',
  'USGS: The National Map, the official topographic map of the U.S. Geological Survey. Its heights are in feet',
  'Microsoft: aerial photos from Azure Maps, Microsoft’s map service, for people who have signed up there',
];
export const isLive = kind => Object.hasOwn(LIVE, kind);
export const isSheet = kind => isLive(kind) && Boolean(LIVE[kind].sheet);
export const isAlone = kind => isLive(kind) && Boolean(LIVE[kind].alone);

let map, app, areas = null, phone = { key: false, connected: true, month: 0, most: 14000, kept: 0 }, thanks = '', thanked = null;
const tell = what => fetch('/shell?' + what).catch(() => {});

export async function startOnline(m, a) {
  [map, app] = [m, a];
  if (!IN_APP) return;
  addEventListener('online', () => { round = 0; askAgain(500); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) askAgain(800); });
  map.on('moveend', () => { if (isLive(app.settings.ground)) { credit(); askAgain(3000); } });
  await look();
  if (app.settings.online !== Boolean(phone.on)) {                                  // the phone's own note about the switch counts
    app.settings.online = Boolean(phone.on);
    app.remember();
    if (!phone.on && isLive(app.settings.ground)) app.setGround('map');
  }
  areas = await fetch('data/photos.json').then(r => r.json()).catch(() => []);
  credit();
  askAgain(500);                                                                    // the first pieces were asked for before
  app.checkGround();
  if (unsaid) explain(unsaid);
}
const look = async () => { try { phone = await (await fetch('/online/state')).json(); } catch { /* an older app */ } return phone; };
export const hasKey = () => phone.key;
/** The pieces of maps on the phone: how many bytes, and their end. */
export const keptBytes = async () => (await look()).kept || 0;
export const forgetPieces = async () => { try { phone = await (await fetch('/online/clear')).json(); } catch { /* the number stays */ } };

// ---- pieces that did not come ----
const missing = new Map(), empty = new Set(), arrived = new Set();                                       // `empty` without even a coarser piece from an earlier view
let round = 0, timer = 0, quietUntil = 0, telling = 0, lastGood = -Infinity, unsaid = 0;      // `unsaid`: an answer that came before the map had started

hearOnline(({ theme, z, x, y, answer, bare }) => {
  const key = theme + '/' + z + '/' + x + '/' + y;
  const first = answer === 200 && !arrived.has(theme);
  if (first) arrived.add(theme);
  if (first || bare !== empty.has(key)) {
    if (bare) empty.add(key); else empty.delete(key);
    telling = telling || setTimeout(() => { telling = 0; if (app) app.checkGround(); }, 400);
  }
  if (answer === 200) {
    lastGood = performance.now();
    if (missing.delete(key)) round = 0;
    if (!thanked && app && app.settings.ground === 'microsoft') thankMicrosoft();
    return;
  }
  if (answer !== 401 && answer !== 429) {
    missing.set(key, { theme, z, x, y });
    if (missing.size > 3000) missing.delete(missing.keys().next().value);           // the oldest one; the library has long forgotten it too
    if (empty.size > 3000) empty.delete(empty.values().next().value);
    askAgain();
  }
  if (app) explain(answer); else unsaid = answer;
});
/** Is the piece in the middle of the screen empty, or has none arrived yet? Then the drawn map below it needs its roads and names. */
export function hole() {
  const kind = app && app.settings.ground;
  if (!kind || !isLive(kind)) return false;
  if (!arrived.has(LIVE[kind].theme)) return true;
  if (!empty.size) return false;
  const c = map.getCenter(), z = Math.min(LIVE[kind].finest, Math.max(0, Math.round(map.getZoom() + Math.log2(512 / LIVE[kind].tile[SHARP ? 0 : 1])))), s = Math.sin(c.lat * Math.PI / 180);
  return empty.has([LIVE[kind].theme, z, Math.floor((c.lng + 180) / 360 * 2 ** z), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z)].join('/'));
}
/** Asks for them again: after 2 seconds, then 5, 12, 30 and at last once a minute. Only those in view are asked for; the others wait until they are. */
export function askAgain(ms = [2, 5, 12, 30, 60][Math.min(round, 4)] * 1000) {
  if (!missing.size || !map) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const kind = app.settings.ground, list = isLive(kind) && !document.hidden ? [...missing.values()].filter(t => t.theme === LIVE[kind].theme) : [];
    if (!list.length) return;
    round++;
    map.refreshTiles(kind, list);
  }, ms);
}
async function explain(code) {
  if (!app || !isLive(app.settings.ground) || performance.now() < quietUntil || code === 503) return;      // 503: too many questions at once, it comes later
  if (code !== 401 && code !== 429 && !round) {                                     // a single piece may fail; it is asked for again before anything is said
    await look();
    if (code !== 504 || phone.connected || performance.now() < quietUntil) return;
  }
  if (code !== 401 && code !== 429 && performance.now() - lastGood < 8000) return;   // other pieces arrive: the next round will tell
  quietUntil = performance.now() + 60000;
  if (code === 401) {
    app.setGround('map');
    note('Microsoft does not accept the key. A letter may be missing, or the first 30 days of the account are over', 14000, ['Look at the key', () => app.openMicrosoft()]);
  } else if (code === 429) note('This phone has loaded ' + number(phone.most) + ' pieces of Microsoft’s photo this month. The app stops there, because Microsoft charges money above 15,000. Next month it goes on; until then you see the drawn map', 14000);
  else if (code === 403) note('This map comes from the internet, and the internet is switched off for this app under Layers', 9000);
  else {
    const why = code !== 504 ? 'This map cannot be loaded at the moment. The trouble is with its makers, not with your phone' : phone.connected ? 'This map does not arrive at the moment. The connection may be weak' : 'There is no connection to the internet at the moment';
    note(why + (app.settings.ground === 'microsoft' ? '. Until it is back you see the drawn map' : '. Places you have looked at before still show it; elsewhere you see the drawn map'), 9000, ['Try again', () => { round = 0; quietUntil = 0; askAgain(0); }]);
  }
}

/** Before the first map from the internet: true when it may be used, else the question is on the screen. */
export function mayUse(kind, then) {
  if (LIVE[kind].key && !phone.key) { app.openMicrosoft(); return false; }
  if (app.settings.online) return true;
  note('This map comes from the internet. Its makers see your phone’s internet address and the place you look at, as every website does, but not your photos, notes or routes. Each new view loads ' + (LIVE[kind].sheet ? 'up to 1 MB' : '1 to 4 MB'), 30000, ['Allow', async () => { await allow(true); then(); }]);
  return false;
}
export async function allow(on) {
  app.settings.online = on;
  app.remember();
  await tell('online=' + (on ? 1 : 0));
  await look();
  if (!on && isLive(app.settings.ground)) app.setGround('map');
}

/** The makers of the map that is on the screen; their licences ask for it. */
export function credit() {
  if (!app) return;                                                                  // the map is still starting; startOnline() calls this again
  const kind = app.settings.ground, box = $('credit');
  let words = isLive(kind) ? thanks && kind === 'microsoft' ? thanks : LIVE[kind].credit : '';
  if (kind === 'microsoft') thankMicrosoft();
  if (isLive(kind) && LIVE[kind].photos && areas) {
    const c = map.getCenter(), at = utm(c.lng, c.lat), close = map.getZoom() + Math.log2(512 / LIVE[kind].tile[SHARP ? 0 : 1]) >= 12.5,      // from zoom level 13 of the pieces on, see publicPhoto() in tiles-worker.js
      a = areas.filter(a => a.use.includes(LIVE[kind].photos) && (close || !a.from) && within(at, a.rings)).pop();
    words = a ? 'Photo: ' + a.who + ', ' + a.year + ', through the Minnesota Geospatial Information Office' : '';
  }
  if (hole()) words = '';                                                            // the drawn map is on the screen
  box.textContent = words;
  box.hidden = !words;
  document.body.classList.toggle('credited', Boolean(words));
}
/** Microsoft wants the makers of its photos to be named, which are not the same everywhere: asked for again when the map has moved on. */
async function thankMicrosoft() {
  const z = Math.max(1, Math.min(19, Math.round(map.getZoom() + 0.58))), b = map.getBounds(), [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  if (!phone.key || (thanked && thanked.z === z && w >= thanked.w && s >= thanked.s && e <= thanked.e && n <= thanked.n)) return;
  thanked = { z, w: w - (e - w) / 2, s: s - (n - s) / 2, e: e + (e - w) / 2, n: n + (n - s) / 2 };
  const r = await fetch('/online/microsoft/credit?z=' + z + '&b=' + [thanked.w, thanked.s, thanked.e, thanked.n].map(v => v.toFixed(4)).join(',')).catch(() => null);
  if (!r || !r.ok) { thanked = null; return; }
  const list = (await r.json().catch(() => ({}))).copyrights || [];
  const words = list.map(t => new DOMParser().parseFromString(t, 'text/html').body.textContent.trim()).filter(Boolean).join(', ').slice(0, 300);
  if (words && words !== thanks) { thanks = words; credit(); }
}

/** The page about Microsoft's aerial photo. */
export function microsoftPage() {
  return {
    key: 'microsoft', title: 'Microsoft aerial photo', level: 'full',
    build() {
      const field = el('input', { type: 'text', class: 'key', 'aria-label': 'Key', placeholder: phone.key ? 'A key is stored on this phone' : 'Paste the key here', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), say = el('p', { class: 'meta', role: 'status' });
      const store = async text => {
        const ok = (await (await fetch('/online/key?is=' + encodeURIComponent(text))).json().catch(() => ({}))).ok;
        await look();
        say.textContent = !ok ? 'This does not look like a key. It is a long row of letters and numbers without spaces' : text ? 'The key is stored on this phone only' : 'The key is deleted';
        if (ok && !text && app.settings.ground === 'microsoft') app.setGround('map');
        if (ok && text) { field.value = ''; if (!app.settings.online) await allow(true); app.setGround('microsoft'); }
      };
      return el('div', {},
        el('p', { class: 'lead' }, 'Microsoft lets an app show its aerial photo only with a key. That is a long password, which you get when you sign up for Microsoft’s map service, called Azure Maps'),
        el('p', {}, 'You may not need it. A photo is made of small points, and the less ground one point covers, the more you can see. With Microsoft it is about 4 to 8 inches. Under Sharpest it is 3 inches in Hennepin County, 6 inches in Carver, Dakota, Ramsey, Scott and Washington counties, and 2 to 12 inches in the rest of Minnesota'),
        el('h3', {}, 'How to get a key'),
        el('ul', { class: 'plain' }, ['Open portal.azure.com, sign in with your Microsoft account and sign up. Microsoft asks for a phone number and a payment card. Within 30 days change the account to Pay as you go, or the key stops working; what this app loads stays free', 'Search there for Azure Maps and choose Create. At Resource group choose Create new and type any name, type a name for the account, accept the terms, and choose Create', 'Open the new account, choose Authentication, copy the primary key, and paste it here'].map(t => el('li', {}, t))),
        el('div', { class: 'find key-field' }, field), el('div', { class: 'actions' }, el('button', { type: 'button', class: 'action main', onclick: () => { if (field.value.trim()) store(field.value.trim()); else say.textContent = 'Paste the key into the field first'; } }, 'Use this key'), phone.key ? el('button', { type: 'button', class: 'action', onclick: () => store('') }, 'Delete the key') : null), say,
        el('p', { class: 'meta' }, 'Microsoft lets each account load 15,000 pieces of its photo a month without a charge. This app counts the pieces that it loads on this phone and stops at ' + number(phone.most) + '. Loaded this month: ' + number(phone.month)));
    },
  };
}

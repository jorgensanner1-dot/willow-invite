// Starts the app and connects the map, the buttons and the sheet.
import { Map as View, LngLat, Marker } from '../vendor/maplibre-gl.mjs';
import { startTiles, preload, packsFor, sizeOf, finest, hasPhoto } from './tiles.js';
import { makeStyle, colors, recolor, parksLine, landTint, rankOfLand, withState, OWN_ON_SHEET, GROUP, SHARP, empty } from './style.js';
import { addSigns } from './signs.js';
import { isDark, setLook, tint, whenLookChanges } from './look.js';
import { $, el, svg, clamp, miles, note, number, still, wide } from './dom.js';
import { show, close, goBack, covered, sheetOpen, sheetKey, whenSheetChanges, setLevel } from './sheet.js';
import { makeViews } from './views.js';
import { fly, flying, stopFlight, pauseFlight, redrawFlight } from './flight.js';
import { openWater, closeWater, waterOpen, repaintWater } from './water.js';
import { startPhotos, photosSwitched, photosAt, photosPage, viewerOpen, closeViewer } from './photos.js';
import { startMine, minePage, addNote, openNote, openRoute, recording } from './mine.js';
import { startLands, lands, nearestTown, cityAt, openLand, openPlay, openOwner, ownersNote, spotKind } from './lands.js';
import { LIVE, isLive, isSheet, isAlone, startOnline, mayUse, allow, askAgain, hole, credit, microsoftPage, hasKey, keptBytes, forgetPieces } from './online.js';
import { along, circle, direction, inside, measure, metres } from './geo.js';
import { COVER_RIVER } from './cover-river.js';

const IN_ANDROID_APP = /MVNWRApp\//.test(navigator.userAgent);
const VALLEY = [[-94.09, 44.52, -93.0, 44.925], [-93.32, 44.9, -93.02, 45.11]];
let AREA = VALLEY;                                                                  // the middle of the screen stays inside these
let whole = false;                                                                  // the Android app holds the map of all Minnesota, the link only the valley
const COARSE = [-95.62, 43.07, -91.41, 46.07];                                      // from far away the aerial photos reach this far, close to the ground only around the refuge
const NEAREST = 19, STEEPEST = 78;
let FARTHEST = 8.2;

let map, data, views;
const settings = {
  ground: 'map', rise: 2.5, look: 'auto', turns: true,
  show: { units: true, approved: false, hunting: false, trails: true, places: true, parks: true, wild: true, forests: true, play: true, owners: false, roads: true, buildings: true, names: true, photos: false, notes: true, routes: true },
};

/** The whole valley: away from the viewer on an upright screen, from left to right on one that is wider than high. */
function valley() {
  const pad = app.padding(), w = innerWidth - pad.left, h = innerHeight - Math.max(0, pad.bottom - 62), flat = map && !tilted(1);
  if (w > h * 1.15) return { center: [-93.52, 44.765], zoom: clamp(9.02 + Math.log2(w / 839), 8.6, 10.2), pitch: flat ? 0 : 50, bearing: -38 };
  if (flat) return { center: [-93.535, 44.71], zoom: clamp(8.95 + Math.log2(Math.min(w / 412, h / 839)), 8.4, 10), pitch: 0, bearing: 54 };
  return { center: [-93.62, 44.7], zoom: clamp(9.75 + Math.log2(Math.min(w / 412, h / 839)), 8.6, 10.4), pitch: 64, bearing: 54 };
}

// ---------- start ----------

async function start(kept) {
  drawCoverRiver();
  const calm = location.hash === '#calm';                                            // the Android app starts like this after the map has stopped several times
  if (calm) history.replaceState(null, '', location.pathname + location.search);
  const files = await Promise.all(['app.json', 'labels.json', 'units.json'].map(async f => {
    const r = await fetch('data/' + f);
    if (!r.ok) throw new Error(f + ' did not load (' + r.status + ')');
    return r.json();
  }));
  data = files[0];
  const labels = { type: 'FeatureCollection', features: files[1] };
  data.names = files[1];
  data.shapes = files[2];
  const before = { ...remembered(), ...(kept && kept.settings) };
  Object.assign(settings, before, { show: { ...settings.show, ...before.show } });
  setLook(settings.look);
  tell('look=' + settings.look);
  if (calm) {
    settings.ground = 'map';
    points = 2;
  }
  const view = calm ? null : (kept && kept.view) || settings.view || null;
  const eased = settings.eased && Date.now() - settings.eased.on < 7 * 864e5 ? settings.eased.to : 9;      // this phone was too slow for every point of its screen; after a week it gets another try
  if (eased < 9) points = 2;

  if (!document.createElement('canvas').getContext('webgl2')) return withoutMap();

  const state = $('cover-state');
  let got = 0, size = 0, lastNews = performance.now(), broken = false;
  const sayProgress = () => {
    if (!size || !state.isConnected || state.querySelector('button')) return;       // failed() has offered to begin again
    state.textContent = 'Loading the map, ' + number(got / 1e6, 1) + ' of ' + number(size / 1e6, 1) + ' MB'
      + (broken || performance.now() - lastNews > 9000 ? '. The connection is weak or interrupted. The loading goes on by itself when it is back' : '');
  };
  await startTiles((on, gone) => {
    if (gone) {                                                                     // the file is no longer on the server, because there is a newer version
      if (!$('cover')) note('A part of the map is missing', 60000, ['Load the newest version', () => location.reload()]);
      return;
    }
    broken = on;
    if ($('cover')) sayProgress();
    else if (on) note('The connection is interrupted. The map goes on loading by itself when it is back', 8000);
  }, IN_ANDROID_APP);
  if (!(isLive(settings.ground) ? IN_ANDROID_APP && settings.online : finest(settings.ground))) settings.ground = 'map';
  whole = finest('land') > 0;
  if (whole) {
    AREA = [[-97.35, 43.42, -89.4, 49.45]];
    FARTHEST = 5.35;
    withState();
  }
  const home = valley(), first = view || home;
  const [lon, lat] = first.center, z = Math.floor(first.zoom), r = Math.max(0.006, 0.42 * 2 ** (9.75 - first.zoom));
  const box = [lon - r, lat - r * 0.7, lon + r, lat + r * 0.7], picture = settings.ground === 'map' || isLive(settings.ground) ? 'relief' : settings.ground, p = Math.min(finest(picture), Math.round(first.zoom + (SHARP ? 1.58 : 0.42)));
  const names = [...packsFor(['dem'], [z - 3, z - 2, z - 1, z], box), ...packsFor(['rem', 'vec'], [z - 1, z, z + 1], box), ...packsFor([picture], [p - 2, p - 1, p], box)];
  size = sizeOf(names);
  const looking = setInterval(sayProgress, 1500);
  await preload(names, n => {
    got += n;
    lastNews = performance.now();
    sayProgress();
    growCoverRiver(got / size);
  });
  clearInterval(looking);
  size = 0;
  growCoverRiver(1);
  state.textContent = whole ? 'Drawing the map' : 'Drawing the valley';

  const shown = { labels, state: whole, live: IN_ANDROID_APP ? LIVE : null, finest: Object.fromEntries(['dem', 'rem', 'relief', 'aerial', 'spring'].map(theme => [theme, finest(theme)])), river: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: data.river.line.map(p => [p[0], p[1]]) } } };
  const began = isDark();
  map = new View({
    container: 'map',
    style: makeStyle(shown, colors(isDark())),
    ...(view || { ...home, zoom: home.zoom - 0.7, pitch: 40, bearing: home.bearing - 37 }),
    minZoom: FARTHEST, maxZoom: NEAREST, maxPitch: STEEPEST,
    pixelRatio: sharpness = Math.min(window.devicePixelRatio || 1, calm ? 2 : 3.5, eased),
    maxTileCacheSize: 24, fadeDuration: 180, attributionControl: false, renderWorldCopies: false,
    transformConstrain: keepInside,
  });
  map.touchZoomRotate.enableRotation();
  map.on('error', e => {
    if (e.error && e.error.name === 'AbortError') return;
    console.error(e.error || e);
  });
  map.on('style.load', () => addSigns(map, colors(isDark())));
  map.on('webglcontextlost', () => { lost = true; explainLoss(); });
  map.on('webglcontextrestored', () => { if ($('note').querySelector('button')) $('note').hidden = true; lost = false; rebuildGround(); });
  const noWorker = new Promise((_, no) => map.on('error', e => { if (/^Worker failed/.test(e.error && e.error.message)) no(e.error); }));
  noWorker.catch(() => {});                                                          // the map's own worker file did not arrive: this only matters while starting
  const soon = f => Promise.race([noWorker, new Promise(f)]);
  await soon(ok => { map.once('style.load', ok); });                                 // waits for the page to be in front: in the background nothing is drawn
  applyAll();
  await soon(ok => {
    map.once('idle', ok);
    setTimeout(ok, 7000);
  });
  const repaint = dark => {
    addSigns(map, colors(dark));
    recolor(map, makeStyle(shown, colors(dark)));
    applyGround();
    repaintWater();
  };
  whenLookChanges(repaint);
  if (isDark() !== began) repaint(isDark());                                        // it has changed since the style was made
  connect();
  watchSpeed();
  startPhotos(map, app);
  startMine(map, app, nameOf);
  startLands(map, app);
  startOnline(map, app);
  if (whole) setTimeout(() => lands().then(where, () => {}), 2500);
  else if (IN_ANDROID_APP && !settings.told) {
    setTimeout(() => note('The map of all Minnesota comes in a second file. Install that too, and it appears here', 14000, ['OK', () => {}]), 5000);
    settings.told = true;
  }
  $('cover').classList.add('gone');
  setTimeout(() => $('cover').remove(), 900);
  if (view) return;
  aim = valley;
  arrival = performance.now() + 3600;
  if (still()) map.jumpTo(home);
  else map.easeTo({ ...home, duration: 3600, easing: t => 1 - (1 - t) ** 3, essential: false });
}

/**
 * The library lays the map over the ground as pictures with two points for each page pixel. A phone's screen has about three, so here it is three.
 * There is no official setting for this; the library is part of the app, so its inner parts do not change by surprise.
 */
let points = SHARP ? 3 : 2;
function sharpen() {
  const drape = map.painter && map.painter.renderToTexture;
  if (!drape || !map.terrain) return;
  map.terrain.qualityFactor = points;
  drape.rttSize = map.terrain.tileManager.tileSize * points;
}
function setGroundHeight(v) {
  map.setTerrain({ source: 'dem', exaggeration: v });
  sharpen();
}

// The map is drawn with every point that the screen has. On a phone that gets too slow with that, it is drawn a little less finely.
let sharpness = 1;
function watchSpeed() {
  let last = 0, frames = 0, time = 0, moved = false, before = false, slow = false;
  map.on('move', () => { moved = true; });                                           // also in a flight and in the slow turn, which place the camera anew for each picture: the library's isMoving() does not know them
  map.on('render', () => {
    const now = performance.now(), took = Math.min(now - last, 300), moves = moved || map.isMoving(), counts = moves && before;
    last = now;
    before = moves;
    moved = false;
    if (!counts) return;                                                             // it stands still, or it has only just begun to move
    time += took;
    if (++frames < 90) return;
    if (time / frames > 48 && sharpness > 1.5) slow = true;
    frames = time = 0;
  });
  map.on('moveend', () => {                                                         // not earlier: a new size of the picture takes the map away from the finger that moves it
    if (slow) setTimeout(() => {
      if (!slow || map.isMoving()) return;
      slow = false;
      map.setPixelRatio(sharpness = Math.max(1.5, sharpness * 0.75));
      points = 2;
      sharpen();
      map.redraw();
      settings.eased = { to: sharpness, on: Date.now() };
      remember();
    });
  });
}

// Android takes graphics memory away from pages in the background and normally gives it back when the page is in front again.
let lost = false;
function explainLoss() {
  setTimeout(() => {
    if (lost && !document.hidden) note('The phone has stopped drawing the map', 60000, ['Load the map again', () => location.reload()]);
  }, 6000);
}
/** The map draws itself again afterwards, except for the ground. */
function rebuildGround() {
  try {
    map.setTerrain(null);
    setGroundHeight(settings.rise);
  } catch {                                                                         // the map style is still being read
    map.once('style.load', rebuildGround);
  }
}

let beyond = [];                                                                    // room around a route of the person's own that lies outside of this map
/** Does the map reach this place? */
const reaches = at => AREA.some(([w, s, e, n]) => at[0] > w - 0.05 && at[0] < e + 0.05 && at[1] > s - 0.04 && at[1] < n + 0.04);
function keepInside(at, zoom) {
  let best = null, off = Infinity;
  for (const [w, s, e, n] of [...AREA, ...beyond]) {
    const p = [clamp(at.lng, w, e), clamp(at.lat, s, n)], d = Math.hypot((p[0] - at.lng) * 0.71, p[1] - at.lat);
    if (d < off) [best, off] = [p, d];
  }
  const z = clamp(zoom, FARTHEST, NEAREST);
  if (z < 7.5) best[1] = Math.max(best[1], 41.05 + (innerHeight / 2 - 60) * 0.5 / 2 ** z);      // the drawn ground ends at 41 degrees north, and the lower edge of the screen stays above it
  return { center: new LngLat(best[0], best[1]), zoom: z };
}

// ---------- what other parts of the app may ask for ----------

const openPanel = () => [$('player'), $('water')].find(n => !n.hidden);
/** A message to the Android app around the page; see the list in MainActivity.java. */
function tell(what) { if (IN_ANDROID_APP) fetch('/shell?' + what).catch(() => {}); }
let slider = '';
/** At the edge of the screen Android takes a finger for its back gesture. It leaves the slider alone when it knows where the slider is. */
function tellSlider(panel) {
  const r = panel && panel.querySelector('input[type="range"]') && panel.querySelector('input[type="range"]').getBoundingClientRect();
  const now = r && r.height ? Math.round(r.top - 6) + ',' + Math.round(r.bottom + 6) : '';
  if (now !== slider) tell('slider=' + (slider = now));
}
const app = {
  settings,
  get data() { return data; },
  /** Does this app hold all of Minnesota? */
  get whole() { return whole; },
  /** Waits for the names and lists of all Minnesota, where there are any. */
  ready: () => (whole ? lands().catch(() => {}) : Promise.resolve()),
  has: theme => finest(theme) > 0,

  padding() {
    const c = covered(), panel = !sheetOpen() && openPanel(), bar = $('recorder').hidden ? 0 : $('recorder').offsetHeight + 8;
    if (!wide()) return { top: 60, right: sheetOpen() ? 58 : 0, bottom: Math.max(c.bottom + (sheetOpen() ? 0 : bar), panel ? panel.offsetHeight : 0), left: 0 };
    const beside = panel && innerHeight <= 480 ? panel.offsetLeft + panel.offsetWidth : 0;       // on a phone held sideways the panel stands at the left
    return { top: 0, right: 0, bottom: 0, left: Math.max(c.left, beside) };
  },

  /** Hide or show the buttons that would lie under an open panel. */
  arrange() {
    const panel = openPanel();
    $('dock').hidden = Boolean(panel) || (sheetOpen() && !(wide() && innerWidth > 1000));
    $('recorder').hidden = !recording() || Boolean(panel) || (sheetOpen() && !wide());
    document.body.classList.toggle('records', !$('recorder').hidden);
    const free = app.padding(), message = $('note').style;
    document.body.classList.toggle('beside', sheetOpen() && wide());
    document.body.classList.toggle('covered', sheetOpen() && !wide());
    // messages stand above the sheet or the panel, or beside them
    message.bottom = !panel && !sheetOpen() ? '' : !wide() ? free.bottom + 12 + 'px' : panel && innerHeight > 480 ? innerHeight - panel.offsetTop + 12 + 'px' : $('dock').hidden ? 'calc(var(--bottom) + 16px)' : '';
    message.left = free.left ? (free.left + innerWidth) / 2 + 'px' : '';
    message.maxWidth = free.left ? innerWidth - free.left - 40 + 'px' : '';
    $('credit').style.bottom = (panel || sheetOpen()) && !wide() ? free.bottom + 4 + 'px' : panel && innerHeight > 480 ? innerHeight - panel.offsetTop + 4 + 'px' : $('dock').hidden ? 'calc(var(--bottom) + 8px)' : '';
    $('credit').style.maxWidth = free.left ? innerWidth - free.left - 24 + 'px' : (panel || sheetOpen()) && !wide() ? 'calc(100% - 20px)' : '';
    $('here').hidden = Boolean(panel) || sheetOpen() || !$('here').textContent;
    const search = $('search-open');
    search.hidden = !$('player').hidden || (sheetOpen() && wide());
    if (panel && wide() && !search.hidden) {                                        // on a phone held sideways a high panel would lie over the search field
      const a = search.getBoundingClientRect(), b = panel.getBoundingClientRect();
      search.hidden = b.top < a.bottom + 4 && b.left < a.right;
    }
    document.querySelector('.tools').hidden = !$('player').hidden;
    if (IN_ANDROID_APP) requestAnimationFrame(() => tellSlider(sheetOpen() && !wide() ? null : panel));
    for (const id of ['nav-places', 'nav-mine', 'nav-layers']) $(id).setAttribute('aria-expanded', String(sheetOpen() && sheetKey() === id.slice(4)));
  },

  async setGround(kind) {
    if (isLive(kind) && !mayUse(kind, () => app.setGround(kind).then(() => { if (sheetKey() === 'layers') app.openLayers(); }))) return false;
    if (kind !== 'map' && !isLive(kind) && !(await canShowPhotos())) {
      note('This browser cannot open the aerial photos (AVIF pictures). A newer version of Chrome can', 7000);
      return false;
    }
    settings.ground = kind;
    waiting = null;
    applyGround();
    if (isLive(kind)) askAgain(300);
    remember();
    if (whole && kind !== 'map' && !isLive(kind) && !overPhoto()) note('The aerial photos cover the refuge and the land around it, from Henderson to Minneapolis and St. Paul. Here you still see the drawn map', 9000, ['Go to the refuge', () => app.lookAtValley()]);
    return true;
  },
  /** The photos end somewhere, and pieces from the internet may be missing: there the lines and names of the drawn map are needed. */
  checkGround() {
    if (settings.ground === 'map' || (!whole && !isLive(settings.ground))) return;
    if (overPhoto() !== styled || overSheet() !== sheet) applyGround(); else showDrawn();
  },
  setLook(to) {
    settings.look = to;
    setLook(to);
    tell('look=' + to);
    remember();
  },
  setShown(key, on) {
    settings.show[key] = on;
    applyShown(key);
    if (key === 'photos') {
      seeThrough();
      photosSwitched(on);
    }
    if (key === 'owners') {
      seeThrough();
      if (on) ownersNote();
    }
    remember();
  },
  setRise(v) {
    settings.rise = v;
    setGroundHeight(v);
    remember();
  },

  openPlaces(search) { show(views.placesPage({ search }), { fresh: true }); },
  openLayers() { show(views.layersPage(), { fresh: true }); },
  openMicrosoft() { show(microsoftPage()); },
  allowOnline: on => allow(on),
  hasKey, keptBytes, forgetPieces,
  openMine() { show(minePage(views.row), { fresh: true }); },
  profile: t => views.profile(t),
  reaches,
  /** Lets the camera go to a route that lies outside of this map: only its line can be seen there. */
  goBeyond(points) {
    const x = points.map(p => p[0]), y = points.map(p => p[1]);
    beyond = [[Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]];
  },
  remember: () => remember(),
  openAbout(topic) { show(views.aboutPage(topic)); },
  // `stay` is the point that a finger has touched on a map that is close to the ground already: the view does not move out then
  openUnit(id, fresh, stay) {
    show(views.unitPage(id), { fresh });
    app.lookAtUnit(views.unit(id), stay);
  },
  openTrail(id, fresh, stay) {
    show(views.trailPage(id), { fresh });
    app.lookAtTrail(views.trail(id), stay);
  },
  openPlace(id, fresh, stay) {
    show(views.placePage(id), { fresh });
    app.lookAtPlace(views.spot(id), stay);
  },
  /** A town, lake, creek or park: it has a name on the map, but no card. With `sign` it gets a pin with its name. */
  lookAtName(at, zoom, sign) {
    close();
    follows = false;
    app.pick(sign ? { type: 'Feature', properties: { kind: 'place', n: sign }, geometry: { type: 'Point', coordinates: at } } : null);
    const bearing = map.getBearing(), pitch = tilted(60);
    go(() => {                                                                      // a place beyond the edge of the map comes into view from farther away
      const held = keepInside({ lng: at[0], lat: at[1] }, zoom).center, off = metres(at, [held.lng, held.lat]);
      return { center: at, zoom: off < 50 ? zoom : Math.min(zoom, Math.log2(78271.517 * Math.cos(at[1] * Math.PI / 180) * 0.3 * Math.min(innerWidth, innerHeight) / off)), pitch, bearing };
    });
  },

  lookAtValley() {
    close();
    follows = false;
    if (beyond.length && !reaches([map.getCenter().lng, map.getCenter().lat])) map.jumpTo(valley());      // not across the empty land between
    beyond = [];
    go(valley);
  },
  /** All of Minnesota from above. */
  lookAtState() {
    close();
    follows = false;
    go(() => {
      const pad = app.padding(), w = innerWidth - pad.left, h = innerHeight - pad.top - pad.bottom;
      return { center: [-94.55, 46.35], zoom: clamp(Math.log2(54000 / Math.max(560000 / w, 700000 / h)), FARTHEST, 7), pitch: tilted(24), bearing: 0 };
    });
  },
  /** One of the parks, forests or wildlife lands of the state; `box` is its west, south, east and north end. */
  lookAtLand({ i, at, box, trail, least, name }, stay) {
    follows = false;
    const point = box[0] === box[2] && box[1] === box[3];                           // only its position is known
    app.pick(point ? { type: 'Feature', properties: { kind: 'place', n: name }, geometry: { type: 'Point', coordinates: at } } : null);
    markLand(i, trail);
    if (stay) return app.rest(stay);
    const [w, s, e, n] = box, mid = [(w + e) / 2, (s + n) / 2], k = Math.cos(mid[1] * Math.PI / 180) * 111320, across = Math.max((e - w) * k, 260), high = Math.max((n - s) * 110600, 260);
    go(() => {
      const pad = app.padding(), wide = Math.max(200, innerWidth - pad.left - pad.right), tall = Math.max(200, innerHeight - pad.top - pad.bottom), pitch = tilted(50);
      return { center: across + high > 900 ? mid : at, zoom: clamp(Math.log2(78271.517 * Math.cos(mid[1] * Math.PI / 180) / Math.max(across * 1.2 / wide, high * 1.15 / (tall * (pitch ? 1.2 : 1)))), least || FARTHEST, 15.6), pitch, bearing: 0 };
    });
  },
  /** Draws a line around the piece of land that was tapped. A piece that lies in two tiles comes in two parts, which are cut at the edges of the tiles. */
  markOwner(t, at) {
    const same = JSON.stringify(t), cut = v => { const f = (v % 1 + 1) % 1; return Math.abs(f - 4 / 256) < 3e-4 || Math.abs(f - 252 / 256) < 3e-4; }, X = lon => (lon + 180) / 360 * 16384, Y = lat => (0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / 2 / Math.PI) * 16384;
    const lines = map.queryRenderedFeatures({ layers: ['own-fill'] }).filter(f => JSON.stringify(f.properties) === same).flatMap(f => outline(f.geometry).coordinates).flatMap(ring => {
      const parts = [[]];
      ring.forEach((p, i) => {
        const q = ring[i - 1];
        if (q && ((Math.abs(X(p[0]) - X(q[0])) < 1e-4 && cut(X(p[0]))) || (Math.abs(Y(p[1]) - Y(q[1])) < 1e-4 && cut(Y(p[1]))))) parts.push([]);
        parts[parts.length - 1].push(p);
      });
      return parts.filter(l => l.length > 1);
    });
    follows = false;
    app.pick(lines.length ? { type: 'Feature', properties: { kind: 'unit' }, geometry: { type: 'MultiLineString', coordinates: lines } } : null);
    app.rest(at);
  },
  lookAtUnit(u, stay) {
    follows = false;
    app.pick({ type: 'Feature', properties: { kind: 'unit' }, geometry: outline(shapeOf(u.id)) });
    if (stay) app.rest(stay);
    else go(() => frame(u.frame, tilted(58)));
  },
  lookAtHunting(u) {
    app.setShown('hunting', true);
    if (!wide()) setLevel('low');
    app.lookAtUnit(u);
    note('Hunting is open to the public in the ' + (isDark() ? 'brown-orange areas. Dark yellow' : 'orange areas. Pale yellow') + ' is for special hunts only. The Layers page hides these colors again', 9000);
  },
  lookAtTrail(t, stay) {
    follows = false;
    app.pick(trailLines(t));
    if (stay) app.rest(stay);
    else go(() => frame(t.frame, tilted(56)));
  },
  lookAtPlace(p, stay) {
    follows = false;
    app.pick({ type: 'Feature', properties: { kind: 'place' }, geometry: { type: 'Point', coordinates: p.at } });
    const view = { center: p.at, zoom: Math.max(14.3, stay ? map.getZoom() : Math.min(15.5, map.getZoom())), pitch: tilted(62), bearing: map.getBearing() };
    go(() => view);
  },
  lookAtNote(n) {
    follows = false;
    app.pick(null);
    if (!settings.show.notes) app.setShown('notes', true);
    if (map.getZoom() > 13.5 && metres(n.at, [map.getCenter().lng, map.getCenter().lat]) < 4000) app.rest(n.at);
    else go(() => ({ center: n.at, zoom: 14.6, pitch: tilted(60), bearing: map.getBearing() }));
  },
  /** While a route is recorded the map moves along with the person, until a finger moves it. */
  followMe() {
    if (watch === null) locate();
    follows = true;
  },
  stopFollowing() { follows = false; },
  /** Brings a point into the free part of the screen and changes nothing else. */
  rest(center) {
    spin = 0;
    aim = null;
    map.easeTo({ center, padding: app.padding(), duration: still() ? 0 : 400 });
  },
  markTrail(t, k) {
    const path = measure(t.path);
    walker(along(path, k * path.length));
  },
  pick(thing) {
    const s = map.getSource('pick');
    if (!s) return;
    s.setData(thing || empty());
    if (whole) markLand(-1);
    if (!thing) walker(null);
    const trail = thing && thing.type === 'FeatureCollection';                       // a trail: the big unit names would cover it
    map.setLayoutProperty('unit-names', 'visibility', settings.show.units && !trail ? 'visible' : 'none');
  },

  /** The free part of the screen has changed: the phone was turned, the keyboard went away, or a panel opened. */
  fit() {
    app.arrange();
    if (flying()) redrawFlight();
    else if (aim) go(aim, Math.max(600, arrival - performance.now()));
    else map.easeTo({ padding: app.padding(), duration: still() ? 0 : 400 });
  },

  /** In the Android app the screen stays on while the map moves by itself. */
  keepLit(on) {
    tell('awake=' + (on ? 1 : 0));
  },
  lookAround() {
    if (spin) {                                                                     // a second press stops it
      spin = 0;
      return;
    }
    if (!wide()) setLevel('low');
    turn();
  },

  flyRiver(from = 0) {
    spin = 0;
    follows = false;
    aim = null;
    close();
    closeWater();
    const r = data.river;
    groundForFlight();
    fly({
      map, app, line: r.line, start: clamp(from / r.miles, 0, 0.98), camera: { zoom: 12.5, pitch: 67, pace: 420, soft: 900, far: 2600 },
      marks: r.ticks.map(t => ({ at: t.mile / r.miles, words: t.name })),
      describe: (d, all) => {
        const mile = d / all * r.miles;
        const here = r.along.filter(a => mile > a.from - 0.02 && mile < a.to + 0.02).map(a => views.unit(a.unit).name);
        const town = r.marks.reduce((best, m) => (Math.abs(m.mile - mile) < Math.abs(best.mile - mile) ? m : best));
        const bridge = r.bridges.reduce((best, b) => (Math.abs(b.mile - mile) < Math.abs(best.mile - mile) ? b : best));
        return { title: here.length ? here.slice(0, 2).join(' and ') + (here.length > 1 ? ' Units' : ' Unit') : Math.abs(town.mile - mile) < 2.5 ? 'Near ' + town.name : 'Along the Minnesota River',
          words: 'Mile ' + number(mile, 0) + ' of ' + number(r.miles, 0) + (Math.abs(bridge.mile - mile) < 0.5 ? ', ' + bridge.name : ' from Henderson to Fort Snelling') };
      },
      onStop: () => { groundAfterFlight(); app.fit(); remember(); },
      end: 'Here the Minnesota River joins the Mississippi',
    });
  },
  walkTrail(t) {
    spin = 0;
    follows = false;
    aim = null;
    close();
    closeWater();
    app.pick(trailLines(t));
    groundForFlight();
    fly({
      map, app, line: t.path, camera: { zoom: t.miles < 1 ? 15.7 : 15.1, pitch: 64, pace: t.miles < 1 ? 38 : 62, soft: 60, far: 170 },
      describe: (d, all) => {
        const k = d / all, h = t.up ? t.up[Math.round(k * (t.up.length - 1))] : null;
        return { title: t.name, words: number(k * t.pathMiles, 1) + ' of ' + number(t.pathMiles, 1) + ' miles' + (h !== null ? ', ' + number(h) + ' ft above sea level' : '') };
      },
      marker: walker,
      onStop: () => { groundAfterFlight(); app.pick(null); app.fit(); remember(); },
      end: 'The line on this map ends here' + (t.goesOn ? ', but the trail goes on' : ''),
    });
  },
};

const trailLines = t => ({ type: 'FeatureCollection', features: [[t.lines, 0], [t.dashed, 1]].filter(([lines]) => lines)
  .map(([lines, p]) => ({ type: 'Feature', properties: { kind: 'trail', p }, geometry: { type: 'MultiLineString', coordinates: lines } })) });

let pin = null;
/** The red pin that moves along a trail; without a point it goes away. */
function walker(p) {
  if (!p) {
    if (pin) pin.remove();
    pin = null;
  } else if (pin) {
    pin.setLngLat([p[0], p[1]]);
  } else {
    const drawing = svg('svg', { viewBox: '0 0 28 38', width: 30, height: 41 },
      svg('path', { d: 'M14 36.5C12.5 30 3 24.5 3 14a11 11 0 0 1 22 0c0 10.5-9.5 16-11 22.5z', fill: '#B4401F', stroke: '#FBF6EA', 'stroke-width': 1.4 }), svg('circle', { cx: 14, cy: 14, r: 4.2, fill: '#FFFDF6', stroke: 'none' }));
    pin = new Marker({ element: el('div', { class: 'walker' }, drawing), anchor: 'bottom', subpixelPositioning: true, opacityWhenCovered: '0.45' }).setLngLat([p[0], p[1]]).addTo(map);
  }
}

/** The border of one of the state's lands, or the line of one of its trails, is drawn strongly; -1 for none. */
function markLand(i, trail) {
  for (const id of ['land-pick-case', 'land-pick']) map.setFilter(id, ['all', ['==', ['get', 'i'], trail ? -1 : i], ['has', 'e']]);
  for (const id of ['land-way-pick-case', 'land-way-pick']) map.setFilter(id, ['==', ['get', 'i'], trail ? i : -1]);
}

const shapeOf = id => data.shapes.find(s => s.unit === id).geometry;
/** The edges of an area as lines, for drawing a border around it. */
const outline = g => ({ type: 'MultiLineString', coordinates: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat() });

/** Someone who has chosen to look straight down goes on looking straight down. */
const tilted = pitch => (map.getPitch() > 12 ? pitch : 0);

/** A camera position that shows a long, narrow piece of land from end to end. `f` has its middle, direction, length and width. */
function frame(f, pitch) {
  const pad = app.padding(), w = Math.max(200, innerWidth - pad.left - pad.right), h = Math.max(200, innerHeight - pad.top - pad.bottom);
  const upright = h >= w * 0.9;
  const tall = (upright ? f.long : f.across) * 1.12, broad = (upright ? f.across : f.long) * 1.18;
  const scale = Math.max(tall / (h * (pitch ? 1.25 : 1)), broad / (w * 0.86));                    // metres in one pixel; leaning the view makes room
  const zoom = Math.log2(78271.517 * Math.cos(f.at[1] * Math.PI / 180) / scale);
  const bearing = upright ? f.turn : f.turn - 90;
  return { center: f.at, zoom: clamp(zoom, 9, 15.4), pitch, bearing: f.own ? ((bearing + 90) % 180 + 180) % 180 - 90 : bearing };      // a route of the person's own is never shown with south at the top
}

let aim = null, arrival = 0;                                                        // makes the view that the camera was sent to, null once a finger has moved the map; and when the camera gets there
function go(make, ms) {
  spin = 0;
  stopFlight();
  aim = make;
  const view = make(), options = { padding: app.padding(), ...view, essential: false };
  if (still()) return map.jumpTo(options);
  const far = metres([map.getCenter().lng, map.getCenter().lat], view.center) / 1000;
  const duration = ms || clamp(900 + far * 70, 1300, 3400);
  arrival = performance.now() + duration;
  map.flyTo({ ...options, duration, curve: 1.25 });
}

// ---------- slow turn around the middle of the screen ----------
let spin = 0;
function sayTurning(on) {
  for (const b of document.querySelectorAll('.turns')) b.lastChild.textContent = on ? 'Stop turning' : 'Look around';
  app.keepLit(on);
}
function turn() {
  if (still()) return map.jumpTo({ bearing: map.getBearing() + 60 });
  const mine = spin = performance.now();
  let begin = 0, from = 0;
  const step = now => {
    if (spin !== mine) return spin || sayTurning(false);
    if (!begin) {
      if (map.isMoving()) return requestAnimationFrame(step);                        // wait until the camera has arrived
      begin = now;
      from = map.getBearing();
    }
    const t = (now - begin) / 1000;
    map.setBearing(from + Math.min(t * t * 3, t * 9 - 6.75 + (t < 1.5 ? 6.75 - t * 9 + t * t * 3 : 0)));
    if (t < 42) return requestAnimationFrame(step);
    spin = 0;
    sayTurning(false);
  };
  sayTurning(true);
  requestAnimationFrame(step);
}

// ---------- settings ----------
let photosWork = null;
const TINY_AVIF = 'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAACAAAAAgAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAK21kYXQSAAoIGAi/aICGg0IyFRlHh4Yhh5555oAAAJBAyRsyqUttMA==';
/** The photos are stored as AVIF pictures, which browsers from before about 2021 cannot open. */
function canShowPhotos() {
  photosWork = photosWork || createImageBitmap(new Blob([Uint8Array.from(atob(TINY_AVIF), c => c.charCodeAt(0))], { type: 'image/avif' })).then(b => { b.close(); return true; }, () => false);
  return photosWork;
}

/** Is the middle of the screen a photo? In the app with all of Minnesota they end at some distance from the refuge. */
function overPhoto() {
  if (settings.ground === 'map' || isSheet(settings.ground)) return false;
  if (isLive(settings.ground)) return !hole();
  if (!whole) return true;
  const c = map.getCenter(), level = Math.round(map.getZoom() + (SHARP ? 1.58 : 0.42));      // the zoom level of the photo tiles; see photo() in tiles-worker.js
  return level > 10 ? hasPhoto([c.lng, c.lat]) : level > 7 && c.lng > COARSE[0] && c.lat > COARSE[1] && c.lng < COARSE[2] && c.lat < COARSE[3];
}
let styled = false, sheet = false;                                                  // the lines are drawn for a photo below them, or for a complete map from the internet
const overSheet = () => isSheet(settings.ground) && !hole();
function applyGround() {
  const photo = styled = overPhoto(), C = colors(isDark());
  sheet = overSheet();
  const visible = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  for (const id of ['aerial', 'spring', ...Object.keys(LIVE)]) if (map.getLayer(id)) visible(id, settings.ground === id);
  drawnUnder = null;
  showDrawn();
  visible('units-fill', !photo && settings.show.units);
  visible('parks-fill', !photo && settings.show.parks);
  visible('buildings', !photo && !sheet && settings.show.buildings);
  map.setPaintProperty('units-line', 'line-color', photo ? C.photo.units : C.refugeLine);
  map.setPaintProperty('approved-line', 'line-color', photo ? C.photo.approved : C.approved);
  map.setPaintProperty('parks-line', 'line-color', photo ? C.photo.parks : parksLine(C));
  if (whole) {
    for (const g of ['parks', 'wild', 'forests']) for (const l of ['line', 'limit']) map.setPaintProperty('land-' + g + '-' + l, 'line-color', photo ? { parks: C.photo.parks, wild: C.photo.wild, forests: C.photo.forest }[g] : landTint(C, 'landLine'));
    map.setPaintProperty('own-line', 'line-color', photo ? C.photo.own : C.own);
    map.setPaintProperty('paths', 'line-opacity', photo ? ['interpolate', ['linear'], ['zoom'], 15.5, 0.95, 18, 0.4] : ['match', ['get', 'k'], 'track', 0.65, 0.95]);
    map.setPaintProperty('roads-service', 'line-opacity', photo ? 0 : ['interpolate', ['linear'], ['zoom'], 14.3, 0, 14.8, 0.9]);
  }
  // over a photo the drawn lines step back on the way in, so that the real roads, paths and shores can be seen
  const less = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  map.setPaintProperty('streams', 'line-opacity', photo ? less(14, 0.35, 16, 0) : 1);
  for (const id of ['roads', 'ramps', 'roads-case', 'ramps-case', 'rails', 'runways']) map.setPaintProperty(id, 'line-opacity', photo ? less(13.5, 1, 15.5, 0.28, 17, 0) : 1);
  map.setPaintProperty('trails', 'line-opacity', photo ? less(15.5, 1, 18, 0.5) : 1);
  map.setPaintProperty('trails-case', 'line-opacity', photo ? less(15.5, 0.8, 18, 0.25) : 0.8);
  for (const id of ['roads-local', 'roads-minor']) map.setPaintProperty(id, 'line-color', photo ? C.photo.roads : id === 'roads-local' ? C.local : C.minor);
  for (const id of ['roads-local', 'roads-minor']) map.setPaintProperty(id, 'line-opacity', photo ? less(13.5, 0.45, 15.5, 0.2, 17, 0) : ['interpolate', ['linear'], ['zoom'], id === 'roads-local' ? 12.6 : 10, 0, id === 'roads-local' ? 13.2 : 10.8, 1]);
  map.moveLayer('hunting-fill', photo || sheet ? 'flood' : 'marsh');                // over the photo, but under the lakes of the drawn map
  map.setPaintProperty('hunting-fill', 'fill-opacity', photo || sheet ? 0.55 : 0.92);
  document.body.classList.toggle('photo', photo);
  for (const key of ['roads', 'names', 'parks', 'wild', 'forests', 'trails', 'places', 'owners']) applyShown(key);
  for (const id of ['streams', 'stream-names', 'counties', 'state-line']) if (map.getLayer(id)) visible(id, !sheet && !(photo && isAlone(settings.ground)) && (id !== 'stream-names' || settings.show.names));
  if (IN_ANDROID_APP) credit();
  tint();
  seeThrough();
}
/**
 * A flight passes over hundreds of pieces of the map, too many to load them from the internet on the way. So it shows the maps
 * that are on the phone, and afterwards the chosen one is back.
 */
let waiting = null;
function groundForFlight() {
  stopFlight();
  if (!isLive(settings.ground)) return;
  waiting = settings.ground;
  settings.ground = !isSheet(waiting) && finest('spring') ? 'spring' : 'map';
  applyGround();
  note('The flight shows the maps that are stored on the phone. Afterwards your map from the internet is back', 6000);
}
function groundAfterFlight() {
  if (!waiting) return;
  settings.ground = waiting;
  waiting = null;
  applyGround();
}
/** The drawn ground: hidden under a photo, except where all of Minnesota is in view and the photos end. */
let drawnUnder = null;
function showDrawn() {
  const b = map.getBounds(), some = [0, 0.25, 0.5, 0.75, 1], part = (k, a, c) => a + (c - a) * k;
  const on = settings.ground === 'map' || isLive(settings.ground) || (whole && some.some(i => some.some(j => !hasPhoto([part(i, b.getWest(), b.getEast()), part(j, b.getSouth(), b.getNorth())]))));
  if (on === drawnUnder) return;                                                    // the same as before
  drawnUnder = on;
  for (const id of ['relief', 'valley', 'marsh', 'water']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  map.setLayoutProperty('water-line', 'visibility', styled || sheet ? 'none' : 'visible');      // it lies above the photo
}
/** The houses let the heat map show through, and the borders of the pieces of land. */
function seeThrough() {
  map.setPaintProperty('buildings', 'fill-extrusion-opacity', ['interpolate', ['linear'], ['zoom'], 13, 0, 13.6, settings.show.photos ? 0.22 : whole && settings.show.owners ? 0.4 : 1]);
}

function applyShown(key) {
  const photo = styled, theirs = sheet || (photo && isAlone(settings.ground)) ? OWN_ON_SHEET() : null;
  for (const id of GROUP[key] || []) {                                               // a kind of land that only the Android app has is not in the link
    const on = settings.show[key] && !(photo && (id === 'units-fill' || id === 'parks-fill' || id === 'buildings')) && !(theirs && theirs.has(id));
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
}

function applyAll() {
  applyGround();
  for (const key of Object.keys(settings.show)) applyShown(key);
  if (settings.rise !== 2.5) setGroundHeight(settings.rise);
  else sharpen();
}

function remembered() {
  try {
    const s = JSON.parse(localStorage.getItem('mvnwr-3d') || '{}');
    return s.show ? { ...s, show: { ...settings.show, ...s.show } } : {};
  } catch {
    return {};
  }
}
let saveTimer;
function remember() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem('mvnwr-3d', JSON.stringify(snapshot().settings));
    } catch { /* private mode: nothing is kept */ }
  }, 400);
}
function snapshot() {
  const settled = waiting ? { ...settings, ground: waiting } : settings;
  if (!map) return { settings: settled };
  const c = map.getCenter();
  const view = { center: [+c.lng.toFixed(5), +c.lat.toFixed(5)], zoom: +map.getZoom().toFixed(2), pitch: Math.round(map.getPitch()), bearing: Math.round(map.getBearing()) };
  return { view, settings: { ...settled, view } };
}

// ---------- buttons, taps, and the line that says where the middle of the screen is ----------
function connect() {
  views = makeViews(app);
  let had = false;
  whenSheetChanges(() => {
    app.arrange();
    if (had && !sheetOpen()) {                                                      // the middle of the free part is the middle of the screen again
      spin = 0;
      if (aim && arrival > performance.now()) go(aim, Math.max(600, arrival - performance.now()));      // the camera is still on its way
      else map.easeTo({ padding: app.padding(), duration: still() ? 0 : 400 });
    }
    had = sheetOpen();
  });
  const button = (id, f) => { $(id).onclick = f; };
  button('search-open', () => app.openPlaces(true));
  button('nav-places', () => app.openPlaces());
  button('nav-fly', () => app.flyRiver());
  button('nav-water', () => {
    close();
    const c = map.getCenter();
    if (whole && !VALLEY.some(([w, s, e, n]) => c.lng > w && c.lng < e && c.lat > s && c.lat < n)) app.lookAtValley();      // the flood model is there for the Minnesota River in the refuge
    openWater(map, app);
    app.fit();
  });
  button('nav-layers', () => app.openLayers());
  button('nav-mine', () => app.openMine());
  button('compass', () => {
    spin = 0;
    aim = null;
    if (follows && last) {                                                          // on the way the compass changes between the two
      settings.turns = !settings.turns;
      remember();
      note(settings.turns ? 'The map turns with you: the direction you are heading is at the top' : 'North is at the top now. Tap the compass again, and the map turns with you', 6000);
      if (settings.turns && way !== null) return goAlong(true);
    }
    map.easeTo({ bearing: 0, duration: still() ? 0 : 600 });
  });
  button('tilt', () => { spin = 0; aim = null; map.easeTo({ pitch: map.getPitch() > 12 ? 0 : 62, duration: still() ? 0 : 700 }); });
  button('zoom-in', () => { spin = 0; aim = null; map.zoomIn({ duration: still() ? 0 : 300 }); });
  button('zoom-out', () => { spin = 0; aim = null; map.zoomOut({ duration: still() ? 0 : 300 }); });

  const needle = $('compass').firstElementChild;
  map.on('rotate', () => { needle.style.transform = 'rotate(' + -map.getBearing() + 'deg)'; });
  const lean = () => {
    const leaning = map.getPitch() > 12;
    $('tilt').setAttribute('aria-pressed', String(leaning));
    $('tilt').firstElementChild.textContent = leaning ? '3D' : '2D';
  };
  map.on('pitchend', () => { lean(); tint(map.getPitch() > 68); });
  lean();
  tint(map.getPitch() > 68);
  needle.style.transform = 'rotate(' + -map.getBearing() + 'deg)';

  for (const type of ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart']) map.on(type, e => { if (e.originalEvent) { spin = 0; aim = null; if (type === 'dragstart' || (type === 'rotatestart' && settings.turns)) follows = false; } });
  let stopped = false;
  map.getCanvas().addEventListener('pointerdown', () => {
    stopped = spin !== 0;
    spin = 0;
  }, { passive: true });

  let timer = 0;
  const whereSoon = () => { if (!timer) timer = setTimeout(() => { timer = 0; where(); }, 260); };
  map.on('move', whereSoon);
  map.on('moveend', () => { whereSoon(); if (!flying()) remember(); app.checkGround(); });
  map.on('idle', whereSoon);
  where();

  let wait = 0;                                                                    // two quick taps zoom, so a single one waits a moment before it opens a card
  let touched = 0, held = -1;
  map.on('contextmenu', e => {                                                      // a finger that stays on one spot for half a second, or the right button of a mouse
    if (flying()) return;
    clearTimeout(wait);
    held = touched;
    spin = 0;
    tell('buzz=1');
    addNote([e.lngLat.lng, e.lngLat.lat]);
  });
  map.on('touchstart', e => { touched = e.originalEvent.timeStamp; });
  map.on('click', e => {
    clearTimeout(wait);
    if (stopped) return;                                                            // this tap has only stopped the slow turn
    if (touched > e.originalEvent.timeStamp) return;                                // a busy phone reports the first of two taps after the second has begun
    if (touched && touched === held) return;                                        // the same touch has just begun a note
    wait = setTimeout(() => tap(e), 300);
  });
  for (const type of ['touchstart', 'zoomstart', 'dragstart']) map.on(type, () => clearTimeout(wait));
  let turned = 0;
  addEventListener('resize', () => {
    clearTimeout(turned);
    turned = setTimeout(app.fit, 250);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') window.appBack(); });
  if (IN_ANDROID_APP && navigator.geolocation) {
    $('locate').hidden = false;
    button('locate', locate);
  }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(snapshot);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseFlight();
    else if (lost) explainLoss();
  });
}

function where() {
  const c = map.getCenter(), p = [c.lng, c.lat];
  const shape = data.shapes.find(s => inside(p, s.geometry));
  let name = shape ? views.unit(shape.unit).name + ' Unit' : whole && cityAt(p);
  if (!name) {
    let best = null, off = 9000;
    for (const t of data.towns) {
      const d = metres(p, t.at);
      if (d < off) [best, off] = [t, d];
    }
    if (whole) {
      const t = nearestTown(p);
      if (t && t.off < off) [best, off] = [t, t.off];
    }
    name = best ? (off < 1500 ? best.name : 'Near ' + best.name) : '';
  }
  if (map.getZoom() < 11) name = '';                                               // from far away one point says little
  const h = name ? map.queryTerrainElevation(p) : null, real = h === null ? 0 : h / settings.rise;
  const feet = real < 150 ? '' : number(Math.round(real / 0.3048 / 5) * 5) + ' ft above sea level';      // no place in Minnesota lies lower than Lake Superior, 183 m
  $('here').replaceChildren(name ? el('b', {}, name) : '', name && feet ? el('br') : '', feet);
  app.arrange();
}

function tap(e) {
  if (flying()) return;
  const { x, y } = e.point, near = r => [[x - r, y - r], [x + r, y + r]];
  const on = ids => ids.filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
  const mine = on(['notes']), written = mine.length ? [...map.queryRenderedFeatures([x, y], { layers: mine }), ...map.queryRenderedFeatures([[x - 13, y - 6], [x + 13, y + 22]], { layers: mine })] : [];
  if (written.length) return openNote(written[0].properties.id, true);
  const signs = { layers: on(['places', 'landmarks', 'unit-names', 'places-small', 'play', 'land-spots', 'land-parks-signs', 'land-wild-signs', 'land-forests-signs', 'land-parks-names', 'land-wild-names', 'land-forests-names', 'land-way-names', 'mn-spots']) };
  const pins = [...map.queryRenderedFeatures([x, y], signs), ...map.queryRenderedFeatures([[x - 13, y - 6], [x + 13, y + 22]], signs)].filter(f => f.properties.kind || f.properties.q !== undefined || f.properties.i !== undefined || f.layer.id === 'mn-spots');      // what is under the finger comes before its neighbors
  if (pins.length) {
    const f = pins[0].properties;
    if (pins[0].layer.id === 'mn-spots') {                                          // no card, only a name and what it is
      if (sheetOpen()) close();
      note(f.n ? f.n + ', ' + spotKind(f.k).toLowerCase() : spotKind(f.k), 5000);
    } else if (f.q !== undefined) openPlay(f.q, true, true);
    else if (!f.kind) openLand(f.i, true, map.getZoom() > 13.5 && e.lngLat);
    else if (f.kind === 'unit') app.openUnit(f.id, true);
    else app.openPlace(f.id, true, true);
    return;
  }
  const at = [e.lngLat.lng, e.lngLat.lat], taken = settings.show.photos ? photosAt(at) : [];
  if (taken.length) {
    app.pick(null);
    show(photosPage(taken), { fresh: true });
    return app.rest(at);
  }
  const own = settings.show.routes && map.queryRenderedFeatures(near(11), { layers: ['routes'] })[0];
  if (own) return openRoute(own.properties.id, true, map.getZoom() > 14.5 && e.lngLat);
  const t = map.queryRenderedFeatures(near(11), { layers: on(['trails', 'trails-private']) }).find(f => data.trails.some(k => k.id === f.properties.i));
  if (t) return app.openTrail(t.properties.i, true, map.getZoom() > 14.5 && e.lngLat);
  const way = whole && map.queryRenderedFeatures(near(9), { layers: on(['land-ways', 'land-ways-state', 'land-ways-regional']) })[0];
  if (way) return openLand(way.properties.i, true, map.getZoom() > 11 && e.lngLat);
  if (whole && settings.show.owners && map.getZoom() > 14 && !waterOpen()) {         // the pieces of land come before the parks and units that they lie in
    const own = map.queryRenderedFeatures([x, y], { layers: ['own-fill'] })[0];
    if (own) return openOwner(own.properties, at, true);
    if (!map.queryRenderedFeatures({ layers: ['own-fill'] }).length) note('Here the owners are not known. They are there for the seven counties of the Twin Cities: Anoka, Carver, Dakota, Hennepin, Ramsey, Scott and Washington', 7000);
  }
  const p = [e.lngLat.lng, e.lngLat.lat], shape = settings.show.units && data.shapes.find(s => inside(p, s.geometry));
  if (shape && !waterOpen()) return app.openUnit(shape.unit, true, map.getZoom() > 13.5 && e.lngLat);
  const land = whole && !waterOpen() && landAt([x, y]);
  if (land) return openLand(land.properties.i, true, map.getZoom() > 13.5 && e.lngLat);
  if (sheetOpen()) close();
  else app.pick(null);
}

/** The park, wildlife land or forest at a point of the screen: the smallest kind comes first, a national forest last. */
function landAt(point) {
  const layers = ['wild', 'parks', 'forests'].filter(g => settings.show[g]).map(g => 'land-' + g + '-touch');
  if (!layers.length) return null;
  return map.queryRenderedFeatures(point, { layers }).filter(f => f.properties.i !== undefined).sort((a, b) => rankOfLand(a.properties.k) - rankOfLand(b.properties.k))[0];
}

/** The unit, town or nearest town at a point, for the name of a route. */
function nameOf(at) {
  const shape = data.shapes.find(s => inside(at, s.geometry));
  if (shape) return views.unit(shape.unit).name + ' Unit';
  if (whole && cityAt(at)) return cityAt(at);
  const near = data.towns.map(t => [metres(at, t.at), t]).filter(([d, t]) => d < 9000 && t.kind !== 'township').sort((a, b) => a[0] - b[0])[0], far = whole && nearestTown(at);
  return near && !(far && far.off < near[0]) ? near[1].name : far && far.off < 30000 ? far.name : '';
}

// ---------- position of the phone (only in the Android app; the position never leaves the phone) ----------
let watch = null, patience = 0, follows = false, last = null;                      // follows: the map moves along, until a finger moves it; last: the newest position
let way = null, steps = [];                                                         // way: the direction of travel in degrees from north; steps: the positions of the last seconds

/** The direction of travel: the satellites know it while the person moves, else it comes from the last positions. When the person stands still, the last one stays. */
function takeWay({ heading, speed }, at, off) {
  const now = performance.now();
  steps.push([at, now]);
  while (steps.length > 1 && now - steps[0][1] > 12000) steps.shift();
  const gone = metres(steps[0][0], at), known = Number.isFinite(heading) && heading !== 0;      // exactly 0 is what some phones say when they do not know it
  const to = known && (Number.isFinite(speed) ? speed > 0.6 : gone > 5) ? heading : !known && gone > Math.max(8, off * 0.8) ? direction(steps[0][0], at) : null;
  if (to === null) return;
  const turn = way === null ? 0 : (to - way + 540) % 360 - 180;
  way = ((way === null ? to : way + turn * (Math.abs(turn) > 50 ? 0.7 : 0.4)) + 360) % 360;      // a single wrong answer turns the map only a little
}
/** While the map turns with the person, they stand in the lower part of the screen: more of what lies ahead can be seen. */
function roomAhead() {
  const free = app.padding();
  return settings.turns && way !== null ? { ...free, top: free.top + (innerHeight - free.top - free.bottom) * 0.3 } : free;
}
/** How far the person is from their place on the screen, in pixels. */
function astray() {
  const p = map.project(last), free = roomAhead();
  return Math.hypot(p.x - (free.left + innerWidth - free.right) / 2, p.y - (free.top + innerHeight - free.bottom) / 2);
}
/** Is this place [longitude, latitude] beyond the edge of the map? */
function outside(at, off = 0) {
  const held = keepInside({ lng: at[0], lat: at[1] }, 14).center;
  return metres([held.lng, held.lat], at) > Math.max(400, off);
}
/** Moves and turns the map along. Small changes are left out, so that the phone need not draw all the time. */
function goAlong(now) {
  if (outside(last)) return;
  const bearing = settings.turns && way !== null ? way : map.getBearing(), turn = Math.abs((bearing - map.getBearing() + 540) % 360 - 180);
  if (!now && astray() < 40 && turn < 8) return;
  aim = null;
  map.easeTo({ center: last, bearing, padding: roomAhead(), duration: still() ? 0 : 900 });
  if (turn >= 8 && settings.turns && !settings.toldTurns) {
    settings.toldTurns = true;
    remember();
    note('The map turns with you now: the direction you are heading is at the top. Tap the compass if you want north there', 9000);
  }
}
function locate() {
  const b = $('locate');
  const end = () => {
    navigator.geolocation.clearWatch(watch);
    watch = last = way = null;
    steps = [];
    follows = false;
    clearTimeout(patience);
    b.setAttribute('aria-pressed', 'false');
    map.getSource('me').setData(empty());
  };
  if (watch !== null && last) {
    if ((!follows || astray() > 60) && !flying() && !outside(last)) {                                 // the map has been moved away: the button brings it back to the person
      follows = true;
      go(() => ({ center: last, zoom: Math.max(14.4, map.getZoom()), pitch: map.getPitch(), bearing: settings.turns && way !== null ? way : map.getBearing(), padding: roomAhead() }));
      return;
    }
  }
  if (watch !== null) return end();
  follows = true;
  const card = sheetKey();
  let there = null, said = false, exact = false;                                  // the phone may know the position only roughly at first, or always
  let drawn = null, sure = -Infinity;                                               // the position that the dot shows; when the last exact one came
  b.setAttribute('aria-pressed', 'true');
  note('Looking for your position');
  const remind = () => { note('Still looking for your position. It works best outdoors', 7000); };
  patience = setTimeout(remind, 25000);
  watch = navigator.geolocation.watchPosition(pos => {
    clearTimeout(patience);
    const at = [pos.coords.longitude, pos.coords.latitude], off = pos.coords.accuracy || 20, rough = off > 150;
    if (!rough) sure = performance.now();
    else if (performance.now() - sure < 20000) return;                              // a rough answer between exact ones, for example from the mobile network: the dot stays
    if (!rough) takeWay(pos.coords, at, off);
    if (!drawn || metres(drawn.at, at) > Math.max(2, off / 6) || off > drawn.off * 1.3 || off < drawn.off / 1.3 || (way !== null && (drawn.way === null || Math.abs((way - drawn.way + 540) % 360 - 180) > 4))) {      // most answers bring nothing new, and every new drawing costs the phone some work
      drawn = { at, off, way };
      map.getSource('me').setData({ type: 'FeatureCollection', features: [
        { type: 'Feature', properties: {}, geometry: circle(at, off) },
        ...(rough ? [] : [{ type: 'Feature', properties: way === null ? {} : { way: Math.round(way) }, geometry: { type: 'Point', coordinates: at } }])] });
    }
    if (!rough) {
      last = at;
      if (follows && exact && !sheetOpen() && !flying() && !map.isMoving()) goAlong();
    }
    if (exact || (rough && said)) return;
    said = true;
    exact = !rough;
    const shape = data.shapes.find(s => inside(at, s.geometry));
    if (outside(at, off)) {
      if (whole) return note('You are outside of Minnesota, where this map ends', 8000);
      const u = nearestUnit(at);
      note('You are outside this map. The nearest part of the refuge is the ' + u.name + ' Unit, about ' + miles(u.off / 1609.34) + ' away in a straight line', 8000);
      return;
    }
    const wideness = off > 1609 ? number(off / 1609.34, 1) + ' miles' : number(Math.ceil(off / 0.3048 / 100) * 100) + ' feet';
    note(rough ? 'You are somewhere in the blue circle. The phone knows your position only to within about ' + wideness : shape ? 'You are in the ' + views.unit(shape.unit).name + ' Unit' : 'The blue dot is where you are', rough ? 8000 : 4200);
    if (flying() || (there && aim !== there) || (sheetOpen() && sheetKey() !== card)) return;                               // the flight goes on, and the map stays where a finger or a card has put it in the meantime; the dot is on the map all the same
    const fits = Math.log2(78271.517 * Math.cos(at[1] * Math.PI / 180) * 0.42 * Math.min(innerWidth, innerHeight) / off);
    const view = { center: at, zoom: rough ? Math.min(14.4, fits) : Math.max(recording() ? 15.5 : 14.4, map.getZoom()), pitch: map.getPitch(), bearing: map.getBearing() };
    go(() => view);
    there = aim;
  }, err => {
    if (err.code === 3) return remind();
    end();
    note(err.code === 1 ? 'No position. Location is turned off on this phone, or this app may not use it' : 'No position yet. It works best outdoors', 7000);
  }, { enableHighAccuracy: true, maximumAge: 5000 });
}

function nearestUnit(at) {
  let best = null, off = Infinity;
  for (const s of data.shapes) {
    for (const ring of outline(s.geometry).coordinates) {
      for (const p of ring) {
        const d = metres(at, p);
        if (d < off) [best, off] = [s.unit, d];
      }
    }
  }
  return { name: views.unit(best).name, off };
}

// The Android app asks this when the back button is pressed: true means that something was closed.
window.appBack = () => {
  if (viewerOpen()) { closeViewer(); return true; }
  if (sheetOpen()) { goBack(); return true; }
  if (flying()) { stopFlight(); return true; }
  if (waterOpen()) { closeWater(); return true; }
  return false;
};

// ---------- opening screen ----------
function drawCoverRiver() {
  const pts = COVER_RIVER;
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('');
  const line = (kind, id) => svg('path', { d, id, class: kind });
  const [a, b] = [pts[0], pts[pts.length - 1]];
  $('cover-river').replaceChildren(line('bed'), line('stream', 'cover-line'),
    svg('text', { x: a[0] + 12, y: a[1] + 3 }, 'Henderson'), svg('text', { x: b[0], y: b[1] - 12, 'text-anchor': 'end' }, 'Fort Snelling'));
  growCoverRiver(0.02);
}
function growCoverRiver(k) {
  const p = $('cover-line');
  if (!p || !p.getAttribute('d')) return;
  const n = p.getTotalLength();
  p.setAttribute('stroke-dasharray', n);
  p.setAttribute('stroke-dashoffset', n * (1 - clamp(k, 0, 1)));
}

/** Without 3D graphics: the printed map as a picture. */
function withoutMap() {
  $('cover-state').textContent = 'This browser does not offer the 3D graphics (WebGL 2) that the map needs. This is the flat map instead.';
  $('cover-river').replaceWith(el('img', { src: 'img/flat-map.webp', alt: 'Map of the Minnesota Valley National Wildlife Refuge from Fort Snelling to Henderson', width: 1600, height: 800 }));
}

function failed(e) {
  console.error(e);
  const state = $('cover-state');
  if (!state) return note('Something went wrong: ' + e.message, 9000);
  state.replaceChildren(IN_ANDROID_APP ? 'The map did not start. Close other apps and try again.' : 'The map did not load. ' + (navigator.onLine === false ? 'There is no internet connection.' : 'The connection may have been interrupted.'), el('br'),
    el('button', { class: 'action main', type: 'button', style: 'margin-top:14px', onclick: () => location.reload() }, 'Try again'));
}

const begin = kept => start(kept).catch(failed);
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(begin);
else begin((window.claude && window.claude.hot && window.claude.hot.data) || {});

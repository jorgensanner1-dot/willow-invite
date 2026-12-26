// Starts the app and connects the map, the buttons and the sheet.
import { Map as View, LngLat, Marker } from '../vendor/maplibre-gl.mjs';
import { startTiles, preload, packsFor, sizeOf, finest } from './tiles.js';
import { makeStyle, colors, recolor, GROUP, SHARP, empty } from './style.js';
import { addSigns } from './signs.js';
import { isDark, setLook, whenLookChanges } from './look.js';
import { $, el, svg, clamp, note, number, still, wide } from './dom.js';
import { show, close, goBack, covered, sheetOpen, sheetKey, whenSheetChanges, setLevel } from './sheet.js';
import { makeViews } from './views.js';
import { fly, flying, stopFlight, pauseFlight, redrawFlight } from './flight.js';
import { openWater, closeWater, waterOpen, repaintWater } from './water.js';
import { circle, inside, metres } from './geo.js';
import { COVER_RIVER } from './cover-river.js';

const IN_ANDROID_APP = /MVNWRApp\//.test(navigator.userAgent);
const AREA = [[-94.09, 44.52, -93.0, 44.925], [-93.32, 44.9, -93.02, 45.11]];      // the middle of the screen stays inside these
const NEAREST = 19, FARTHEST = 8.2, STEEPEST = 78;

let map, data, views;
const settings = {
  ground: 'map', rise: 2.5, look: 'auto',
  show: { units: true, approved: false, hunting: false, trails: true, places: true, parks: true, roads: true, buildings: true, names: true },
};

/** The whole valley: away from the viewer on an upright screen, from left to right on one that is wider than high. */
function valley() {
  const pad = app.padding(), w = innerWidth - pad.left, h = innerHeight - Math.max(0, pad.bottom - 62);
  if (w > h * 1.15) return { center: [-93.52, 44.765], zoom: clamp(9.02 + Math.log2(w / 839), 8.6, 10.2), pitch: 50, bearing: -38 };
  return { center: [-93.62, 44.7], zoom: clamp(9.75 + Math.log2(Math.min(w / 412, h / 839)), 8.6, 10.4), pitch: 64, bearing: 54 };
}

// ---------- start ----------

async function start(kept) {
  drawCoverRiver();
  const files = await Promise.all(['app.json', 'labels.json', 'units.json'].map(async f => {
    const r = await fetch('data/' + f);
    if (!r.ok) throw new Error(f + ' did not load (' + r.status + ')');
    return r.json();
  }));
  data = files[0];
  const labels = { type: 'FeatureCollection', features: files[1] };
  data.names = files[1];
  data.shapes = files[2];
  Object.assign(settings, remembered(), kept && kept.settings);
  setLook(settings.look);
  const view = (kept && kept.view) || settings.view || null;

  if (!document.createElement('canvas').getContext('webgl2')) return withoutMap();

  const state = $('cover-state');
  let got = 0, size = 0, lastNews = performance.now(), broken = false;
  const sayProgress = () => {
    if (!size || !state.isConnected || state.querySelector('button')) return;       // failed() has offered to begin again
    state.textContent = 'Loading the map, ' + number(got / 1e6, 1) + ' of ' + number(size / 1e6, 1) + ' MB'
      + (broken || performance.now() - lastNews > 9000 ? '. The connection is weak or interrupted. The loading goes on by itself when it is back' : '');
  };
  await startTiles(on => {
    broken = on;
    if ($('cover')) sayProgress();
    else if (on) note('The connection is interrupted. The map goes on loading by itself when it is back', 8000);
  });
  if (!finest(settings.ground)) settings.ground = 'map';
  const home = valley(), first = view || home;
  const [lon, lat] = first.center, z = Math.floor(first.zoom), r = Math.max(0.006, 0.42 * 2 ** (9.75 - first.zoom));
  const box = [lon - r, lat - r * 0.7, lon + r, lat + r * 0.7], picture = settings.ground === 'map' ? 'relief' : settings.ground, p = Math.min(finest(picture), Math.round(first.zoom + (SHARP ? 1.58 : 0.42)));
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
  state.textContent = 'Drawing the valley';

  const shown = { labels, finest: Object.fromEntries(['dem', 'rem', 'relief', 'aerial', 'spring'].map(theme => [theme, finest(theme)])), river: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: data.river.line.map(p => [p[0], p[1]]) } } };
  map = new View({
    container: 'map',
    style: makeStyle(shown, colors(isDark())),
    ...(view || { ...home, zoom: home.zoom - 0.7, pitch: 40, bearing: home.bearing - 37 }),
    minZoom: FARTHEST, maxZoom: NEAREST, maxPitch: STEEPEST,
    pixelRatio: sharpness = Math.min(window.devicePixelRatio || 1, 3.5),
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
  map.on('webglcontextrestored', () => { lost = false; rebuildGround(); });
  const noWorker = new Promise((_, no) => map.on('error', e => { if (/^Worker failed/.test(e.error && e.error.message)) no(e.error); }));
  noWorker.catch(() => {});                                                          // the map's own worker file did not arrive: this only matters while starting
  const soon = f => Promise.race([noWorker, new Promise(f)]);
  await soon(ok => { map.once('style.load', ok); });                                 // waits for the page to be in front: in the background nothing is drawn
  applyAll();
  await soon(ok => {
    map.once('idle', ok);
    setTimeout(ok, 7000);
  });
  whenLookChanges(dark => {
    addSigns(map, colors(dark));
    recolor(map, makeStyle(shown, colors(dark)));
    applyGround();
    repaintWater();
  });
  connect();
  watchSpeed();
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
  let last = 0, frames = 0, time = 0;
  map.on('render', () => {
    const now = performance.now(), took = now - last;
    last = now;
    if (!map.isMoving() || took > 300) return;                                       // it has only just begun to move, or it was waiting
    time += took;
    if (++frames < 90) return;
    if (time / frames > 48 && sharpness > 1.5) {
      map.setPixelRatio(sharpness = Math.max(1.5, sharpness * 0.75));
      points = 2;
      sharpen();
    }
    frames = time = 0;
  });
}

// Android takes graphics memory away from pages in the background and normally gives it back when the page is in front again.
let lost = false;
function explainLoss() {
  setTimeout(() => {
    if (lost && !document.hidden) note('The phone has stopped drawing the map. Close the map and open it again', 12000);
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

function keepInside(at, zoom) {
  let best = null, off = Infinity;
  for (const [w, s, e, n] of AREA) {
    const p = [clamp(at.lng, w, e), clamp(at.lat, s, n)], d = Math.hypot((p[0] - at.lng) * 0.71, p[1] - at.lat);
    if (d < off) [best, off] = [p, d];
  }
  return { center: new LngLat(best[0], best[1]), zoom: clamp(zoom, FARTHEST, NEAREST) };
}

// ---------- what other parts of the app may ask for ----------

const openPanel = () => [$('player'), $('water')].find(n => !n.hidden);
const app = {
  settings,
  get data() { return data; },
  has: theme => finest(theme) > 0,

  padding() {
    const c = covered(), panel = !sheetOpen() && openPanel();
    if (!wide()) return { top: 60, right: 0, bottom: Math.max(c.bottom, panel ? panel.offsetHeight : 0), left: 0 };
    const beside = panel && innerHeight <= 480 ? panel.offsetLeft + panel.offsetWidth : 0;       // on a phone held sideways the panel stands at the left
    return { top: 0, right: 0, bottom: 0, left: Math.max(c.left, beside) };
  },

  /** Hide or show the buttons that would lie under an open panel. */
  arrange() {
    const panel = openPanel(), free = app.padding(), message = $('note').style;
    $('dock').hidden = Boolean(panel) || (sheetOpen() && !(wide() && innerWidth > 1000));
    document.body.classList.toggle('beside', sheetOpen() && wide());
    document.body.classList.toggle('covered', sheetOpen() && !wide());
    // messages stand above the sheet or the panel, or beside them
    message.bottom = !panel && !sheetOpen() ? '' : !wide() ? free.bottom + 12 + 'px' : panel && innerHeight > 480 ? innerHeight - panel.offsetTop + 12 + 'px' : $('dock').hidden ? 'calc(var(--bottom) + 16px)' : '';
    message.left = free.left ? (free.left + innerWidth) / 2 + 'px' : '';
    message.maxWidth = free.left ? innerWidth - free.left - 40 + 'px' : '';
    $('here').hidden = Boolean(panel) || sheetOpen() || !$('here').textContent;
    $('search-open').hidden = !$('player').hidden || (sheetOpen() && wide());
    document.querySelector('.tools').hidden = !$('player').hidden;
    for (const id of ['nav-places', 'nav-layers']) $(id).setAttribute('aria-expanded', String(sheetOpen() && sheetKey() === id.slice(4)));
  },

  async setGround(kind) {
    if (kind !== 'map' && !(await canShowPhotos())) {
      note('This browser cannot open the aerial photos (AVIF pictures). A newer version of Chrome can', 7000);
      return false;
    }
    settings.ground = kind;
    applyGround();
    remember();
    return true;
  },
  setLook(to) {
    settings.look = to;
    setLook(to);
    remember();
  },
  setShown(key, on) {
    settings.show[key] = on;
    applyShown(key);
    remember();
  },
  setRise(v) {
    settings.rise = v;
    setGroundHeight(v);
    remember();
  },

  openPlaces(search) { show(views.placesPage({ search }), { fresh: true }); },
  openLayers() { show(views.layersPage(), { fresh: true }); },
  openAbout(topic) { show(views.aboutPage(topic)); },
  openUnit(id, fresh) {
    show(views.unitPage(id), { fresh });
    app.lookAtUnit(views.unit(id));
  },
  openTrail(id, fresh) {
    show(views.trailPage(id), { fresh });
    app.lookAtTrail(views.trail(id));
  },
  openPlace(id, fresh) {
    show(views.placePage(id), { fresh });
    app.lookAtPlace(views.spot(id));
  },
  /** A town, lake, creek or park: it has a name on the map, but no card. With `sign` it gets a pin with its name. */
  lookAtName(at, zoom, sign) {
    close();
    app.pick(sign ? { type: 'Feature', properties: { kind: 'place', n: sign }, geometry: { type: 'Point', coordinates: at } } : null);
    const bearing = map.getBearing();
    go(() => {                                                                      // a place beyond the edge of the map comes into view from farther away
      const held = keepInside({ lng: at[0], lat: at[1] }, zoom).center, off = metres(at, [held.lng, held.lat]);
      return { center: at, zoom: off < 50 ? zoom : Math.min(zoom, Math.log2(78271.517 * Math.cos(at[1] * Math.PI / 180) * 0.3 * Math.min(innerWidth, innerHeight) / off)), pitch: 60, bearing };
    });
  },

  lookAtValley() {
    close();
    go(valley);
  },
  lookAtUnit(u) {
    app.pick({ type: 'Feature', properties: { kind: 'unit' }, geometry: outline(shapeOf(u.id)) });
    go(() => frame(u.frame, 58));
  },
  lookAtHunting(u) {
    app.setShown('hunting', true);
    if (!wide()) setLevel('low');
    app.lookAtUnit(u);
    note('Hunting is open to the public in the orange areas. Pale yellow is for special hunts only. The Layers page hides these colors again', 9000);
  },
  lookAtTrail(t) {
    app.pick(trailLines(t));
    go(() => frame(t.frame, 56));
  },
  lookAtPlace(p) {
    app.pick({ type: 'Feature', properties: { kind: 'place' }, geometry: { type: 'Point', coordinates: p.at } });
    const view = { center: p.at, zoom: Math.max(14.3, Math.min(15.5, map.getZoom())), pitch: 62, bearing: map.getBearing() };
    go(() => view);
  },
  markTrail(t, k) { walker(pointAt(t.path, k)); },
  pick(thing) {
    const s = map.getSource('pick');
    if (!s) return;
    s.setData(thing || empty());
    if (!thing) walker(null);
    const trail = thing && thing.properties.kind === 'trail';                       // the big unit names would cover it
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
    if (IN_ANDROID_APP) fetch('/shell?awake=' + (on ? 1 : 0)).catch(() => {});
  },
  lookAround() {
    if (!wide()) setLevel('low');
    turn();
  },

  flyRiver(from = 0) {
    spin = 0;
    aim = null;
    close();
    closeWater();
    const r = data.river;
    fly({
      map, app, line: r.line, start: clamp(from / r.miles, 0, 0.98), camera: { zoom: 12.5, pitch: 67, pace: 420, soft: 900, far: 2600 },
      marks: r.ticks.map(t => ({ at: t.mile / r.miles, words: t.name })),
      describe: (d, all) => {
        const mile = d / all * r.miles;
        const here = r.along.filter(a => mile >= a.from && mile <= a.to).map(a => views.unit(a.unit).name);
        const town = r.marks.reduce((best, m) => (Math.abs(m.mile - mile) < Math.abs(best.mile - mile) ? m : best));
        const bridge = r.bridges.reduce((best, b) => (Math.abs(b.mile - mile) < Math.abs(best.mile - mile) ? b : best));
        return { title: here.length ? here.slice(0, 2).join(' and ') + (here.length > 1 ? ' Units' : ' Unit') : Math.abs(town.mile - mile) < 2.5 ? 'Near ' + town.name : 'Along the Minnesota River',
          words: 'Mile ' + number(mile, 0) + ' of ' + number(r.miles, 0) + (Math.abs(bridge.mile - mile) < 0.5 ? ', ' + bridge.name : ' from Henderson to Fort Snelling') };
      },
      onStop: remember,
      end: 'Here the Minnesota River joins the Mississippi',
    });
  },
  walkTrail(t) {
    spin = 0;
    aim = null;
    close();
    closeWater();
    app.pick(trailLines(t));
    fly({
      map, app, line: t.path, camera: { zoom: t.miles < 1 ? 15.7 : 15.1, pitch: 64, pace: t.miles < 1 ? 38 : 62, soft: 60, far: 170 },
      describe: (d, all) => {
        const k = d / all, h = t.up ? t.up[Math.round(k * (t.up.length - 1))] : null;
        return { title: t.name, words: number(k * t.pathMiles, 1) + ' of ' + number(t.pathMiles, 1) + ' miles' + (h !== null ? ', ' + number(h) + ' ft above sea level' : '') };
      },
      marker: walker,
      onStop: () => { app.pick(null); remember(); },
      end: 'This is the end of the trail',
    });
  },
};

const trailLines = t => ({ type: 'Feature', properties: { kind: 'trail' }, geometry: { type: 'MultiLineString', coordinates: t.lines } });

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

const shapeOf = id => data.shapes.find(s => s.unit === id).geometry;
/** The edges of an area as lines, for drawing a border around it. */
const outline = g => ({ type: 'MultiLineString', coordinates: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat() });

function pointAt(line, k) {
  let all = 0;
  const at = line.map((p, i) => (all += i ? metres(line[i - 1], p) : 0));
  const i = at.findIndex(v => v >= k * all);
  return line[Math.max(0, i)].slice(0, 2);
}

/** A camera position that shows a long, narrow piece of land from end to end. `f` has its middle, direction, length and width. */
function frame(f, pitch) {
  const pad = app.padding(), w = Math.max(200, innerWidth - pad.left - pad.right), h = Math.max(200, innerHeight - pad.top - pad.bottom);
  const upright = h >= w * 0.9;
  const tall = (upright ? f.long : f.across) * 1.12, broad = (upright ? f.across : f.long) * 1.18;
  const scale = Math.max(tall / (h * 1.25), broad / (w * 0.86));                    // metres in one pixel; leaning the view makes room
  const zoom = Math.log2(78271.517 * Math.cos(f.at[1] * Math.PI / 180) / scale);
  return { center: f.at, zoom: clamp(zoom, 9, 15.4), pitch, bearing: upright ? f.turn : f.turn - 90 };
}

let aim = null, arrival = 0;                                                        // makes the view that the camera was sent to, null once a finger has moved the map; and when the camera gets there
function go(make, ms) {
  spin = 0;
  stopFlight();
  aim = make;
  const view = make(), options = { ...view, padding: app.padding(), essential: false };
  if (still()) return map.jumpTo(options);
  const far = metres([map.getCenter().lng, map.getCenter().lat], view.center) / 1000;
  const duration = ms || clamp(900 + far * 70, 1300, 3400);
  arrival = performance.now() + duration;
  map.flyTo({ ...options, duration, curve: 1.25 });
}

// ---------- slow turn around the middle of the screen ----------
let spin = 0;
function turn() {
  if (still()) return map.jumpTo({ bearing: map.getBearing() + 60 });
  const mine = spin = performance.now();
  let begin = 0, from = 0;
  const step = now => {
    if (spin !== mine) return;
    if (!begin) {
      if (map.isMoving()) return requestAnimationFrame(step);                        // wait until the camera has arrived
      begin = now;
      from = map.getBearing();
    }
    const t = (now - begin) / 1000;
    map.setBearing(from + Math.min(t * t * 3, t * 9 - 6.75 + (t < 1.5 ? 6.75 - t * 9 + t * t * 3 : 0)));
    if (t < 42) requestAnimationFrame(step);
  };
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

function applyGround() {
  const photo = settings.ground !== 'map', C = colors(isDark());
  const visible = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  for (const id of ['aerial', 'spring']) if (map.getLayer(id)) visible(id, settings.ground === id);
  for (const id of ['relief', 'valley', 'marsh', 'water', 'water-line']) visible(id, !photo);
  visible('units-fill', !photo && settings.show.units);
  visible('parks-fill', !photo && settings.show.parks);
  visible('buildings', !photo && settings.show.buildings);
  map.setPaintProperty('units-line', 'line-color', photo ? C.photo.units : C.refugeLine);
  // over a photo the drawn lines step back on the way in, so that the real roads, paths and shores can be seen
  const less = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  map.setPaintProperty('streams', 'line-opacity', photo ? less(14, 0.35, 16, 0) : 1);
  for (const id of ['roads', 'ramps', 'roads-case', 'ramps-case', 'rails', 'runways']) map.setPaintProperty(id, 'line-opacity', photo ? less(13.5, 1, 15.5, 0.28, 17, 0) : 1);
  map.setPaintProperty('trails', 'line-opacity', photo ? less(15.5, 1, 18, 0.5) : 1);
  map.setPaintProperty('trails-case', 'line-opacity', photo ? less(15.5, 0.8, 18, 0.25) : 0.8);
  for (const id of ['roads-local', 'roads-minor']) map.setPaintProperty(id, 'line-color', photo ? C.photo.roads : id === 'roads-local' ? C.local : C.minor);
  for (const id of ['roads-local', 'roads-minor']) map.setPaintProperty(id, 'line-opacity', photo ? less(13.5, 0.45, 15.5, 0.2, 17, 0) : ['interpolate', ['linear'], ['zoom'], id === 'roads-local' ? 12.6 : 10, 0, id === 'roads-local' ? 13.2 : 10.8, 1]);
  map.moveLayer('hunting-fill', photo ? 'flood' : 'marsh');                         // over the photo, but under the lakes of the drawn map
  map.setPaintProperty('hunting-fill', 'fill-opacity', photo ? 0.55 : 0.92);
  document.body.classList.toggle('photo', photo);
}

function applyShown(key) {
  const photo = settings.ground !== 'map';
  for (const id of GROUP[key]) {
    const on = settings.show[key] && !(photo && (id === 'units-fill' || id === 'parks-fill' || id === 'buildings'));
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
}

function applyAll() {
  for (const key of Object.keys(settings.show)) applyShown(key);
  applyGround();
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
  if (!map) return { settings };
  const c = map.getCenter();
  const view = { center: [+c.lng.toFixed(5), +c.lat.toFixed(5)], zoom: +map.getZoom().toFixed(2), pitch: Math.round(map.getPitch()), bearing: Math.round(map.getBearing()) };
  return { view, settings: { ...settings, view } };
}

// ---------- buttons, taps, and the line that says where the middle of the screen is ----------
function connect() {
  views = makeViews(app);
  whenSheetChanges(() => app.arrange());
  const button = (id, f) => { $(id).onclick = f; };
  button('search-open', () => app.openPlaces(true));
  button('nav-places', () => app.openPlaces());
  button('nav-fly', () => app.flyRiver());
  button('nav-water', () => { close(); openWater(map, app); app.fit(); });
  button('nav-layers', () => app.openLayers());
  button('compass', () => { spin = 0; aim = null; map.easeTo({ bearing: 0, duration: still() ? 0 : 600 }); });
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
  map.on('pitchend', lean);
  lean();
  needle.style.transform = 'rotate(' + -map.getBearing() + 'deg)';

  for (const type of ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart']) map.on(type, e => { if (e.originalEvent) { spin = 0; aim = null; } });
  map.getCanvas().addEventListener('pointerdown', () => { spin = 0; }, { passive: true });

  let timer = 0;
  const whereSoon = () => { if (!timer) timer = setTimeout(() => { timer = 0; where(); }, 260); };
  map.on('move', whereSoon);
  map.on('moveend', () => { whereSoon(); if (!flying()) remember(); });
  map.on('idle', whereSoon);
  where();

  let wait = 0;                                                                    // two quick taps zoom, so a single one waits a moment before it opens a card
  map.on('click', e => { clearTimeout(wait); wait = setTimeout(() => tap(e), 300); });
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
  let name = shape && views.unit(shape.unit).name + ' Unit';
  if (!name) {
    let best = null, off = 9000;
    for (const t of data.towns) {
      const d = metres(p, t.at);
      if (d < off) [best, off] = [t, d];
    }
    name = best ? (off < 1500 ? best.name : 'Near ' + best.name) : '';
  }
  if (map.getZoom() < 11) name = '';                                               // from far away one point says little
  const h = name ? map.queryTerrainElevation(p) : null;
  const feet = h === null || h < 200 ? '' : number(Math.round(h / settings.rise / 0.3048 / 5) * 5) + ' ft above sea level';
  $('here').replaceChildren(name ? el('b', {}, name) : '', name && feet ? el('br') : '', feet);
  app.arrange();
}

function tap(e) {
  if (flying()) return;
  const { x, y } = e.point, near = r => [[x - r, y - r], [x + r, y + r]];
  const on = ids => ids.filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
  const pins = map.queryRenderedFeatures([[x - 13, y - 6], [x + 13, y + 22]], { layers: on(['places', 'landmarks', 'unit-names', 'places-small']) });
  if (pins.length) {
    const f = pins[0].properties;
    if (f.kind === 'unit') app.openUnit(f.id, true);
    else app.openPlace(f.id, true);
    return;
  }
  const t = map.queryRenderedFeatures(near(11), { layers: on(['trails', 'trails-private']) }).find(f => data.trails.some(k => k.id === f.properties.i));
  if (t) return app.openTrail(t.properties.i, true);
  const p = [e.lngLat.lng, e.lngLat.lat], shape = settings.show.units && data.shapes.find(s => inside(p, s.geometry));
  if (shape && !waterOpen()) return app.openUnit(shape.unit, true);
  if (sheetOpen()) close();
  else app.pick(null);
}

// ---------- position of the phone (only in the Android app; the position never leaves the phone) ----------
let watch = null;
function locate() {
  const b = $('locate');
  if (watch !== null) {
    navigator.geolocation.clearWatch(watch);
    watch = null;
    b.setAttribute('aria-pressed', 'false');
    map.getSource('me').setData(empty());
    return;
  }
  let first = true;
  b.setAttribute('aria-pressed', 'true');
  note('Looking for your position');
  watch = navigator.geolocation.watchPosition(pos => {
    const at = [pos.coords.longitude, pos.coords.latitude];
    map.getSource('me').setData({ type: 'FeatureCollection', features: [
      { type: 'Feature', properties: {}, geometry: circle(at, pos.coords.accuracy || 20) },
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: at } }] });
    if (!first) return;
    first = false;
    const held = keepInside({ lng: at[0], lat: at[1] }, 14).center;
    const shape = data.shapes.find(s => inside(at, s.geometry));
    if (metres([held.lng, held.lat], at) > 400) {
      const u = nearestUnit(at);
      note('You are outside this map. The nearest part of the refuge is the ' + u.name + ' Unit, about ' + number(u.off / 1609.34) + ' miles away in a straight line', 8000);
      return;
    }
    note(shape ? 'You are in the ' + views.unit(shape.unit).name + ' Unit' : 'The blue dot is where you are');
    if (flying()) return;                                                           // the flight goes on, the dot is on the map all the same
    const view = { center: at, zoom: Math.max(14.4, map.getZoom()), pitch: map.getPitch(), bearing: map.getBearing() };
    go(() => view);
  }, err => {
    navigator.geolocation.clearWatch(watch);
    watch = null;
    b.setAttribute('aria-pressed', 'false');
    map.getSource('me').setData(empty());
    note(err.code === 1 ? 'The phone did not allow this app to see your position. You can change that in the phone’s settings, under Apps' : 'No position yet. It works best outdoors', 7000);
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 25000 });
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
  state.replaceChildren('The map did not load. ' + (navigator.onLine === false ? 'There is no internet connection.' : 'The connection may have been interrupted.'), el('br'),
    el('button', { class: 'action main', type: 'button', style: 'margin-top:14px', onclick: () => location.reload() }, 'Try again'));
}

const begin = kept => start(kept).catch(failed);
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(begin);
else begin((window.claude && window.claude.hot && window.claude.hot.data) || {});

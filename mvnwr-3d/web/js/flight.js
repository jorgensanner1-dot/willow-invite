// Moves the camera along a line: down the river, or along a trail.
import { $, el, icon, clamp, still, ticks } from './dom.js';
import { along, direction, measure, smooth } from './geo.js';

const PLAY = 'M7.5 5l11 7-11 7z', PAUSE = 'M8 5v14M16 5v14';
let current = null;

export const flying = () => current !== null;
export function stopFlight() { if (current) current.stop(); }
export function pauseFlight() { if (current) current.pause(); }
/** After the screen has changed its shape. */
export function redrawFlight() { if (current) current.redraw(); }

/**
 * line      points [longitude, latitude, ...]
 * describe  distance in metres -> { title, words } for the panel
 * marks     [{ at (0 to 1), words }] under the slider
 * camera    { zoom, pitch, pace (metres a second), soft (metres), far (metres) }
 */
export function fly({ map, app, line, start = 0, describe, marks = [], camera, marker, end, onStop }) {
  stopFlight();
  const path = measure(line);
  const step = Math.max(12, camera.soft / 6);
  const soft = measure(smooth(path, step, camera.soft));          // where the camera looks
  const far = measure(smooth(path, step, camera.far));            // which way it faces
  const calm = still();
  let d = start * path.length, playing = false, last = 0, frame = 0, speed = 1, height = null, bearing = null, low = null;
  let timer = 0, starting = !calm, held = false, away = false;       // starting: it will go by itself; away: a finger has moved the map

  // ---- panel ----
  const panel = $('player');
  const name = el('h2', {}), words = el('p', { class: 'meta' });
  const range = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: Math.round(start * 1000), 'aria-label': 'Position along the way', oninput: () => {
    d = range.value / 1000 * path.length;
    bearing = null;
    draw(0);
    button();
  } });
  range.addEventListener('pointerdown', () => { held = playing || starting; pause(); });
  for (const type of ['pointerup', 'pointercancel']) range.addEventListener(type, () => { if (held && d < path.length - 1) play(); held = false; });
  const playButton = el('button', { type: 'button', class: 'action main', onclick: () => (playing ? pause() : play()) });
  const speedButton = el('button', { type: 'button', class: 'action', onclick: () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    speedButton.textContent = 'Speed ' + speed + '×';
  } }, 'Speed 1×');
  panel.replaceChildren(
    el('div', { class: 'panel-head' }, el('div', {}, name, words), el('button', { class: 'icon-button', type: 'button', 'aria-label': 'End', onclick: () => stop() }, icon('M6 6l12 12M18 6 6 18'))),
    el('div', { class: 'track' }, range, marks.length ? ticks(marks) : null),
    el('div', { class: 'keys' }, playButton, calm ? null : speedButton));
  panel.hidden = false;
  app.arrange();
  apart();

  /** A name under the slider that would touch the next one is left out; its small mark stays. */
  function apart() {
    let edge = Infinity;
    for (const n of [...panel.querySelectorAll('.ticks span')].reverse()) {
      const r = n.getBoundingClientRect(), fits = r.right + 6 <= edge;
      n.style.color = fits ? '' : 'transparent';
      if (fits) edge = r.left;
    }
  }

  function button() {
    playButton.replaceChildren(icon(playing ? PAUSE : PLAY), playing ? 'Pause' : d >= path.length - 1 ? 'Again' : 'Go');
  }

  // ---- camera ----
  function draw(dt, ease) {
    away = false;
    const t = d / path.length, p = along(soft, t * soft.length);
    const a = along(far, t * far.length - camera.far), b = along(far, t * far.length + camera.far);
    const want = direction(a, b);
    if (bearing === null || !dt) bearing = want;
    else bearing += ((want - bearing + 540) % 360 - 180) * Math.min(1, dt * 1.2);
    const ground = map.queryTerrainElevation([p[0], p[1]]);
    if (ground !== null) height = height === null || !dt ? ground : height + (ground - height) * Math.min(1, dt * 1.5);
    const free = app.padding();
    low = low === null || !dt ? free.bottom : low + (free.bottom - low) * Math.min(1, dt * 1.5);      // the panel grows when its words need a second line: the map follows slowly
    const view = { center: [p[0], p[1]], zoom: camera.zoom, pitch: camera.pitch, bearing, elevation: height || 0, padding: { ...free, bottom: low } };
    if (ease && !calm) map.easeTo({ ...view, duration: ease, essential: false });
    else map.jumpTo(view);
    if (marker) marker(along(path, d));
    const now = describe(d, path.length);
    if (name.textContent !== now.title) name.textContent = now.title;
    words.textContent = now.words;
    range.value = Math.round(t * 1000);
    range.style.setProperty('--at', t * 100 + '%');
  }

  function tick(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    d = clamp(d + dt * camera.pace * speed, 0, path.length);
    draw(dt);
    if (d >= path.length) {
      pause();
      if (end) words.textContent = end;
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function play() {
    if (calm) {                                    // no moving picture: go on by one stretch at a time
      d = d >= path.length - 1 ? 0 : clamp(d + path.length / 24, 0, path.length);
      draw(0);
      button();
      return;
    }
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (d >= path.length - 1) d = 0;
    starting = false;
    playing = true;
    app.keepLit(true);
    button();
    map.setCenterClampedToGround(false);
    draw(0, 900);
    timer = setTimeout(() => {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }, 950);
  }

  function pause() {
    if (playing) app.keepLit(false);
    playing = starting = false;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    button();
  }

  function stop() {
    pause();
    map.off('dragstart', touched);
    map.off('rotatestart', touched);
    map.off('pitchstart', touched);
    map.off('zoomstart', touched);
    map.setCenterClampedToGround(true);
    panel.hidden = true;
    current = null;
    app.arrange();
    $('nav-fly').focus({ preventScroll: true });
    if (onStop) onStop();
  }

  const touched = e => {                           // a finger on the map takes over
    if (!e.originalEvent) return;
    away = true;
    if (playing) map.setCenterClampedToGround(true);
    pause();
  };
  map.on('dragstart', touched);
  map.on('rotatestart', touched);
  map.on('pitchstart', touched);
  map.on('zoomstart', touched);

  current = { stop, pause, redraw: () => { apart(); if (!playing && !away) draw(0); } };
  button();
  playButton.focus({ preventScroll: true });
  draw(0, 1600);
  if (!calm) timer = setTimeout(play, 1700);
}

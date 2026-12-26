// High water: raises the river in the 3D model and shows what it covers.
import { $, el, icon, number, still, ticks } from './dom.js';
import { colors, rgba } from './style.js';
import { isDark } from './look.js';

let on = false, map, app, data, feet = 0, timer = 0;

export const waterOpen = () => on;

export function openWater(m, a) {
  if (on) return;
  [map, app, data] = [m, a, a.data.flood];
  on = true;
  const top = data.top, panel = $('water');
  const title = el('h2', {}), words = el('p', {}), range = el('input', { type: 'range', min: 0, max: top, step: 0.5, value: 0, 'aria-label': 'Feet above the river level on this map', style: '--fill:var(--blue)',
    oninput: () => { clearInterval(timer); set(+range.value); } });
  const set = v => {
    feet = v;
    range.value = v;
    range.style.setProperty('--at', v / top * 100 + '%');
    title.textContent = v ? 'River ' + number(v, v % 1 ? 1 : 0) + ' ft higher than on this map' : 'River as on this map';
    words.textContent = say(v);
    paint(v);
  };
  panel.replaceChildren(
    el('div', { class: 'panel-head' }, el('div', {}, title, words), el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Close', onclick: closeWater }, icon('M6 6l12 12M18 6 6 18'))),
    el('div', { class: 'track' }, range, ticks(data.marks.map(t => ({ at: t.ft / top, words: t.tick })))),
    el('details', { class: 'more', ontoggle: () => app.fit() }, el('summary', {}, 'This is not a forecast'), el('p', { class: 'meta' }, data.caution)));
  panel.hidden = false;
  map.setLayoutProperty('flood', 'visibility', 'visible');
  app.arrange();
  range.focus({ preventScroll: true });
  const goal = data.first;
  if (still()) set(goal);
  else {                                           // let the water rise slowly the first time
    set(0);
    const begin = performance.now();
    timer = setInterval(() => {
      const k = Math.min(1, (performance.now() - begin) / 2800), e = k * k * (3 - 2 * k);
      set(Math.round(goal * e * 2) / 2);
      if (k >= 1) clearInterval(timer);
    }, 60);
  }
}

/** The mark that is reached or nearly reached at this height. */
function say(v) {
  const near = data.marks.filter(m => m.ft > 0 && v >= m.ft - 0.75);
  const m = near[near.length - 1];
  if (!m) return v ? data.below : data.zero;
  return Math.abs(v - m.ft) <= 0.75 ? m.words : m.over;
}

/** After a change between light and dark. */
export function repaintWater() { if (on) paint(feet); }

function paint(ft) {
  const m = ft * 0.3048, edge = 0.12, C = colors(isDark());
  const deep = rgba(C.floodDeep, 0.86), mid = rgba(C.floodMid, 0.8), thin = rgba(C.floodThin, 0.78), none = rgba(C.floodThin, 0);
  // the picture stores the height of the ground above the river, so ground lower than the raised level is under water
  const stops = m < 0.2 ? [0, none, 1, none]
    : [0, deep, ...(m > 4.5 ? [m - 4.2, deep, m - 1.8, mid] : [Math.max(0.05, m * 0.5), mid]), m - 0.05, thin, m + edge, none];
  map.setPaintProperty('flood', 'color-relief-color', ['interpolate', ['linear'], ['elevation'], ...stops]);
}

export function closeWater() {
  if (!on) return;
  on = false;
  clearInterval(timer);
  $('water').hidden = true;
  map.setLayoutProperty('flood', 'visibility', 'none');
  app.fit();
  $('nav-water').focus({ preventScroll: true });
}

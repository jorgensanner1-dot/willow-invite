// Small helpers for building the page. All words go in as text, never as markup.

export const $ = id => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'onclick' || k === 'oninput' || k === 'onchange' || k === 'ontoggle') n[k] = v;
    else if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  add(n, children);
  return n;
}

function add(n, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) add(n, c);
    else n.append(c);
  }
}

const SVG = 'http://www.w3.org/2000/svg';

export function svg(tag, props = {}, ...children) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) n.setAttribute(k, v);
  for (const c of children) if (c !== null && c !== undefined) n.append(c);
  return n;
}

export const icon = path => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const number = (v, digits = 0) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Room for a sheet beside the map: a large screen, or a phone held sideways. The same rule is in style.css. */
export const wide = () => matchMedia('(min-width: 760px), (min-width: 560px) and (max-height: 480px)').matches;

/** Miles written the way a trail sign does: 0.4 miles, 1 mile, 5.4 miles. */
export const miles = v => {
  const n = v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  return number(n, Number.isInteger(n) ? 0 : 1) + (n === 1 ? ' mile' : ' miles');
};

/** Small marks with words under a slider; the first and last stay inside the edges. */
export const ticks = list => el('div', { class: 'ticks', 'aria-hidden': 'true' },
  list.map(t => el('span', { class: t.at < 0.07 ? 'first' : t.at > 0.96 ? 'last' : null, style: 'left:' + t.at * 100 + '%' }, t.words)));

let noteTimer;
/** `button` is an action that the message offers: [words, function]. */
export function note(words, ms = 4200, button) {
  const n = $('note');
  n.replaceChildren(words, button ? el('button', { type: 'button', onclick: () => { n.hidden = true; button[1](); } }, button[0]) : '');
  n.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { n.hidden = true; }, ms);
}

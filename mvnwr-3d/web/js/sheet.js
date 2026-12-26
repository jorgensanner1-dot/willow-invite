// The sheet that slides up from the bottom (on a wide screen it stands at the left).
import { $, clamp, wide } from './dom.js';

const box = $('sheet'), head = box.querySelector('.sheet-head'), title = $('sheet-title'), body = $('sheet-body'), above = $('sheet-top'), back = $('sheet-back');
let pages = [];                                   // what "back" returns to
let level = 'half', onChange = () => {}, returnTo = null;

export const sheetOpen = () => !box.hidden;
export const sheetKey = () => (pages.length ? pages[pages.length - 1].key : '');
export const whenSheetChanges = f => { onChange = f; };

/** How much of the map the sheet covers, in pixels. */
export function covered() {
  if (box.hidden) return { bottom: $('dock').offsetHeight || 62, left: 0 };
  if (wide()) return { bottom: 0, left: box.offsetLeft + box.offsetWidth };
  return { bottom: Math.min(visible(), innerHeight * 0.62), left: 0 };
}

const full = () => box.offsetHeight;
const visible = () => (level === 'full' ? full() : level === 'low' ? Math.min(210, innerHeight * 0.36) : Math.round(innerHeight * 0.5));

function place() {
  const below = wide() ? 0 : Math.max(0, full() - visible());
  box.style.setProperty('--drop', below + 'px');
  body.style.setProperty('--below', below + 'px');  // room at the end of the text for the part of the sheet that is below the screen
}

/**
 * Show a page in the sheet. `page` has: title, build() that returns the content, and maybe key, level, onLeave,
 * and top() for what stays in place above the scrolling content.
 * With `fresh` the list of earlier pages is forgotten.
 */
export function show(page, { fresh = false } = {}) {
  const top = pages[pages.length - 1];
  if (top) {
    top.scroll = body.scrollTop;
    if (top.onLeave) top.onLeave();
  }
  if (fresh) pages = [];
  if (!(top && top.key && top.key === page.key && pages.pop())) { /* a new page goes on top of the old one */ }
  pages.push(page);
  if (box.hidden) returnTo = document.activeElement;
  render(page, page.level || 'half');
}

/** `again`: the page has been shown before, and "back" has returned to it. */
function render(page, to, again) {
  title.textContent = page.title;
  above.replaceChildren(...(page.top ? [page.top()] : []));
  body.replaceChildren(page.build());
  back.hidden = pages.length < 2;
  const opening = box.hidden;
  box.hidden = false;
  level = to;
  if (opening && !wide()) {                       // slide in from below
    box.classList.add('dragging');
    box.style.setProperty('--drop', full() + 'px');
    box.getBoundingClientRect();
    box.classList.remove('dragging');
  }
  place();
  body.scrollTop = page.scroll || 0;
  if (page.focus && !again) page.focus();
  else title.focus({ preventScroll: true });
  onChange();
}

export function goBack() {
  if (pages.length < 2) return close();
  const old = pages.pop();
  if (old.onLeave) old.onLeave();
  const page = pages[pages.length - 1];
  render(page, page.level || 'half', true);
  if (page.onReturn) page.onReturn();
}

export function close() {
  if (box.hidden) return;
  const top = pages[pages.length - 1];
  if (top && top.onLeave) top.onLeave();
  pages = [];
  box.hidden = true;
  onChange();
  if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
}

export function setLevel(to) {
  level = to;
  place();
  onChange();
}

back.onclick = goBack;
$('sheet-close').onclick = close;
addEventListener('resize', () => { if (!box.hidden) place(); });

// ---- dragging the sheet by its head ----
let drag = null;
head.addEventListener('pointerdown', e => {
  if (wide() || e.target.closest('button')) return;
  drag = { y: e.clientY, from: full() - visible(), last: e.clientY, time: e.timeStamp, speed: 0, moved: false };
  head.setPointerCapture(e.pointerId);
});
head.addEventListener('pointermove', e => {
  if (!drag) return;
  const dy = e.clientY - drag.y;
  if (Math.abs(dy) > 4) {
    drag.moved = true;
    box.classList.add('dragging');
  }
  drag.speed = 0.6 * (e.clientY - drag.last) / Math.max(1, e.timeStamp - drag.time) + 0.4 * drag.speed;
  drag.last = e.clientY;
  drag.time = e.timeStamp;
  box.style.setProperty('--drop', clamp(drag.from + dy, 0, full()) + 'px');
});
const drop = e => {
  if (!drag) return;
  const { moved, speed, from, y } = drag;
  drag = null;
  box.classList.remove('dragging');
  if (!moved) {                                   // a tap on the head opens it further, or back to half
    setLevel(level === 'full' ? 'half' : level === 'half' ? 'full' : 'half');
    return;
  }
  const shown = full() - clamp(from + e.clientY - y, 0, full()) - speed * 160;
  const low = Math.min(210, innerHeight * 0.36), half = innerHeight * 0.5;
  if (shown < low * 0.55) close();
  else if (shown < (low + half) / 2) setLevel('low');
  else if (shown < (half + full()) / 2) setLevel('half');
  else setLevel('full');
};
head.addEventListener('pointerup', drop);
head.addEventListener('pointercancel', drop);

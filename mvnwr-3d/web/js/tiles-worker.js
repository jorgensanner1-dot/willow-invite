// Runs beside the page. Fetches the packs of map tiles, takes single tiles out of them, and turns them into
// pictures the 3D map can use. Where a tile does not exist it is made from the nearest larger one, so the
// ground never has holes.
'use strict';

const SIZE = 512;
const SHADE = [92, 78, 60];                      // colour of the shaded side of the hills
const JOBS_AT_ONCE = 4;                          // pictures being made at the same time
const LOADS_AT_ONCE = 6;                         // packs being downloaded at the same time
const PACKS_KEPT = 30;
const SILENCE = 20000;                           // a download without a single new byte for this long is started again

const where = {};                                // theme -> Map('z/x/y' -> name of the pack)
const packs = new Map();                         // pack name -> Promise(Map(key -> tile as text)), least recently used first
const decoded = new Map();                       // small store of decoded larger tiles
const jobs = new Map();                          // id -> a tile that was asked for and not cancelled
const queue = [], line = [];                     // tiles whose pack is here; packs that wait for their turn
let base = '', running = 0, loading = 0, trouble = 0, missing = 0, shadeTable = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'start') {
    base = m.base;
    for (const [theme, rows] of Object.entries(m.index)) {
      const map = where[theme] = new Map();
      for (const [, zooms, mark] of rows) {
        const name = theme + '-' + mark;
        for (const [z, list] of Object.entries(zooms)) {
          for (const xy of list.split(' ')) map.set(z + '/' + xy.replace('_', '/'), name);
        }
      }
    }
    setShade(1);
  } else if (m.type === 'tile') {
    jobs.set(m.id, m);
    m.packs = m.theme === 'vec' ? new Set([where.vec.get(m.z + '/' + m.x + '/' + m.y)].filter(Boolean)) : sources(m.theme, m.z, m.x, m.y);
    Promise.all([...m.packs].map(name => pack(name))).then(() => { if (jobs.has(m.id)) { queue.push(m); next(); } }, e => done(m, { error: String(e && e.message || e) }));
  } else if (m.type === 'cancel') {
    jobs.delete(m.id);
    letGo();
  } else if (m.type === 'preload') {
    Promise.all(m.packs.map(name => pack(name, n => self.postMessage({ type: 'progress', bytes: n }))))
      .then(() => self.postMessage({ type: 'preloaded' }), e => self.postMessage({ type: 'preloaded', error: String(e) }));
  }
};

function done(job, answer) {
  if (!jobs.delete(job.id)) {
    if (answer.data && answer.data.close) answer.data.close();
    return;
  }
  const { data } = answer;
  self.postMessage({ type: 'tile', id: job.id, ...answer }, data instanceof ImageBitmap || data instanceof ArrayBuffer ? [data] : []);
}

function next() {
  while (running < JOBS_AT_ONCE && queue.length) {
    const job = queue.pop();                     // newest first: that is where the person is looking
    if (!jobs.has(job.id)) continue;
    running++;
    make(job.theme, job.z, job.x, job.y).then(data => done(job, { data }), e => done(job, { error: String(e && e.message || e) }))
      .finally(() => { running--; next(); });
  }
}

// ---------- packs ----------

const needed = name => [...jobs.values()].some(j => j.packs && j.packs.has(name));
const coming = new Map();                        // pack name -> the download that is on its way: { stop, onBytes }

/** When packs wait for their turn, a download that no tile needs any more gives up its place. */
function letGo() {
  if (!line.length) return;
  for (const [name, c] of coming) {
    if (c.onBytes || needed(name)) continue;
    coming.delete(name);
    packs.delete(name);                          // at once: a tile that needs it again from now on starts a new download
    c.gone = true;
    c.stop();
  }
}

function pack(name, onBytes) {
  let p = packs.get(name);
  if (p) {
    packs.delete(name);
    packs.set(name, p);
    return p;
  }
  p = new Promise((yes, no) => { line.push({ name, onBytes, yes, no }); });
  packs.set(name, p);
  p.then(() => {
    p.here = true;
    for (const [old, q] of packs) {
      if (packs.size <= PACKS_KEPT) break;
      if (q.here && q !== p) packs.delete(old);
    }
  }, () => { if (packs.get(name) === p) packs.delete(name); });      // try again next time
  letGo();
  startLoads();
  return p;
}

function startLoads() {
  while (loading < LOADS_AT_ONCE && line.length) {
    const { name, onBytes, yes, no } = line.pop();
    if (!onBytes && !needed(name)) {             // the person has moved on
      packs.delete(name);
      no(new Error('No longer needed'));
      continue;
    }
    loading++;
    const c = { onBytes, stop() {} };
    coming.set(name, c);
    load(name, onBytes, c).then(yes, no).finally(() => { loading--; if (coming.get(name) === c) coming.delete(name); startLoads(); });
  }
}

/** Without a connection it keeps trying, more and more slowly, and at once when the connection is back. */
async function load(name, onBytes, c) {
  for (let tries = 1; ; tries++) {
    let got = 0;
    try {
      const p = await download(name, n => { got += n; if (onBytes) onBytes(n); }, c);
      if (trouble) self.postMessage({ type: 'trouble', on: false });
      trouble = 0;
      return p;
    } catch (e) {
      if (onBytes) onBytes(-got);
      if (c.gone) throw new Error('No longer needed');
      const gone = e.answer < 500 && e.answer !== 429;                               // the file itself cannot be had
      if (gone && tries >= 3) {
        if (!missing++) self.postMessage({ type: 'trouble', on: true, gone: true });
        throw e;
      }
      if (tries === 2 && !gone && !trouble++) self.postMessage({ type: 'trouble', on: true });
      await new Promise(ok => {
        const go = () => { clearTimeout(timer); self.removeEventListener('online', go); ok(); };
        const timer = setTimeout(go, Math.min(12000, 600 * 2 ** (tries - 1)));
        self.addEventListener('online', go);
        c.stop = go;
      });
      if (c.gone) throw new Error('No longer needed');
    }
  }
}

async function download(name, onBytes, c) {
  const stop = new AbortController();
  c.stop = () => stop.abort();
  let timer = setTimeout(() => stop.abort(), SILENCE);
  try {
    const r = await fetch(base + 'tiles/' + name + '.json', { signal: stop.signal });
    if (!r.ok) throw Object.assign(new Error('answer ' + r.status + ' for ' + name), { answer: r.status });
    const reader = r.body.getReader(), dec = new TextDecoder();
    let text = '';
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), SILENCE);
      text += dec.decode(value, { stream: true });
      onBytes(value.length);
    }
    return new Map(JSON.parse(text));
  } finally {
    clearTimeout(timer);
  }
}

const VALUE = new Uint8Array(128);
'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~'.split('').forEach((c, i) => { VALUE[c.charCodeAt(0)] = i; });

/** A tile is written as text, five letters for every four bytes (base85, see build/pack.py). */
function bytes(text) {
  const n = text.length, short = (5 - n % 5) % 5, a = new Uint8Array(Math.ceil(n / 5) * 4);
  for (let i = 0, o = 0; i < n; i += 5, o += 4) {
    let v = 0;
    for (let k = 0; k < 5; k++) v = v * 85 + (i + k < n ? VALUE[text.charCodeAt(i + k)] : 84);
    a[o] = v / 16777216; a[o + 1] = v >>> 16; a[o + 2] = v >>> 8; a[o + 3] = v;
  }
  return short ? a.subarray(0, a.length - short) : a;
}

async function read(theme, key) {
  const name = where[theme] && where[theme].get(key);
  if (!name) return null;
  const s = (await pack(name)).get(key);
  return s ? bytes(s) : null;
}

/** The tile itself, or the nearest larger tile that covers it. The spring photos go on with the summer photos where they end. */
function nearest(theme, z, x, y) {
  for (let d = 0; z - d >= 0; d++) {
    const key = (z - d) + '/' + (x >> d) + '/' + (y >> d);
    if (where[theme] && where[theme].has(key)) return { theme, key, d };
  }
  return theme === 'spring' ? nearest('aerial', z, x, y) : null;
}

/** The larger tiles next to the one that this tile is cut from, on the sides where this tile touches its border. */
function beside(d, x, y) {
  const k = 2 ** d, X = x >> d, Y = y >> d, list = [];
  for (const j of [y % k ? 0 : -1, 0, (y + 1) % k ? 0 : 1]) {
    for (const i of [x % k ? 0 : -1, 0, (x + 1) % k ? 0 : 1]) if ((i || j) && !list.some(q => q.i === i && q.j === j)) list.push({ i, j, x: X + i, y: Y + j });
  }
  return list;
}

/** The names of all packs that are needed to make a tile. */
function sources(theme, z, x, y, names = new Set()) {
  const t = nearest(theme, z, x, y);
  if (!t) return names;
  names.add(where[t.theme].get(t.key));
  if (t.d && (theme === 'dem' || theme === 'rem')) for (const b of beside(t.d, x, y)) sources(theme, z - t.d, b.x, b.y, names);
  return names;
}

// ---------- pictures ----------

async function make(theme, z, x, y) {
  if (theme === 'vec') {
    const b = await read('vec', z + '/' + x + '/' + y);
    return b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer() : new ArrayBuffer(0);
  }
  if (theme === 'dem') return ground(z, x, y);
  if (theme === 'rem') return aboveRiver(z, x, y);
  if (theme === 'relief') return relief(z, x, y);
  return photo(theme, z, x, y);
}

const picture = (b, options) => createImageBitmap(new Blob([b]), options);

/** Keep the last few larger tiles, because several small ones are usually cut from the same one. */
async function kept(id, build) {
  let p = decoded.get(id);
  if (p) decoded.delete(id);
  else p = build();
  decoded.set(id, p);
  p.catch(() => decoded.delete(id));
  while (decoded.size > 40) {
    const k = decoded.keys().next().value, old = decoded.get(k);
    decoded.delete(k);
    old.then(v => v.close && setTimeout(() => v.close(), 4000), () => {});
  }
  return p;
}

/** Draw the part of a larger picture that this tile covers. */
async function cut(theme, key, d, x, y, how) {
  const im = await kept(theme + key, async () => picture(await read(theme, key), how));
  const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d', { willReadFrequently: theme === 'relief' });
  const n = SIZE / 2 ** d, k = 2 ** d;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'medium';
  g.drawImage(im, (x % k) * n, (y % k) * n, n, n, 0, 0, SIZE, SIZE);
  return c;
}

async function photo(theme, z, x, y) {
  const t = nearest(theme, z, x, y);
  if (!t) return blank([112, 120, 98, 255]);
  if (t.d === 0) return picture(await read(t.theme, t.key));
  return (await cut(t.theme, t.key, t.d, x, y)).transferToImageBitmap();
}

function setShade(strength) {
  shadeTable = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) shadeTable[i] = Math.min(235, i * strength);
}

/** The shading is stored as a grey picture; here it becomes see-through shadow that lies over the map colours. */
async function relief(z, x, y) {
  const t = nearest('relief', z, x, y);
  if (!t) return blank([SHADE[0], SHADE[1], SHADE[2], 15]);
  const c = await cut('relief', t.key, t.d, x, y);
  const im = c.getContext('2d').getImageData(0, 0, SIZE, SIZE), p = im.data;
  for (let i = 0; i < p.length; i += 4) {
    p[i + 3] = shadeTable[p[i]];
    p[i] = SHADE[0]; p[i + 1] = SHADE[1]; p[i + 2] = SHADE[2];
  }
  return createImageBitmap(im);
}

const EXACT = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

let changed = null;
/** Some browsers (Brave) change a few points on purpose whenever a page reads a canvas. In a picture of heights each of them would become a needle on the ground. */
function canvasIsChanged() {
  if (changed === null) {
    const n = 8, g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < n * n; i++) {
      g.fillStyle = `rgb(${i * 3},${i * 3 + 1},${i * 3 + 2})`;
      g.fillRect(i % n, Math.floor(i / n), 1, 1);
    }
    const p = g.getImageData(0, 0, n, n).data;
    changed = p.some((v, i) => i % 4 < 3 && v !== (i >> 2) * 3 + i % 4);
  }
  return changed;
}

/** The numbers in a picture, exactly as they are stored. */
async function pixels(theme, key) {
  const im = await picture(await read(theme, key), EXACT);
  try {
    if (canvasIsChanged() && self.VideoFrame) {
      const f = new VideoFrame(im, { timestamp: 0 }), order = f.format || '', p = new Uint8Array(SIZE * SIZE * 4);
      try {
        if (/^(RGB|BGR)/.test(order)) {
          await f.copyTo(p, { layout: [{ offset: 0, stride: SIZE * 4 }] });
          if (order[0] === 'B') for (let i = 0; i < p.length; i += 4) [p[i], p[i + 2]] = [p[i + 2], p[i]];
          return p;
        }
      } finally {
        f.close();
      }
    }
    const g = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, SIZE, SIZE).data;
  } finally {
    im.close();
  }
}

const HEIGHT = (p, i) => p[i] * 256 + p[i + 1] + p[i + 2] / 256;                 // quarter metres above 100 m
const TENTHS = (p, i) => p[i];                                                   // tenths of a metre above the river

/**
 * The numbers of one tile: from its own file, or worked out point by point from the nearest larger tile; null where there is none.
 * At the border of the larger tile the next point comes from the tile beside it, so that the ground has no steps there.
 */
async function numbers(theme, z, x, y, value) {
  const t = nearest(theme, z, x, y);
  if (!t) return null;
  return kept('n' + theme + z + '/' + x + '/' + y, async () => {
    const h = new Float32Array(SIZE * SIZE);
    if (t.d === 0) {
      const p = await pixels(theme, t.key);
      for (let i = 0; i < h.length; i++) h[i] = value(p, i * 4);
      return h;
    }
    const k = 2 ** t.d, n = SIZE / k, Z = z - t.d, W = SIZE + 2, a = new Float32Array(W * W);
    const own = await numbers(theme, Z, x >> t.d, y >> t.d, value);
    for (let r = 0; r < SIZE; r++) {                                              // the larger tile with one more point on every side
      a.set(own.subarray(r * SIZE, (r + 1) * SIZE), (r + 1) * W + 1);
      a[(r + 1) * W] = own[r * SIZE];
      a[(r + 2) * W - 1] = own[(r + 1) * SIZE - 1];
    }
    a.copyWithin(0, W, 2 * W);
    a.copyWithin((W - 1) * W, (W - 2) * W, (W - 1) * W);
    for (const { i, j, x: X, y: Y } of beside(t.d, x, y)) {
      const b = await numbers(theme, Z, X, Y, value);
      if (!b) continue;
      const c = i < 0 ? SIZE - 1 : 0, r = j < 0 ? SIZE - 1 : 0, C = i < 0 ? 0 : W - 1, R = j < 0 ? 0 : W - 1;
      if (i && j) a[R * W + C] = b[r * SIZE + c];
      else if (i) for (let m = 0; m < SIZE; m++) a[(m + 1) * W + C] = b[m * SIZE + c];
      else a.set(b.subarray(r * SIZE, (r + 1) * SIZE), R * W + 1);
    }
    const x0 = (x % k) * n, y0 = (y % k) * n;
    for (let j = 0, i = 0; j < SIZE; j++) {
      const v = y0 + (j + 0.5) / k + 0.5, r = Math.floor(v), fy = v - r;
      for (let c = 0; c < SIZE; c++, i++) {
        const u = x0 + (c + 0.5) / k + 0.5, q = Math.floor(u), fx = u - q, o = r * W + q;
        h[i] = (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fy) + (a[o + W] * (1 - fx) + a[o + W + 1] * fx) * fy;
      }
    }
    return h;
  });
}

/** Heights of the ground: metres = red * 64 + green / 4 + blue / 1024 + 100. */
async function ground(z, x, y) {
  const t = nearest('dem', z, x, y);
  if (!t) return blank([2, 88, 0, 255]);         // 250 m, about the level of the prairie
  if (t.d === 0) return picture(await read('dem', t.key), EXACT);
  const h = await numbers('dem', z, x, y, HEIGHT), im = new ImageData(SIZE, SIZE), p = im.data;
  for (let i = 0, o = 0; i < h.length; i++, o += 4) {
    const q = Math.round(h[i] * 256);
    p[o] = q >> 16; p[o + 1] = q >> 8 & 255; p[o + 2] = q & 255; p[o + 3] = 255;
  }
  return createImageBitmap(im, EXACT);
}

/** Height above the river, tenths of a metre; places far above the river have no tile. */
async function aboveRiver(z, x, y) {
  const t = nearest('rem', z, x, y);
  if (!t || t.d > 6) return blank([255, 0, 0, 255]);
  const h = await numbers('rem', z, x, y, TENTHS), im = new ImageData(SIZE, SIZE), p = im.data;
  for (let i = 0, o = 0; i < h.length; i++, o += 4) { p[o] = Math.round(h[i]); p[o + 3] = 255; }
  return createImageBitmap(im, EXACT);
}

function blank(rgba) {
  const im = new ImageData(SIZE, SIZE);
  for (let i = 0; i < im.data.length; i += 4) im.data.set(rgba, i);
  return createImageBitmap(im, EXACT);
}

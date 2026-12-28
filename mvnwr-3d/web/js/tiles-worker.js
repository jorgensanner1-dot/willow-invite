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

const LINES = new Set(['vec', 'land', 'own']);    // tiles of lines and areas; all others are pictures

const where = {};                                // theme -> Map('z/x/y' -> name of the pack)
const together = {};                             // theme -> how many levels up the tile lies whose finer tiles are deflated together (0: each on its own)
const opened = new Map();                        // the last few such groups, unpacked
const squares = {};                              // theme -> [{ from, to, deep, packs: Map('Z/X/Y' -> name) }]: a pack has all tiles of the zoom levels from-to inside one square
const packs = new Map();                         // pack name -> Promise(Map(key -> tile as text)), least recently used first
const decoded = new Map();                       // small store of decoded larger tiles
const jobs = new Map();                          // id -> a tile that was asked for and not cancelled
const queue = [], line = [];                     // tiles whose pack is here; packs that wait for their turn
let base = '', running = 0, loading = 0, trouble = 0, missing = 0, shadeTable = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'start') {
    base = m.base;
    for (const [theme, rows] of Object.entries(m.index)) {
      if (rows.blocks) {
        const groups = new Map();
        for (const [, from, to, Z, X, Y, mark] of rows.blocks) {
          if (!groups.has(from)) groups.set(from, { from, to, deep: 0, packs: new Map() });
          const g = groups.get(from);
          g.deep = Math.max(g.deep, Z);
          g.packs.set(Z + '/' + X + '/' + Y, theme + '-' + mark);
        }
        squares[theme] = [...groups.values()];
        together[theme] = rows.group || 0;
        continue;
      }
      const map = where[theme] = new Map();
      for (const [, zooms, mark] of rows) {
        const name = theme + '-' + mark;
        for (const [z, list] of Object.entries(zooms)) {
          for (const xy of list.split(' ')) map.set(z + '/' + xy.replace('_', '/'), name);
        }
      }
    }
    setShade(1);
  } else if (m.type === 'tile' && m.theme.startsWith('live-')) {
    jobs.set(m.id, m);
    online.push(m);
    askOnline();
  } else if (m.type === 'tile') {
    jobs.set(m.id, m);
    m.packs = LINES.has(m.theme) ? new Set(parts(m.theme, m.z, m.x, m.y).map(t => home(m.theme, ...t)).filter(Boolean)) : sources(m.theme, m.z, m.x, m.y);
    Promise.all([...m.packs].map(name => pack(name))).then(() => { if (jobs.has(m.id)) { queue.push(m); next(); } }, e => done(m, { error: String(e && e.message || e) }));
  } else if (m.type === 'cancel') {
    const job = jobs.get(m.id);
    if (job && job.stop) job.stop.abort();
    jobs.delete(m.id);
    letGo();
  } else if (m.type === 'heat') {
    takePhotos(m.photos);
    self.postMessage({ type: 'heat' });
  } else if (m.type === 'glow') {
    view = m.view;
  } else if (m.type === 'heights') {
    heights(m.at).then(h => self.postMessage({ type: 'heights', id: m.id, h }, [h.buffer]), e => self.postMessage({ type: 'heights', id: m.id, error: String(e && e.message || e) }));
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

/** The name of the pack that holds this tile, or would hold it. */
function home(theme, z, x, y) {
  if (where[theme]) return where[theme].get(z + '/' + x + '/' + y);
  for (const g of squares[theme] || []) {
    if (z < g.from || z > g.to) continue;
    for (let Z = 0; Z <= Math.min(z, g.deep); Z++) {
      const name = g.packs.get(Z + '/' + (x >> z - Z) + '/' + (y >> z - Z));
      if (name) return name;
    }
  }
  return undefined;
}

/** The stored tiles that a tile of lines is made from: itself, or its four finer ones where its own zoom level is left out to save room. */
const parts = (theme, z, x, y) => (squares[theme] && !squares[theme].some(g => z >= g.from && z <= g.to) ? [0, 1, 2, 3].map(i => [z + 1, 2 * x + (i & 1), 2 * y + (i >> 1)]) : [[z, x, y]]);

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
  if (LINES.has(theme)) {
    const from = await Promise.all(parts(theme, z, x, y).map(t => lines(theme, ...t)));
    return from.length > 1 ? join(from) : from[0] || new ArrayBuffer(0);
  }
  if (theme === 'dem') return ground(z, x, y);
  if (theme === 'rem') return aboveRiver(z, x, y);
  if (theme === 'relief') return relief(z, x, y);
  if (theme === 'heat') return heat(z, x, y);
  return photo(theme, z, x, y);
}

const inflate = s => new Response(new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();

/** One stored tile of lines, unpacked, or null. */
async function lines(theme, z, x, y) {
  const name = home(theme, z, x, y), g = together[theme] || 0, key = z + '/' + (x >> g) + '/' + (y >> g);
  if (!name) return null;
  const s = (await pack(name)).get(key);
  if (!s) return null;
  if (!g) return inflate(s);
  const id = theme + key, b = opened.get(id) || inflate(s);
  opened.delete(id);
  opened.set(id, b);
  b.catch(() => opened.delete(id));
  while (opened.size > 24) opened.delete(opened.keys().next().value);
  const all = await b, v = new DataView(all), n = v.getUint32(0, true);               // the number of tiles, then x, y and length of each, then the tiles
  let at = 4 + 12 * n;
  for (let i = 0; i < n; i++) {
    const o = 4 + 12 * i, long = v.getUint32(o + 8, true);
    if (v.getUint32(o, true) === x && v.getUint32(o + 4, true) === y) return all.slice(at, at + long);
    at += long;
  }
  return null;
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
  if (squares.land && (!t || z < 8 || (t.d > 1 && z - t.d < 13))) return blank([0, 0, 0, 0]);      // all of Minnesota is drawn, but only the refuge has photos: beyond them the drawn map shows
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

/** Metres above sea level at a list of points [longitude, latitude, ...]; NaN outside the ground model. */
async function heights(at) {
  const out = new Float32Array(at.length / 2).fill(NaN), tiles = new Map(), Z = 14, n = 2 ** Z;
  for (let i = 0; i < out.length; i++) {
    const s = Math.sin(at[2 * i + 1] * Math.PI / 180), u = (at[2 * i] + 180) / 360 * n, v = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    const key = Math.floor(u) + '/' + Math.floor(v);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push([i, (u % 1) * SIZE - 0.5, (v % 1) * SIZE - 0.5]);
  }
  for (const [key, list] of tiles) {
    const [x, y] = key.split('/').map(Number), t = nearest('dem', Z, x, y);
    if (!t || t.d > 4) continue;
    await Promise.all([...sources('dem', Z, x, y)].map(name => pack(name, () => {})));      // with a listener: wanted, although no tile of the map needs it
    const h = await numbers('dem', Z, x, y, HEIGHT);
    for (const [i, a, b] of list) {
      const c = Math.min(SIZE - 2, Math.max(0, Math.floor(a))), r = Math.min(SIZE - 2, Math.max(0, Math.floor(b))), fx = Math.min(1, Math.max(0, a - c)), fy = Math.min(1, Math.max(0, b - r)), o = r * SIZE + c;
      out[i] = ((h[o] * (1 - fx) + h[o + 1] * fx) * (1 - fy) + (h[o + SIZE] * (1 - fx) + h[o + SIZE + 1] * fx) * fy) / 4 + 100;
    }
  }
  return out;
}

// ---------- maps from the internet: only in the Android app, which fetches them (see OnlineMaps.java) ----------

const online = [];                               // tiles that wait for their turn
let asking = 0, shapes = null;

function askOnline() {
  while (asking < 6 && online.length) {
    const m = online.pop();
    if (!jobs.has(m.id)) continue;
    asking++;
    m.stop = new AbortController();
    live(m).then(data => done(m, { data }), () => done(m, { error: 'no piece of the map' })).finally(() => { asking--; askOnline(); });
  }
}
/** Without an answer from the server a coarser piece from an earlier view takes the place, or nothing: then the drawn map below shows. The page asks for the piece again later. */
async function live({ theme, z, x, y, stop: { signal } }) {
  const what = theme.slice(5), say = (answer, bare = false) => self.postMessage({ type: 'online', answer, theme, z, x, y, bare });
  let answer = 0;
  try {
    const im = await piece(what, z, x, y, signal);
    say(200);
    return im;
  } catch (e) {
    if (signal.aborted) throw e;
    if (e.answer === 404) { say(200, true); return blank([0, 0, 0, 0]); }            // the map has nothing at this place
    answer = e.answer || 0;
  }
  for (let k = 1; k < 6 && z - k > 4; k++) {
    const im = await piece(what, z - k, x >> k, y >> k, signal, true).catch(() => null);
    if (!im) continue;
    const S = im.width, part = S / 2 ** k, c = new OffscreenCanvas(S, S), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, (x - (x >> k << k)) * part, (y - (y >> k << k)) * part, part, part, 0, 0, S, S);
    im.close();
    say(answer);
    return c.transferToImageBitmap();
  }
  say(answer, true);
  return blank([0, 0, 0, 0]);
}
/** One piece of a map; with `kept` only if it is on the phone already. */
const piece = (what, z, x, y, signal, kept) => (what === 'sharpest' || what === 'newest' ? publicPhoto(what[0], z, x, y, signal, kept)
  : what === 'microsoft' ? microsoft(z, x, y, signal, kept) : fromServer(what + '/' + z + '/' + x + '/' + y + '?', signal, kept));
const visit = Math.floor(Math.random() * 1e6), givenUp = [];
let question = 0;
/** Each question has a number, so that the app can break off the ones that the map does not need any more. */
async function fromServer(what, signal, kept) {
  const n = visit + '-' + ++question, stop = () => {
    if (givenUp.push(n) === 1) setTimeout(() => { fetch(new URL('/online/stop?n=' + givenUp.splice(0).join(','), base)).catch(() => {}); }, 30);
  };
  if (!kept) signal.addEventListener('abort', stop, { once: true });
  try {
    const r = await fetch(new URL('/online/' + what + (kept ? '&kept=1' : '&n=' + n), base), { signal });
    if (!r.ok) throw Object.assign(new Error('answer ' + r.status), { answer: r.status });
    return await createImageBitmap(await r.blob());
  } finally { signal.removeEventListener('abort', stop); }
}

let small = false;                               // Microsoft gives only pictures of 256 points
/** Microsoft's square with 512 points. If there are only smaller ones, four from the next zoom level make one. */
async function microsoft(z, x, y, signal, kept) {
  if (kept) return null;                         // Microsoft does not allow to keep its pictures
  const ask = (a, b, c, size) => fromServer('microsoft/' + a + '/' + b + '/' + c + '?size=' + size, signal);
  if (!small) {
    const im = await ask(z, x, y, 512).catch(e => { if (e.answer !== 404) throw e; });
    if (im && im.width > 256) return im;
    small = true;
  }
  if (z > 18) return ask(z, x, y, 256);
  const four = await Promise.all([0, 1, 2, 3].map(i => ask(z + 1, 2 * x + i % 2, 2 * y + (i >> 1), 256))), c = new OffscreenCanvas(512, 512), g = c.getContext('2d');
  four.forEach((im, i) => { g.drawImage(im, i % 2 * 256, (i >> 1) * 256, 256, 256); im.close(); });
  return c.transferToImageBitmap();
}

/** Longitude and latitude in metres of UTM zone 15, the grid of the state's photo server (Krueger's series, exact to a millimetre here). */
function utm(lon, lat) {
  const f = 1 / 298.257222101, n = f / (2 - f), A = 6378137 / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), rad = Math.PI / 180;
  const a = [0, n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], s = Math.sin(lat * rad), k = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(s) - k * Math.atanh(k * s)), l = (lon + 93) * rad, xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  for (let j = 1; j < 4; j++) { E += a[j] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += a[j] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + 0.9996 * A * E, 0.9996 * A * N];
}
const within = (p, rings) => { let hit = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > p[1]) !== (r[j + 1] > p[1]) && p[0] < (r[j] - r[i]) * (p[1] - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit; return hit; };

/**
 * A square from the public photos, `use` s for the sharpest or n for the newest at each place: the counties' own ones close to the ground, else that of the whole state.
 * The server only knows the UTM grid, so each photo is turned into place here, and cut at the border of the area that it was made for.
 */
const gone = new Set();                         // photos that the server does not have any more: the next coarser one shows
async function publicPhoto(use, z, x, y, signal, kept) {
  shapes = shapes || fetch(base + 'photos.json').then(r => r.json());
  const all = await shapes, n = 2 ** z, at = (u, v) => utm((x + u) / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + v) / n))) * 180 / Math.PI);
  const cells = z < 9 ? 16 : z < 11 ? 8 : z < 13 ? 2 : 1, edge = [];
  for (let i = 0; i <= 4; i++) edge.push(at(i / 4, 0), at(i / 4, 1), at(0, i / 4), at(1, i / 4));
  const X = edge.map(p => p[0]), Y = edge.map(p => p[1]), box = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], ground = Math.hypot(at(1, 0)[0] - at(0, 0)[0], at(1, 0)[1] - at(0, 0)[1]);
  const far = a => a.box[0] > box[2] || a.box[2] < box[0] || a.box[1] > box[3] || a.box[3] < box[1], mid = at(0.5, 0.5);
  /** Does a border line run through this square? */
  const cut = rings => rings.some(r => {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const x1 = r[j], y1 = r[j + 1], x2 = r[i], y2 = r[i + 1];
      if ((x1 < box[0] && x2 < box[0]) || (x1 > box[2] && x2 > box[2]) || (y1 < box[1] && y2 < box[1]) || (y1 > box[3] && y2 > box[3])) continue;
      const side = (px, py) => (x2 - x1) * (py - y1) > (y2 - y1) * (px - x1), s = side(box[0], box[1]);
      if (side(box[2], box[1]) !== s || side(box[0], box[3]) !== s || side(box[2], box[3]) !== s) return true;
    }
    return false;
  });
  let take = [];
  for (const a of all) {                                                            // from the whole state to the single county
    if (!a.use.includes(use) || gone.has(a.layer) || (z < 13 && a.from > 0) || far(a)) continue;
    const over = a.under && z > 12 && !gone.size && a.under[use];
    if (over && within(mid, over) && !cut(over)) { take = []; continue; }            // the next ones cover everything together
    const inside = within(mid, a.rings), whole = inside && !cut(a.rings);
    if (!inside && !cut(a.rings)) continue;
    if (whole) take = [];                                                            // it covers everything before it
    take.push({ a, whole });
  }
  if (!take.length) throw Object.assign(new Error('no photo here'), { answer: 404 });
  const finest = Math.min(...take.map(u => u.a.metres)), S = Math.max(256, Math.min(1024, Math.ceil(ground / finest)));
  const pictures = await Promise.all(take.map(async ({ a }) => {
    const r = Math.max(a.metres, ground / S), w = Math.min(2048, Math.ceil((box[2] - box[0]) / r)), h = Math.min(2048, Math.ceil((box[3] - box[1]) / r));
    try {
      return await fromServer('photo?l=' + a.layer + '&b=' + box.map(v => v.toFixed(2)).join(',') + '&w=' + w + '&h=' + h, signal, kept);
    } catch (e) {
      if (kept || e.answer !== 404) throw e;
      gone.add(a.layer);
    }
  }));
  if (pictures.includes(undefined)) {
    for (const im of pictures) if (im) im.close();
    return publicPhoto(use, z, x, y, signal, kept);
  }
  const c = new OffscreenCanvas(S, S), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  take.forEach(({ a, whole }, k) => {
    const im = pictures[k], px = p => [(p[0] - box[0]) / (box[2] - box[0]) * im.width, (box[3] - p[1]) / (box[3] - box[1]) * im.height];
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const u = i / cells, v = j / cells, d = 1 / cells, p0 = px(at(u, v)), p1 = px(at(u + d, v)), p2 = px(at(u, v + d));
      const ax = p1[0] - p0[0], ay = p1[1] - p0[1], bx = p2[0] - p0[0], by = p2[1] - p0[1], det = ax * by - bx * ay, D = d * S;
      const m = [D * by / det, -D * ay / det, -D * bx / det, D * ax / det], e = u * S - m[0] * p0[0] - m[2] * p0[1], f = v * S - m[1] * p0[0] - m[3] * p0[1];
      g.save();
      if (cells > 1) { g.beginPath(); g.rect(u * S - 0.5, v * S - 0.5, D + 1, D + 1); g.clip(); }
      if (!whole) {
        g.beginPath();
        for (const r of a.rings) {
          for (let q = 0; q < r.length; q += 2) { const p = px([r[q], r[q + 1]]), cx = m[0] * p[0] + m[2] * p[1] + e, cy = m[1] * p[0] + m[3] * p[1] + f; if (q) g.lineTo(cx, cy); else g.moveTo(cx, cy); }
          g.closePath();
        }
        g.clip('evenodd');
      }
      g.setTransform(m[0], m[1], m[2], m[3], e, f);
      g.drawImage(im, 0, 0);
      g.restore();
    }
    im.close();
  });
  return c.transferToImageBitmap();
}

// ---------- a tile of lines from its four finer ones ----------

const EDGED = new Set(['water', 'parks', 'hunting', 'unit-edge']);      // areas with a line around them
const BIG = 15000;                                // a house needs about 7,000 square feet to be seen one level farther out; in steps of the grid below, where one step is 8 inches

/** Reads the fields of a protocol buffer: f(number, value, or beginning and end). */
function fields(b, i, end, f) {
  const num = () => { let v = 0, m = 1, c; do { c = b[i++]; v += (c & 127) * m; m *= 128; } while (c > 127); return v; };
  while (i < end) {
    const k = num(), w = k & 7;
    if (w === 2) { const l = num(); f(k >>> 3, i, i + l); i += l; } else if (w === 0) f(k >>> 3, num()); else i += w === 1 ? 8 : 4;
  }
}

const JOINED = [Uint8Array.from([106]), Uint8Array.from([40, 1])];                 // the key "j" and the value 1: the edge of this area is not a shore, see style.js
const num7 = x => { const o = []; while (x > 127) { o.push(x & 127 | 128); x = Math.floor(x / 128); } o.push(x); return o; };
const bytesOf = list => { let n = 0; for (const x of list) n += x < 128 ? 1 : x < 16384 ? 2 : x < 2097152 ? 3 : x < 268435456 ? 4 : 5; return n; };
/** The rings of an area as lists of x, y, x, y, … */
function rings(num, more, un, times) {
  const all = [];
  let x = 0, y = 0, ring = null;
  while (more()) {
    const c = num();
    if ((c & 7) === 7) continue;
    if ((c & 7) === 1) all.push(ring = []);
    for (let n = c >>> 3; n; n--) ring.push(x += un(num()) * times, y += un(num()) * times);
  }
  return all;
}
/** The lines of a shore without the straight pieces along the edge of a tile, where a lake was only cut. */
function shoreOf(list, closed, E) {
  const edge = v => v <= 0 || v >= E, out = [];
  for (const r of list) {
    let part = [];
    const n = r.length;
    for (let j = 0; j < n + (closed ? 2 : 0); j += 2) {
      const x = r[j % n], y = r[(j + 1) % n], p = part.length;
      if (p && ((x === part[p - 2] && edge(x)) || (y === part[p - 1] && edge(y)))) { if (p > 2) out.push(part); part = []; }
      part.push(x, y);
    }
    if (part.length > 2) out.push(part);
  }
  return out;
}
function turn(r) {
  let sum = 0;
  for (let j = 0, l = r.length; j < l; j += 2) sum += r[j] * r[(j + 3) % l] - r[(j + 2) % l] * r[j + 1];
  return sum;
}
function room(r) {
  let w = Infinity, e = -Infinity, n = Infinity, s = -Infinity;
  for (let j = 0; j < r.length; j += 2) { w = Math.min(w, r[j]); e = Math.max(e, r[j]); n = Math.min(n, r[j + 1]); s = Math.max(s, r[j + 1]); }
  return (e - w) * (s - n);
}
/** Writes lines or rings as commands and steps; the first step starts from (px, py). */
function write(out, list, px, py, zig, close) {
  for (const r of list) {
    out.push(9, zig(r[0] - px), zig(r[1] - py), (r.length / 2 - 1) * 8 + 2);
    for (let j = 2; j < r.length; j += 2) out.push(zig(r[j] - r[j - 2]), zig(r[j + 1] - r[j - 1]));
    px = r[r.length - 2]; py = r[r.length - 1];
    if (close) out.push(15);
  }
}

/** The four tiles lie side by side in a grid twice as fine, so that only the first point of every shape has to be moved. */
function join(four) {
  const layers = new Map(), text = new TextDecoder(), letters = b => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };
  const E = 8192;                                  // the grid of one of the four; coarser ones are brought to it
  four.forEach((buffer, q) => {
    if (!buffer) return;
    const b = new Uint8Array(buffer), ox = (q & 1) * E, oy = (q >> 1) * E;
    fields(b, 0, b.length, (n, s, e) => {
      if (n !== 3) return;
      let name = '', grid = 4096;
      const keys = [], vals = [], shapes = [];
      fields(b, s, e, (n, s, e) => { if (n === 1) name = text.decode(b.subarray(s, e)); else if (n === 5) grid = s; else if (n === 3) keys.push([s, e]); else if (n === 4) vals.push([s, e]); else if (n === 2) shapes.push([s, e]); });
      if (!layers.has(name)) layers.set(name, { keys: new Map(), vals: new Map(), out: [], size: 0 });
      const L = layers.get(name), index = (map, at, own) => { const part = own || b.subarray(at[0], at[1]), id = letters(part); if (!map.has(id)) map.set(id, [map.size, part]); return map.get(id)[0]; };
      const k = keys.map(x => index(L.keys, x)), v = vals.map(x => index(L.vals, x)), times = E / grid;
      for (const [s, e] of shapes) {
        let type = 0, tags = [], g = null;
        fields(b, s, e, (n, s, e) => { if (n === 3) type = s; else if (n === 2) tags = [s, e]; else if (n === 4) g = [s, e]; });
        if (!g) continue;
        const o = [], put = x => { while (x > 127) { o.push(x & 127 | 128); x = Math.floor(x / 128); } o.push(x); };
        const t = [];
        if (tags.length) { let i = tags[0], odd = false; while (i < tags[1]) { let x = 0, m = 1, c; do { c = b[i++]; x += (c & 127) * m; m *= 128; } while (c > 127); t.push(odd ? v[x] : k[x]); odd = !odd; } }
        // the shape: commands and steps; the steps grow with the grid, the first one is also moved to its quarter
        const shape = [];
        let i = g[0], first = true;
        const num = () => { let x = 0, m = 1, c; do { c = b[i++]; x += (c & 127) * m; m *= 128; } while (c > 127); return x; }, un = x => (x & 1 ? -(x + 1) / 2 : x / 2), zig = x => (x < 0 ? -2 * x - 1 : 2 * x);
        const lines = (type === 3 && name === 'buildings') || EDGED.has(name) ? rings(num, () => i < g[1], un, times).filter(r => r.length > (type === 3 ? 5 : 3)) : null;
        if (name === 'buildings' && lines) {                                        // only the large ones
          let keep = false;
          const some = lines.filter(r => (turn(r) > 0 ? keep = room(r) > BIG : keep));      // a ring the other way round is a courtyard of the house before it
          if (!some.length) continue;
          write(shape, some, -ox, -oy, zig, true);
        } else if (lines && type === 2) {                                           // a shore in a tile where the two maps meet, see build/state/border.py
          const shore = shoreOf(lines, false, E);
          if (!shore.length) continue;
          write(shape, shore, -ox, -oy, zig, false);
        } else if (lines) {                                                         // lakes, rivers and lands: their edges become lines of their own, without the straight edges where the four tiles were cut
          write(shape, lines, -ox, -oy, zig, true);
          const j = index(L.keys, null, JOINED[0]), marked = t.some((v, n) => n % 2 === 0 && v === j), shore = marked ? [] : shoreOf(lines, true, E);      // marked: its shore is in the tile already
          if (shore.length) {
            const o = [], line = [], tags = t.length ? [18, ...num7(bytesOf(t)), ...t.flatMap(num7)] : [];
            write(line, shore, -ox, -oy, zig, false);
            const inner = tags.length + 2 + 1 + num7(bytesOf(line)).length + bytesOf(line);
            o.push(18, ...num7(inner), ...tags, 24, 2, 34, ...num7(bytesOf(line)));
            for (const v of line) o.push(...num7(v));
            L.out.push(Uint8Array.from(o));
          }
          if (!marked) t.push(j, index(L.vals, null, JOINED[1]));
        }
        while (i < g[1]) {
          const c = num();
          shape.push(c);
          if ((c & 7) === 7) continue;
          for (let n = c >>> 3; n; n--) {
            let dx = un(num()) * times, dy = un(num()) * times;
            if (first) { dx += ox; dy += oy; first = false; }
            shape.push(zig(dx), zig(dy));
          }
        }
        const a = bytesOf(t), d = bytesOf(shape), inner = (t.length ? 1 + bytesOf([a]) + a : 0) + 2 + 1 + bytesOf([d]) + d;
        put(18); put(inner);
        if (t.length) { put(18); put(a); t.forEach(put); }
        o.push(24, type); put(34); put(d); shape.forEach(put);
        L.out.push(Uint8Array.from(o));
      }
    });
  });
  const all = [], field = (n, b) => [Uint8Array.from([n << 3 | 2, ...num7(b.length)]), b];
  let size = 0;
  for (const [name, L] of layers) {
    if (!L.out.length) continue;
    const body = [...field(1, new TextEncoder().encode(name)), ...L.out];
    for (const [, part] of L.keys.values()) body.push(...field(3, part));
    for (const [, part] of L.vals.values()) body.push(...field(4, part));
    body.push(Uint8Array.from([40, ...num7(2 * E), 120, 2]));
    const n = body.reduce((s, b) => s + b.length, 0), head = Uint8Array.from([26, ...num7(n)]);
    all.push(head, ...body);
    size += head.length + n;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const b of all) { out.set(b, at); at += b.length; }
  return out.buffer;
}

// ---------- heat map of the person's own photos ----------

const CELLS = 4096;                              // the photos are sorted into the squares of zoom level 12
let view = 0;                                    // the zoom level of the whole map: in a tilted view the far tiles are coarser than the near ones, and the glow must not change from one to the next
let photos = null;                               // { n, x, y (0 to 1 over the whole world), first: square -> [from, to], top: zoom -> highest density }

function takePhotos(at) {
  const n = at.length / 2;
  if (!n) {
    photos = null;
    return;
  }
  const X = new Float64Array(n), Y = new Float64Array(n), key = new Uint32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.min(0.9999, Math.max(-0.9999, Math.sin(at[2 * i + 1] * Math.PI / 180)));
    X[i] = (at[2 * i] + 180) / 360;
    Y[i] = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
    key[i] = Math.min(CELLS - 1, Math.floor(Y[i] * CELLS)) * CELLS + Math.min(CELLS - 1, Math.floor(X[i] * CELLS));
    order[i] = i;
  }
  order.sort((a, b) => key[a] - key[b]);
  const x = new Float64Array(n), y = new Float64Array(n), first = new Map();
  for (let i = 0; i < n; i++) {
    const k = key[order[i]], f = first.get(k);
    x[i] = X[order[i]];
    y[i] = Y[order[i]];
    if (f) f[1] = i + 1;
    else first.set(k, [i, i + 1]);
  }
  photos = { n, x, y, first, top: new Map() };
}

const metresPerPoint = (z, y) => 40075017 / Math.cosh(Math.PI * (1 - 2 * y)) / (SIZE * 2 ** z);

/** How many metres the glow of one photo reaches: 8 points of the screen, but at least the 6 metres by which a phone can be wrong. */
const spread = y => Math.max(6, 8 * metresPerPoint(view, y));

/** The highest density anywhere: everything is coloured in relation to it, so that the colours mean the same in every tile. */
function highest() {
  let top = photos.top.get(view);
  if (top) return top;
  const count = new Map();
  top = 1;
  for (let i = 0; i < photos.n; i++) {
    const y = photos.y[i], k = SIZE * 2 ** view * metresPerPoint(view, y) / (1.4 * spread(y)), id = Math.floor(photos.x[i] * k) * 134217728 + Math.floor(y * k), c = (count.get(id) || 0) + 1;
    count.set(id, c);
    if (c > top) top = c;
  }
  photos.top.set(view, top);
  return top;
}

// from few photos (violet) to many (light yellow); the last number says how much of the map below it covers
const RAMP = [[0, 96, 44, 190, 0], [0.03, 96, 44, 190, 0.3], [0.1, 112, 40, 196, 0.62], [0.28, 178, 38, 166, 0.76], [0.48, 228, 66, 108, 0.83], [0.68, 248, 126, 58, 0.88], [0.86, 254, 190, 58, 0.92], [1, 255, 247, 176, 0.95]];
let ramp = null;
function colours() {
  if (ramp) return ramp;
  ramp = new Uint8ClampedArray(1024 * 4);
  for (let i = 0, k = 0; i < 1024; i++) {
    const t = i / 1023;
    while (k < RAMP.length - 2 && t > RAMP[k + 1][0]) k++;
    const a = RAMP[k], b = RAMP[k + 1], f = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 4; c++) ramp[i * 4 + c] = (a[c + 1] + (b[c + 1] - a[c + 1]) * f) * (c === 3 ? 255 : 1);
  }
  return ramp;
}

const nothing = () => createImageBitmap(new ImageData(2, 2));                        // see-through

function heat(z, x, y) {
  if (!photos || !view) return nothing();
  const k = 2 ** z, middle = (y + 0.5) / k, sigma = spread(middle) / metresPerPoint(z, middle), step = Math.max(1, sigma / 3.4), s = sigma / step;      // counted on a coarser grid, which the blur hides
  const top = highest(), reach = Math.ceil(s * Math.sqrt(2 * Math.log(12 * top))), M = reach + 2;                 // as far as the glow of the densest spot can be seen, so that it is round and not cut off
  const G = Math.ceil(SIZE / step) + 1, W = G + 2 * M, edge = (M * step + 2) / SIZE, a = new Float32Array(W * W), near = [];
  const X0 = (x - edge) / k, X1 = (x + 1 + edge) / k, Y0 = (y - edge) / k, Y1 = (y + 1 + edge) / k;
  let found = 0;
  const put = (from, to) => {
    for (let i = from; i < to; i++) {
      const px = photos.x[i], py = photos.y[i];
      if (px < X0 || px >= X1 || py < Y0 || py >= Y1) continue;
      const u = (px * k - x) * SIZE / step + M, v = (py * k - y) * SIZE / step + M, c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r;
      if (c < 0 || r < 0 || c > W - 2 || r > W - 2) continue;
      const o = r * W + c;
      a[o] += (1 - fx) * (1 - fy);
      a[o + 1] += fx * (1 - fy);
      a[o + W] += (1 - fx) * fy;
      a[o + W + 1] += fx * fy;
      found++;
      if (view >= 17) near.push((px * k - x) * SIZE, (py * k - y) * SIZE);
    }
  };
  const c0 = Math.floor(X0 * CELLS), c1 = Math.floor(X1 * CELLS), r0 = Math.floor(Y0 * CELLS), r1 = Math.floor(Y1 * CELLS);
  if ((c1 - c0 + 1) * (r1 - r0 + 1) > photos.first.size) {
    put(0, photos.n);
  } else {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const f = photos.first.get(r * CELLS + c);
        if (f) put(f[0], f[1]);
      }
    }
  }
  if (!found) return nothing();

  const bell = new Float32Array(reach + 1), b = new Float32Array(W * W);
  for (let i = 0; i <= reach; i++) bell[i] = Math.exp(-i * i / (2 * s * s));
  for (let r = 0; r < W; r++) {                    // sideways, then up and down
    for (let c = 0; c < W; c++) {
      const v = a[r * W + c];
      if (v) for (let i = Math.max(-reach, -c), e = Math.min(reach, W - 1 - c); i <= e; i++) b[r * W + c + i] += v * bell[i < 0 ? -i : i];
    }
  }
  a.fill(0);
  for (let r = 0; r < W; r++) {
    for (let i = Math.max(-reach, -r), e = Math.min(reach, W - 1 - r); i <= e; i++) {
      const w = bell[i < 0 ? -i : i], from = r * W, to = (r + i) * W;
      for (let c = M - 1; c < W - M + 1; c++) a[to + c] += b[from + c] * w;
    }
  }
  const scale = 1023 / Math.log1p(Math.max(3, top));                         // on a scale of logarithms one single photo still shows, and a thousand do not drown the rest
  for (let i = 0; i < a.length; i++) a[i] = a[i] > 0 ? Math.log1p(a[i]) * scale : 0;

  const im = new ImageData(SIZE, SIZE), p = im.data, ink = colours();
  for (let r = 0, o = 0; r < SIZE; r++) {
    const v = (r + 0.5) / step + M, q = Math.floor(v), fy = v - q;
    for (let c = 0; c < SIZE; c++, o += 4) {
      const u = (c + 0.5) / step + M, i = Math.floor(u), fx = u - i, n = q * W + i;
      const t = Math.min(1023, ((a[n] * (1 - fx) + a[n + 1] * fx) * (1 - fy) + (a[n + W] * (1 - fx) + a[n + W + 1] * fx) * fy) | 0) * 4;
      p[o] = ink[t]; p[o + 1] = ink[t + 1]; p[o + 2] = ink[t + 2]; p[o + 3] = ink[t + 3];
    }
  }
  const dot = 3 * 2 ** (z - view);
  if (view < 17 || dot < 0.7) return createImageBitmap(im);

  // close to the ground every photo gets a dot of its own
  const big = SIZE * 2, d = new OffscreenCanvas(big, big), g = d.getContext('2d'), small = new OffscreenCanvas(SIZE, SIZE);
  small.getContext('2d').putImageData(im, 0, 0);
  g.drawImage(small, 0, 0, big, big);
  g.fillStyle = '#5A1FA8';
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = 0.85 * dot;
  for (let i = 0; i < near.length; i += 2) {
    if (Math.min(near[i], near[i + 1]) < -2 * dot || Math.max(near[i], near[i + 1]) > SIZE + 2 * dot) continue;
    g.beginPath();
    g.arc(near[i] * 2, near[i + 1] * 2, 2 * dot, 0, 7);
    g.fill();
    g.stroke();
  }
  return d.transferToImageBitmap();
}

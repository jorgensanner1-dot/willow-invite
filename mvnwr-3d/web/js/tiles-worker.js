// Runs beside the page. Fetches the packs of map tiles, takes single tiles out of them, and turns them into
// pictures the 3D map can use. Where a tile does not exist it is made from the nearest larger one, so the
// ground never has holes.
'use strict';

const SIZE = 512;
const DEM_BASE = 100, DEM_STEP = 0.25;           // metres = red * 64 + green * 0.25 + 100
const SHADE = [92, 78, 60];                      // colour of the shaded side of the hills
const JOBS_AT_ONCE = 6;
const PACKS_KEPT = 30;

const where = {};                                // theme -> Map('z/x/y' -> pack number)
const packs = new Map();                         // pack name -> Promise(Map(key -> base64)), least recently used first
const decoded = new Map();                       // small store of decoded larger tiles
const queue = [];
let base = '', running = 0, shadeTable = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'start') {
    base = m.base;
    for (const [theme, rows] of Object.entries(m.index)) {
      const map = where[theme] = new Map();
      rows.forEach(([, zooms], n) => {
        for (const [z, list] of Object.entries(zooms)) {
          for (const xy of list.split(' ')) map.set(z + '/' + xy.replace('_', '/'), n);
        }
      });
    }
    setShade(1);
  } else if (m.type === 'tile') {
    queue.push(m);
    next();
  } else if (m.type === 'cancel') {
    const i = queue.findIndex(q => q.id === m.id);
    if (i >= 0) queue.splice(i, 1);
  } else if (m.type === 'preload') {
    Promise.all(m.packs.map(name => pack(name, n => self.postMessage({ type: 'progress', bytes: n }))))
      .then(() => self.postMessage({ type: 'preloaded' }), e => self.postMessage({ type: 'preloaded', error: String(e) }));
  }
};

async function next() {
  while (running < JOBS_AT_ONCE && queue.length) {
    const job = queue.pop();                     // newest first: that is where the person is looking
    running++;
    make(job.theme, job.z, job.x, job.y).then(
      data => {
        const move = data instanceof ImageBitmap || data instanceof ArrayBuffer ? [data] : [];
        self.postMessage({ type: 'tile', id: job.id, data }, move);
      },
      e => self.postMessage({ type: 'tile', id: job.id, error: String(e && e.message || e) })
    ).finally(() => { running--; next(); });
  }
}

// ---------- packs ----------

function pack(name, onBytes) {
  let p = packs.get(name);
  if (p) {
    packs.delete(name);
    packs.set(name, p);
    return p;
  }
  p = load(name, onBytes);
  packs.set(name, p);
  p.catch(() => packs.delete(name));             // try again next time
  while (packs.size > PACKS_KEPT) packs.delete(packs.keys().next().value);
  return p;
}

async function load(name, onBytes) {
  let last;
  for (let tries = 0; tries < 3; tries++) {
    try {
      const r = await fetch(base + 'tiles/' + name + '.json');
      if (!r.ok) throw new Error('answer ' + r.status + ' for ' + name);
      let text = '';
      if (onBytes && r.body) {
        const reader = r.body.getReader(), dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += dec.decode(value, { stream: true });
          onBytes(value.length);
        }
      } else {
        text = await r.text();
      }
      return new Map(JSON.parse(text));
    } catch (e) {
      last = e;
      await new Promise(ok => setTimeout(ok, 500 * (tries + 1)));
    }
  }
  throw last;
}

const packName = (theme, n) => theme + '-' + String(n).padStart(2, '0');

function bytes(b64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

async function read(theme, key) {
  const n = where[theme] && where[theme].get(key);
  if (n === undefined) return null;
  const s = (await pack(packName(theme, n))).get(key);
  return s ? bytes(s) : null;
}

/** The tile itself, or the nearest larger tile that covers it. */
function nearest(theme, z, x, y) {
  for (let d = 0; z - d >= 0; d++) {
    const key = (z - d) + '/' + (x >> d) + '/' + (y >> d);
    if (where[theme] && where[theme].has(key)) return { key, d };
  }
  return null;
}

// ---------- pictures ----------

async function make(theme, z, x, y) {
  if (theme === 'vec') {
    const b = await read('vec', z + '/' + x + '/' + y);
    return b ? b.buffer : new ArrayBuffer(0);
  }
  if (theme === 'dem') return ground(z, x, y);
  if (theme === 'rem') return aboveRiver(z, x, y);
  if (theme === 'relief') return relief(z, x, y);
  return photo(z, x, y);
}

const picture = (b, options) => createImageBitmap(new Blob([b]), options);

/** Keep the last few larger tiles, because several small ones are usually cut from the same one. */
async function kept(id, build) {
  let p = decoded.get(id);
  if (p) decoded.delete(id);
  else p = build();
  decoded.set(id, p);
  p.catch(() => decoded.delete(id));
  while (decoded.size > 14) {
    const k = decoded.keys().next().value, old = decoded.get(k);
    decoded.delete(k);
    old.then(v => v.close && setTimeout(() => v.close(), 4000), () => {});
  }
  return p;
}

/** Draw the part of a larger picture that this tile covers. */
async function cut(theme, key, d, x, y, how) {
  const im = await kept(theme + key, async () => picture(await read(theme, key), how));
  const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d', { willReadFrequently: theme !== 'aerial' });
  const n = SIZE / 2 ** d, k = 2 ** d;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'medium';
  g.drawImage(im, (x % k) * n, (y % k) * n, n, n, 0, 0, SIZE, SIZE);
  return c;
}

async function photo(z, x, y) {
  const t = nearest('aerial', z, x, y);
  if (!t) return blank([112, 120, 98, 255]);
  if (t.d === 0) return picture(await read('aerial', t.key));
  return (await cut('aerial', t.key, t.d, x, y)).transferToImageBitmap();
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

async function pixels(theme, key) {
  const im = await picture(await read(theme, key), EXACT);
  const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  im.close();
  return g.getImageData(0, 0, SIZE, SIZE).data;
}

/** Heights of the ground. A missing tile is worked out from a larger one, point by point. */
async function ground(z, x, y) {
  const t = nearest('dem', z, x, y);
  if (!t) return blank([2, 88, 0, 255]);         // 250 m, about the level of the prairie
  if (t.d === 0) return picture(await read('dem', t.key), EXACT);
  const src = await kept('h' + t.key, async () => {
    const p = await pixels('dem', t.key), h = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < h.length; i++) h[i] = p[i * 4] * 256 + p[i * 4 + 1];
    return h;
  });
  return createImageBitmap(stretch(src, t.d, x, y, (p, i, v) => {
    const q = Math.round(v);
    p[i] = q >> 8; p[i + 1] = q & 255;
  }), EXACT);
}

/** Height above the river, tenths of a metre; places far above the river have no tile. */
async function aboveRiver(z, x, y) {
  const t = nearest('rem', z, x, y);
  if (!t || t.d > 4) return blank([255, 0, 0, 255]);
  if (t.d === 0) {
    const p = await pixels('rem', t.key), im = new ImageData(SIZE, SIZE), q = im.data;
    for (let i = 0; i < q.length; i += 4) { q[i] = p[i]; q[i + 3] = 255; }
    return createImageBitmap(im, EXACT);
  }
  const src = await kept('r' + t.key, async () => {
    const p = await pixels('rem', t.key), h = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < h.length; i++) h[i] = p[i * 4];
    return h;
  });
  return createImageBitmap(stretch(src, t.d, x, y, (p, i, v) => { p[i] = Math.round(v); }), EXACT);
}

function stretch(src, d, x, y, put) {
  const im = new ImageData(SIZE, SIZE), p = im.data, k = 2 ** d, n = SIZE / k;
  const x0 = (x % k) * n, y0 = (y % k) * n, last = SIZE - 1;
  for (let j = 0, i = 0; j < SIZE; j++) {
    const v = Math.min(last, Math.max(0, y0 + (j + 0.5) / k - 0.5)), r = Math.min(last - 1, Math.floor(v)), fy = v - r;
    for (let c = 0; c < SIZE; c++, i += 4) {
      const u = Math.min(last, Math.max(0, x0 + (c + 0.5) / k - 0.5)), q = Math.min(last - 1, Math.floor(u)), fx = u - q;
      const o = r * SIZE + q;
      put(p, i, (src[o] * (1 - fx) + src[o + 1] * fx) * (1 - fy) + (src[o + SIZE] * (1 - fx) + src[o + SIZE + 1] * fx) * fy);
      p[i + 3] = 255;
    }
  }
  return im;
}

function blank(rgba) {
  const im = new ImageData(SIZE, SIZE);
  for (let i = 0; i < im.data.length; i += 4) im.data.set(rgba, i);
  return createImageBitmap(im, EXACT);
}

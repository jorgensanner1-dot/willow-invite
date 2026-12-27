// Connects the 3D map to the worker that serves the map tiles.
import { addProtocol } from '../vendor/maplibre-gl.mjs';

const BASE = new URL('../data/', import.meta.url).href;
const waiting = new Map();
const heatReady = [];
let worker, nextId = 1, index = null, onBytes = null, preloading = null;

/** Start the worker and tell it which tile is in which pack. `onTrouble` hears true when the connection fails and false when it is back, and true twice when a file does not exist any more. */
export async function startTiles(onTrouble) {
  const r = await fetch(BASE + 'tiles.json');
  if (!r.ok) throw new Error('The list of map tiles did not load (' + r.status + ')');
  index = await r.json();
  worker = new Worker(new URL('tiles-worker.js', import.meta.url));
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'tile') {
      const w = waiting.get(m.id);
      if (!w) {
        if (m.data && m.data.close) m.data.close();
        return;
      }
      waiting.delete(m.id);
      if (m.error) w.no(new Error(m.error));
      else w.yes({ data: m.data });
    } else if (m.type === 'progress') {
      if (onBytes) onBytes(m.bytes);
    } else if (m.type === 'trouble') {
      onTrouble(m.on, m.gone);
    } else if (m.type === 'heat') {
      heatReady.splice(0).forEach(f => f());
    } else if (m.type === 'heights') {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w.no(new Error(m.error));
      else w.yes(m.h);
    } else if (m.type === 'preloaded' && preloading) {
      if (m.error) preloading.no(new Error(m.error));
      else preloading.yes();
      preloading = null;
    }
  };
  worker.onerror = e => {
    const err = new Error(e.message || 'The map worker stopped');
    for (const w of waiting.values()) w.no(err);
    waiting.clear();
    if (preloading) preloading.no(err);
  };
  worker.postMessage({ type: 'start', base: BASE, index });

  addProtocol('mv', (request, abort) => new Promise((yes, no) => {
    const [theme, z, x, y] = request.url.slice(5).split('/');
    const id = nextId++;
    waiting.set(id, { yes, no });
    abort.signal.addEventListener('abort', () => {
      if (!waiting.delete(id)) return;
      worker.postMessage({ type: 'cancel', id });
      no(new DOMException('No longer needed', 'AbortError'));
    });
    worker.postMessage({ type: 'tile', id, theme, z: +z, x: +x, y: +y });
  }));
}

/** The finest zoom level of a kind of tile; 0 when there are none. */
export const finest = theme => Math.max(0, ...(index[theme] || []).flatMap(([, zoomList]) => Object.keys(zoomList).map(Number)));

/** Which packs hold the tiles needed to show a place at a given zoom. */
export function packsFor(themes, zooms, box) {
  const names = new Set();
  for (const theme of themes) {
    for (const [, zoomList, mark] of index[theme] || []) {
      for (const z of zooms) {
        if (!zoomList[z]) continue;
        const k = 2 ** z;
        const x0 = tx(box[0], k), x1 = tx(box[2], k), y0 = ty(box[3], k), y1 = ty(box[1], k);
        for (const xy of zoomList[z].split(' ')) {
          const [x, y] = xy.split('_');
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
            names.add(theme + '-' + mark);
            break;
          }
        }
      }
    }
  }
  return [...names];
}

const tx = (lon, k) => Math.floor((lon + 180) / 360 * k);
const ty = (lat, k) => {
  const s = Math.sin(lat * Math.PI / 180);
  return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * k);
};

export function sizeOf(names) {
  let n = 0;
  for (const name of names) {
    const [theme, mark] = name.split('-');
    n += index[theme].find(row => row[2] === mark)[0];
  }
  return n;
}

/** Fetch packs ahead of time and report every bit of progress. */
export function preload(names, progress) {
  onBytes = progress || null;
  if (!names.length) return Promise.resolve();
  return new Promise((yes, no) => {
    preloading = { yes, no };
    worker.postMessage({ type: 'preload', packs: names });
  });
}

/** Gives the positions of the person's photos to the worker, which draws the heat map: [longitude, latitude, ...] */
export function setPhotos(at) {
  return new Promise(ok => {
    heatReady.push(ok);
    worker.postMessage({ type: 'heat', photos: at }, [at.buffer]);
  });
}
/** The zoom level of the whole map, for the size of the glow. Told to the worker and not in the address of the tiles: a tile that was asked for earlier may arrive later. */
export const setGlow = view => worker.postMessage({ type: 'glow', view });

/** Metres above sea level at points [[longitude, latitude], ...], from the ground model; NaN outside of it. */
export function heightsAt(points) {
  const at = new Float64Array(points.length * 2), id = nextId++;
  points.forEach((p, i) => { at[2 * i] = p[0]; at[2 * i + 1] = p[1]; });
  return new Promise((yes, no) => {
    waiting.set(id, { yes, no });
    worker.postMessage({ type: 'heights', id, at }, [at.buffer]);
  });
}

// Arithmetic with positions, in plain longitude and latitude.
const RAD = Math.PI / 180;

/** Metres between two points. */
export function metres(a, b) {
  const k = Math.cos((a[1] + b[1]) / 2 * RAD);
  return Math.hypot((b[0] - a[0]) * k, b[1] - a[1]) * 111195;
}

/** Compass direction from a to b, in degrees. */
export const direction = (a, b) => Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD;

/** A path with its running length, so that any distance along it can be looked up. */
export function measure(points) {
  const at = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) at[i] = at[i - 1] + metres(points[i - 1], points[i]);
  return { points, at, length: at[at.length - 1] };
}

export function along(path, d) {
  const { points, at, length } = path;
  if (d <= 0) return points[0];
  if (d >= length) return points[points.length - 1];
  let lo = 0, hi = at.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (at[m] <= d) lo = m;
    else hi = m;
  }
  const t = (d - at[lo]) / (at[hi] - at[lo] || 1), a = points[lo], b = points[hi];
  return a.map((v, i) => v + (b[i] - v) * t);
}

/** The same path with its bends rounded off, as points at an even distance; `reach` is how far (metres) the rounding looks. */
export function smooth(path, step, reach) {
  const n = Math.max(2, Math.ceil(path.length / step) + 1), raw = [];
  for (let i = 0; i < n; i++) raw.push(along(path, i * path.length / (n - 1)));
  const w = Math.max(1, Math.round(reach / step)), out = [];
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, s = 0;
    for (let j = -2 * w; j <= 2 * w; j++) {
      const k = Math.exp(-0.5 * (j / w) ** 2), p = raw[Math.min(n - 1, Math.max(0, i + j))];
      x += p[0] * k;
      y += p[1] * k;
      s += k;
    }
    out.push([x / s, y / s]);
  }
  return out;
}

/** Is the point inside the rings of this polygon or group of polygons? */
export function inside(p, geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(rings => {
    let hit = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
      }
    }
    return hit;
  });
}

/** A circle on the ground, for showing how exact a position is. */
export function circle(centre, radius) {
  const ring = [], k = Math.cos(centre[1] * RAD);
  for (let i = 0; i <= 48; i++) {
    const a = i / 48 * 2 * Math.PI;
    ring.push([centre[0] + Math.sin(a) * radius / 111195 / k, centre[1] + Math.cos(a) * radius / 111195]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

/** Fewer points for the same way: none that stays within `off` metres of the line between its neighbours. */
export function simplify(points, off) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length), k = Math.cos(points[0][1] * RAD) * 111195, stack = [[0, points.length - 1]];
  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), dx = (points[b][0] - points[a][0]) * k, dy = (points[b][1] - points[a][1]) * 111195, l = dx * dx + dy * dy;
    let far = off, at = -1;
    for (let i = a + 1; i < b; i++) {
      const x = (points[i][0] - points[a][0]) * k, y = (points[i][1] - points[a][1]) * 111195, t = l ? Math.min(1, Math.max(0, (x * dx + y * dy) / l)) : 0, d = Math.hypot(x - t * dx, y - t * dy);
      if (d > far) [far, at] = [d, i];
    }
    if (at > 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Middle, direction, length and width of a cloud of points, for a camera that shows all of it (see frame() in app.js). */
export function frameOf(points) {
  const n = points.length, mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n, k = Math.cos(my * RAD) * 111195;
  let xx = 0, yy = 0, xy = 0;
  const q = points.map(p => [(p[0] - mx) * k, (p[1] - my) * 111195]);
  for (const [x, y] of q) { xx += x * x; yy += y * y; xy += x * y; }
  const a = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(a), s = Math.sin(a);     // the main direction, counted from east
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of q) {
    const u = x * c + y * s, v = y * c - x * s;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  return { at: [mx + (um * c - vm * s) / k, my + (um * s + vm * c) / 111195], turn: 90 - a / RAD, own: true, long: Math.max(220, u1 - u0), across: Math.max(120, v1 - v0) };
}

/** Longitude and latitude in metres of UTM zone 15, in which the areas of the public photos are stored; the same as in tiles-worker.js. */
export function utm(lon, lat) {
  const f = 1 / 298.257222101, n = f / (2 - f), A = 6378137 / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), rad = Math.PI / 180;
  const a = [0, n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], s = Math.sin(lat * rad), k = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(s) - k * Math.atanh(k * s)), l = (lon + 93) * rad, xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  for (let j = 1; j < 4; j++) { E += a[j] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += a[j] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + 0.9996 * A * E, 0.9996 * A * N];
}
/** Is the point inside of these rings [x, y, x, y, ...]? A ring inside another one is a hole. */
export function within(p, rings) {
  let hit = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > p[1]) !== (r[j + 1] > p[1]) && p[0] < (r[j] - r[i]) * (p[1] - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  return hit;
}

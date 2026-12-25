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

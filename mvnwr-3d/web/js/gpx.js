// Notes and routes as a GPX file, the common format of OsmAnd, Garmin, Strava and other map programs, and back.
const safe = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const OWN = 'urn:mn-valley-3d';                                                    // for what the common format has no place for
const when = ms => new Date(ms).toISOString().replace(/\.\d+Z/, 'Z');

/** notes: [{ at, name, text, made }], routes: [{ name, kind, text, points: [[lon, lat, height, time, part], ...] }] */
export function writeGpx(notes, routes) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="MN Valley 3D" xmlns="http://www.topografix.com/GPX/1/1" xmlns:mv="' + OWN + '">'];
  for (const n of notes) {
    out.push(`<wpt lat="${n.at[1].toFixed(7)}" lon="${n.at[0].toFixed(7)}">`, `<time>${when(n.made)}</time><name>${safe(n.name || 'Note')}</name>` + (n.text ? `<desc>${safe(n.text)}</desc>` : '') + `<sym>${safe(n.sign || 'note')}</sym>`, '</wpt>');
  }
  for (const r of routes) {
    out.push('<trk>', `<name>${safe(r.name)}</name>` + (r.text ? `<desc>${safe(r.text)}</desc>` : '') + `<type>${safe(r.kind)}</type>`,
      `<extensions><mv:route id="${safe(r.id)}" metres="${Math.round(r.metres * 10) / 10}" moving="${Math.round(r.moving || 0)}"` + (r.begin ? ` begin="${r.begin}" end="${r.end}" elapsed="${Math.round(r.elapsed || 0)}"` : '') + '/></extensions>');
    let part = null;
    for (const [lon, lat, h, t, p] of r.points) {
      if (p !== part) out.push(part === null ? '<trkseg>' : '</trkseg><trkseg>');
      part = p;
      out.push(`<trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">` + (h !== null && h !== undefined ? `<ele>${h.toFixed(1)}</ele>` : '') + (t ? `<time>${when(t)}</time>` : '') + '</trkpt>');
    }
    if (part !== null) out.push('</trkseg>');
    out.push('</trk>');
  }
  out.push('</gpx>');
  return out.join('\n') + '\n';
}

const begins = words => new RegExp('(?:^|[^a-z])(?:' + words + ')', 'i');             // at the beginning of a word: "Walk with Bruno" is no run
const KINDS = [[begins('run|jog'), 'run'], [begins('bik|bicyc|cycl|rid(?:e|ing)'), 'bike'], [begins('hik'), 'hike'], [begins('ski(?:s|ing)?(?![a-z])'), 'ski'], [begins('paddl|kayak|canoe|boat|row(?:ing)?(?![a-z])'), 'paddle'], [begins('walk'), 'walk']];

/** Reads such a file. Throws an Error with words for the person when it is not one. */
export function readGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || !/gpx/i.test(doc.documentElement.localName)) throw new Error('This is not a GPX file, or it is damaged');
  const all = (n, tag) => [...n.getElementsByTagNameNS('*', tag)], say = (n, tag) => { const c = [...n.children].find(x => x.localName === tag); return c ? c.textContent.trim() : ''; };
  const at = n => [parseFloat(n.getAttribute('lon')), parseFloat(n.getAttribute('lat'))], good = p => Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const time = n => { const t = Date.parse(say(n, 'time')); return Number.isFinite(t) ? t : null; };
  const notes = all(doc, 'wpt').map(n => ({ at: at(n), name: say(n, 'name') === 'Note' ? '' : say(n, 'name'), text: say(n, 'desc') || say(n, 'cmt'), sign: say(n, 'sym'), made: time(n) || Date.now() })).filter(n => good(n.at));
  const ways = all(doc, 'trk').some(t => all(t, 'trkpt').length > 1) ? all(doc, 'trk') : [...all(doc, 'trk'), ...all(doc, 'rte')];      // OsmAnd writes a planned way twice: with all its bends, and once more as straight lines between its turns
  const kindOf = words => (KINDS.find(([r]) => r.test(words)) || [])[1];
  const routes = ways.map(t => {
    const parts = t.localName === 'trk' ? all(t, 'trkseg').map(s => all(s, 'trkpt')) : [all(t, 'rtept')];
    const mine = [...t.getElementsByTagNameNS(OWN, 'route')][0], number = k => { const v = mine && parseFloat(mine.getAttribute(k)); return Number.isFinite(v) && v >= 0 ? v : undefined; };
    const points = parts.flatMap((list, part) => list.map(p => { const h = parseFloat(say(p, 'ele')); return [...at(p), Number.isFinite(h) ? h : null, time(p), part]; })).filter(good);
    return { name: say(t, 'name') || 'Route', text: say(t, 'desc'), kind: kindOf(say(t, 'type')) || kindOf(say(t, 'name')) || 'walk', points,
      ...(mine && /^[a-z][a-z0-9]{1,40}$/.test(mine.getAttribute('id') || '') && number('metres') !== undefined ? { id: mine.getAttribute('id'), metres: number('metres'), moving: number('moving'), begin: number('begin'), end: number('end'), elapsed: number('elapsed') } : {}) };
  }).filter(r => r.points.length > 1);
  return { notes, routes };
}

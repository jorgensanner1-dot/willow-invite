import { answer, sha256 } from './lib/shared.mjs';
onmessage = async e => {
  try {
    const t = performance.now();
    const r = await fetch(new URL('data/big.json', new URL('./', import.meta.url)));
    const text = await r.arrayBuffer();
    const j = JSON.parse(new TextDecoder().decode(text));
    const range = await fetch(new URL('data/tiles.pmtiles', import.meta.url), { headers: { Range: 'bytes=4000000-4000099' } });
    const part = new Uint8Array(await range.arrayBuffer());
    let outside; try { const o = await fetch('https://www.fws.gov/robots.txt'); outside = o.ok ? 'reached' : 'status ' + o.status; } catch (x) { outside = x.name; }
    postMessage({ answer, n: j.rows.length, bytes: text.byteLength, sha: await sha256(text), ms: Math.round(performance.now() - t),
      range: [range.status, part.length, part[0], part[99], range.headers.get('content-range')], outside, off: typeof OffscreenCanvas });
  } catch (x) { postMessage({ error: String(x && x.stack || x) }); }
};

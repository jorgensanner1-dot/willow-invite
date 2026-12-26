// Opens a web folder in desktop Chrome the way the Android shell serves it: same address, everything else refused.
// node desktop.js <web folder> <page, e.g. index.html> <screenshot.png> [seconds to wait]      (needs Playwright)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', geojson: 'application/geo+json', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', wasm: 'application/wasm', svg: 'image/svg+xml', pbf: 'application/x-protobuf' };
(async () => {
  const [, , web, page, shot, wait] = process.argv;
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const c = await b.newContext({ viewport: { width: 405, height: 900 }, deviceScaleFactor: 1.33, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/150 Mobile Safari/537.36 MVNWRApp/1.0', geolocation: { latitude: 44.859841, longitude: -93.216298, accuracy: 12 }, permissions: ['geolocation'] });
  await c.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.origin !== 'https://appassets.androidplatform.net') return r.fulfill({ status: 403, body: '' });
    if (!u.pathname.startsWith('/assets/')) return r.fulfill({ status: 404, body: '' });
    const f = path.join(web, decodeURIComponent(u.pathname.slice(8)));
    if (f.includes('..') || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(f); const t = T[f.split('.').pop()] || 'application/octet-stream';
    const h = { 'content-type': t + (/^text|json|xml/.test(t) ? '; charset=utf-8' : ''), 'cache-control': 'no-cache' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(r.request().headers().range || '');
    if (m) { const n = body.length, a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; h['content-range'] = `bytes ${a}-${z}/${n}`; h['content-length'] = String(z - a + 1); return r.fulfill({ status: 206, headers: h, body: body.subarray(a, z + 1) }); }
    h['content-length'] = String(body.length); return r.fulfill({ status: 200, headers: h, body });
  });
  const p = await c.newPage(); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('PAGE ERROR ' + e));
  await p.goto('https://appassets.androidplatform.net/assets/' + page); await p.waitForTimeout(1000 * (wait || 12)); await p.screenshot({ path: shot }); await b.close();
})();

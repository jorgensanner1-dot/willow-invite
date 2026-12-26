import { answer, sha256 } from './lib/shared.mjs';
const $ = id => document.getElementById(id), results = window.results = {};
function log(name, state, text) {
  results[name] = { ok: state === true ? true : state === false ? false : null, text };
  const li = $('l-' + name) || $('log').appendChild(Object.assign(document.createElement('li'), { id: 'l-' + name }));
  li.className = state === true ? 'ok' : state === false ? 'bad' : 'info'; li.textContent = name + ': ' + text;
  console.log('TEST ' + (state === true ? 'OK' : state === false ? 'FAIL' : 'INFO') + ' ' + name + ': ' + text);
}
const test = (name, f) => f().then(([ok, text]) => log(name, ok, text), e => log(name, false, String(e)));
const px = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || 'none';
const expected = await (await fetch('data/expected.json')).json();

log('module', answer === 42, 'module script with import, ' + location.href);
log('agent', / MVNWRApp\/1\.0$/.test(navigator.userAgent), navigator.userAgent);
log('secure', isSecureContext && 'geolocation' in navigator, 'secure context, onLine=' + navigator.onLine);
function insets() {
  const p = ['top', 'right', 'bottom', 'left'], probe = document.createElement('i');
  document.body.append(probe);
  const env = p.map(s => { probe.style.cssText = `position:fixed;padding-top:env(safe-area-inset-${s},0px)`; return parseFloat(getComputedStyle(probe).paddingTop); }); probe.remove();
  log('insets', p.every(s => px('--inset-' + s) !== 'none'), p.map(s => px('--inset-' + s)).join(' ') + ' | env ' + env.join(' ') + ' | ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio.toFixed(3));
}
insets(); let changes = 0; addEventListener('insetschange', () => { changes++; insets(); log('insetschange', null, 'event ' + changes); }); addEventListener('resize', insets);
setTimeout(() => log('early', null, window.early.join(' ')), 1500);

await test('storage', async () => { const n = +(localStorage.n || 0) + 1; localStorage.n = n; $('count').textContent = 'start ' + n; return [localStorage.n == n, 'localStorage, start number ' + n]; });
await test('json5MB', async () => { const t = performance.now(), r = await fetch('data/big.json?x=1#y'), b = await r.arrayBuffer(), j = JSON.parse(new TextDecoder().decode(b));
  return [r.status === 200 && r.headers.get('content-type').startsWith('application/json') && await sha256(b) === expected.big, `${b.byteLength} bytes, ${j.rows.length} rows, ${Math.round(performance.now() - t)} ms, type ${r.headers.get('content-type')}, length ${r.headers.get('content-length')}`]; });
await test('stored4MB', async () => { const t = performance.now(), b = await (await fetch('data/tiles.pmtiles')).arrayBuffer(); return [await sha256(b) === expected.tiles, `${b.byteLength} bytes stored file, ${Math.round(performance.now() - t)} ms`]; });
for (const [name, file, size] of [['range-stored', 'data/tiles.pmtiles', expected.tilesSize], ['range-packed', 'data/big.json', expected.bigSize]]) await test(name, async () => {
  const all = new Uint8Array(await (await fetch(file)).arrayBuffer()), out = [];
  let ok = true;
  for (const [h, a, z] of [['bytes=0-15', 0, 15], ['bytes=1234567-1236666', 1234567, 1236666], [`bytes=${size - 10}-`, size - 10, size - 1], ['bytes=-7', size - 7, size - 1], [`bytes=${size - 5}-${size + 100}`, size - 5, size - 1]]) {
    const r = await fetch(file, { headers: { Range: h } }), b = new Uint8Array(await r.arrayBuffer());
    const good = r.status === 206 && b.length === z - a + 1 && b.every((v, i) => v === all[a + i]) && r.headers.get('content-range') === `bytes ${a}-${z}/${size}`;
    ok &&= good; out.push(good ? 'ok' : `${h}->${r.status}/${b.length}/${r.headers.get('content-range')}/len ${r.headers.get('content-length')}`);
  } return [ok, out.join(' ')]; });
await test('missing', async () => { const r = await fetch('data/none.json'), q = await fetch('../secret.txt'), w = await fetch('/assets/icudtl.dat'), d = await fetch('/assets/..%2fclasses.dex'); return [[r, q, w, d].every(x => x.status === 404), [r, q, w, d].map(x => x.status).join(' ')]; });
await test('oddnames', async () => { const a = await (await fetch('_app/a b/größe ü.json')).json(), r = await fetch(encodeURI('_app/a b/größe ü.json')); return [a.ok && r.ok, 'folder _app, blanks and non-English letters in file names']; });
await test('types', async () => { const want = { 'index.html': 'text/html', 'main.mjs': 'text/javascript', 'lib/classic.js': 'text/javascript', 'style.css': 'text/css', 'img/bend.svg': 'image/svg+xml', 'img/dot.png': 'image/png', 'img/dot.webp': 'image/webp', 'fonts/test.woff2': 'font/woff2', 'data/add.wasm': 'application/wasm' }, bad = [];
  for (const k in want) { const r = await fetch(k), t = r.headers.get('content-type'); if (r.status !== 200 || t.split(';')[0] !== want[k]) bad.push(k + '=' + r.status + ' ' + t); } return [!bad.length, bad.join(', ') || Object.keys(want).length + ' content types right']; });
await test('wasm', async () => { const m = await WebAssembly.instantiateStreaming(fetch('data/add.wasm')); return [m.instance.exports.add(40, 2) === 42, 'instantiateStreaming, 40+2=' + m.instance.exports.add(40, 2)]; });
await test('images', async () => { const s = async u => { const i = new Image(); i.src = u; await i.decode(); return i.naturalWidth; }; const w = [await s('img/dot.png'), await s('img/dot.webp'), await s('img/bend.svg')]; return [w.every(x => x > 0), 'png webp svg widths ' + w.join(' ')]; });
await test('font', async () => { const f = await document.fonts.load('20px Test', 'River'); return [f.length === 1 && f[0].status === 'loaded', 'woff2 ' + (f[0] && f[0].status)]; });
await test('worker', () => new Promise((done, fail) => { const w = new Worker(new URL('./worker.mjs?v=6.1', import.meta.url), { type: 'module' }); w.onerror = e => fail(e.message || 'worker error'); setTimeout(() => fail('no answer in 120 s'), 120000);
  w.onmessage = e => { const d = e.data; done([!d.error && d.sha === expected.big && d.range[0] === 206 && d.range[1] === 100 && d.outside !== 'reached', d.error || `module worker: ${d.n} rows in ${d.ms} ms, range ${d.range.join(' ')}, outside ${d.outside}, OffscreenCanvas ${d.off}`]); }; w.postMessage(1); }));
await test('blobworker', () => new Promise((done, fail) => { const src = `import {answer} from '${new URL('lib/shared.mjs', location.href)}'; fetch('${new URL('data/expected.json', location.href)}').then(r=>r.json()).then(j=>postMessage(answer+':'+j.bigSize),e=>postMessage('error '+e))`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' }); w.onerror = e => fail(e.message || 'worker error'); setTimeout(() => fail('no answer in 60 s'), 60000); w.onmessage = e => done([e.data === '42:' + expected.bigSize, 'worker from a blob: ' + e.data]); }));
await test('webgl2', async () => { const c = $('gl'), gl = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false }); if (!gl) return [false, 'no WebGL2'];
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; out vec4 c; void main(){ c=vec4(.302,.42,.235,1); }')); gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 0, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
  gl.clearColor(.95, .92, .85, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); const v = new Uint8Array(4); gl.readPixels(60, 20, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, v);
  const x = gl.getExtension('WEBGL_debug_renderer_info'); return [Math.abs(v[0] - 77) < 4 && Math.abs(v[1] - 107) < 4, `triangle pixel ${[...v]}, max texture ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}, ${x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`]; });
await test('outside', async () => { const r = []; for (const u of ['https://www.fws.gov/robots.txt', 'http://example.com/', 'https://tile.openstreetmap.org/0/0/0.png']) try { await fetch(u, { mode: 'no-cors' }); const i = new Image(); i.src = u; await i.decode(); r.push('reached'); } catch (e) { r.push(e.name); } return [!r.includes('reached'), 'fetches to other hosts: ' + r.join(' ')]; });
await test('iframe', () => new Promise(done => { const f = document.createElement('iframe'); f.style.cssText = 'width:20px;height:20px'; f.src = 'https://www.fws.gov/'; let loads = 0; f.onload = () => loads++; document.body.append(f); setTimeout(() => { let d = 'cross-origin document'; try { d = f.contentDocument ? 'empty document, ' + f.contentDocument.body.textContent.length + ' letters' : 'no access'; } catch (e) {} f.remove(); done([d !== 'cross-origin document', `foreign frame: ${d}`]); }, 2500); }));
await test('files', async () => { const r = []; for (const u of ['file:///android_asset/www/index.html', 'file:///etc/hosts', 'content://settings/system']) try { await fetch(u); r.push('reached'); } catch (e) { r.push(e.name); } return [!r.includes('reached'), 'file and content addresses: ' + r.join(' ')]; });
// Dark mode: the style sheet has the colours; the shell sees the theme colour change and turns the clock and battery signs light.
const dark = matchMedia('(prefers-color-scheme: dark)'), look = () => { document.querySelector('meta[name="theme-color"]').content = dark.matches ? '#1D1F18' : '#F2EAD8'; };
dark.addEventListener('change', look); look();
log('zoom', dark.matches !== matchMedia('(prefers-color-scheme: light)').matches, (dark.matches ? 'dark' : 'light') + ' scheme, text zoom test: 100px box is ' + (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;font:100px sans-serif;width:1em;visibility:hidden'; document.body.append(d); const w = d.offsetWidth; d.remove(); return w; })() + 'px');

const fix = p => `${p.coords.latitude.toFixed(5)} ${p.coords.longitude.toFixed(5)} within ${Math.round(p.coords.accuracy)} m`;
$('locate').onclick = () => { log('position', null, 'asking...'); navigator.geolocation.getCurrentPosition(p => log('position', true, fix(p)), e => log('position', false, `code ${e.code} ${e.message}`), { enableHighAccuracy: true, timeout: 90000, maximumAge: 0 }); };
let watch = 0, fixes = 0; $('watch').onclick = () => { if (watch) { navigator.geolocation.clearWatch(watch); watch = 0; log('watch', null, 'stopped'); } else { fixes = 0; watch = navigator.geolocation.watchPosition(p => log('watch', true, `fix ${++fixes}: ${fix(p)}`), e => log('watch', false, `code ${e.code} ${e.message}`), { enableHighAccuracy: true }); } };
const panel = $('panel'); $('panelb').onclick = () => { panel.hidden = false; };
let backs = 0; window.appBack = () => { backs++; const open = !panel.hidden; panel.hidden = true; log('appBack', null, `call ${backs}, ${open ? 'closed the panel' : 'nothing to close'}`); return open; };
document.addEventListener('visibilitychange', () => log('visibility', null, document.visibilityState));
document.addEventListener('click', e => { if (e.target.id) log('click', null, e.target.id); }, true);
const all = Object.values(results), failed = Object.keys(results).filter(k => results[k].ok === false);
log('summary', !failed.length, `${all.filter(r => r.ok).length} passed, ${failed.length} failed ${failed.join(' ')}`);

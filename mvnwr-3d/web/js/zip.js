// Reads single files out of a .zip archive of any size without loading all of it, for the copy that Google makes of a photo library.
// Also packs one text into a new archive, because claude.ai does not save files with the ending .gpx.
const TAIL = 66000;

async function bytes(file, from, to) {
  return new DataView(await file.slice(from, to).arrayBuffer());
}

/** The list of files in the archive: [{ name, method, packed, size, at }] */
export async function listZip(file) {
  const start = Math.max(0, file.size - TAIL), d = await bytes(file, start, file.size);
  let e = d.byteLength - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(file.name + ' is not a complete .zip file');
  let count = d.getUint16(e + 10, true), size = d.getUint32(e + 12, true), at = d.getUint32(e + 16, true);
  if (count === 0xffff || size === 0xffffffff || at === 0xffffffff) {              // larger than 4 GB, or more than 65,535 files
    const l = e - 20;
    if (l < 0 || d.getUint32(l, true) !== 0x07064b50) throw new Error(file.name + ' is not a complete .zip file');
    const z = await bytes(file, Number(d.getBigUint64(l + 8, true)), Number(d.getBigUint64(l + 8, true)) + 56);
    count = Number(z.getBigUint64(32, true)); size = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true));
  }
  const c = await bytes(file, at, at + size), names = new TextDecoder(), list = [];
  for (let i = 0, p = 0; i < count && p + 46 <= c.byteLength; i++) {
    if (c.getUint32(p, true) !== 0x02014b50) break;
    const n = c.getUint16(p + 28, true), x = c.getUint16(p + 30, true), k = c.getUint16(p + 32, true);
    const f = { method: c.getUint16(p + 10, true), packed: c.getUint32(p + 20, true), size: c.getUint32(p + 24, true), at: c.getUint32(p + 42, true), name: names.decode(new Uint8Array(c.buffer, p + 46, n)) };
    for (let q = p + 46 + n, end = q + x; q + 4 <= end;) {                          // large numbers stand in an extra field, only those that did not fit
      const id = c.getUint16(q, true), len = c.getUint16(q + 2, true);
      if (id === 1) {
        let o = q + 4;
        for (const key of ['size', 'packed', 'at']) if (f[key] === 0xffffffff && o + 8 <= q + 4 + len) { f[key] = Number(c.getBigUint64(o, true)); o += 8; }
      }
      q += 4 + len;
    }
    list.push(f);
    p += 46 + n + x + k;
  }
  return list;
}

/** The text of one of them. */
export async function readText(file, f) {
  const h = await bytes(file, f.at, f.at + 30);
  if (h.getUint32(0, true) !== 0x04034b50) throw new Error('A file in the archive is damaged');
  const from = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = file.slice(from, from + f.packed);
  if (f.method === 0) return part.text();
  if (f.method !== 8) throw new Error('A file in the archive is packed in an unknown way');
  return new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}

/** Can this browser unpack such archives? Chrome and Android System WebView can since version 103. */
export function canUnpack() {
  try { return Boolean(new DecompressionStream('deflate-raw')); } catch { return false; }
}

/** An archive with one text in it. */
export function packText(name, text) {
  const enc = new TextEncoder(), data = enc.encode(text), n = enc.encode(name), now = new Date();
  let crc = -1;
  for (const b of data) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? crc >>> 1 ^ 0xedb88320 : crc >>> 1;
  }
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  const numbers = (...list) => {                                                    // [size in bytes, value], ...
    const d = new DataView(new ArrayBuffer(list.reduce((a, [size]) => a + size, 0)));
    let at = 0;
    for (const [size, v] of list) { if (size === 2) d.setUint16(at, v, true); else d.setUint32(at, v >>> 0, true); at += size; }
    return d;
  };
  const same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, ~crc], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
  const head = numbers([4, 0x04034b50], ...same), list = numbers([4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, 0]);
  const end = numbers([4, 0x06054b50], [2, 0], [2, 0], [2, 1], [2, 1], [4, list.byteLength + n.length], [4, head.byteLength + n.length + data.length], [2, 0]);
  return new Blob([head, n, data, list, n, end], { type: 'application/zip' });
}

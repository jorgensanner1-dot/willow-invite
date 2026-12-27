// Keeps what the person makes (notes, routes, positions of photos): in the Android app as files of the app, see Keeper.java,
// in a browser in the browser's own database. Nothing of it leaves the device.
import { packText } from './zip.js';

const phone = window.Keeper || null, memory = new Map();
const others = !phone && window.BroadcastChannel ? new BroadcastChannel('mvnwr-mine') : null;      // the same page in another window
let base = null;

/** `f` hears the name of what another window of this page has just kept. */
export const whenOthersSave = f => { if (others) others.onmessage = e => f(e.data); };

function database() {
  base = base || new Promise((yes, no) => {
    const r = indexedDB.open('mvnwr-mine', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('texts');
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
  return base;
}
async function table(mode, f) {
  const t = (await database()).transaction('texts', mode), r = f(t.objectStore('texts'));
  return new Promise((yes, no) => { t.oncomplete = () => yes(r.result); t.onerror = t.onabort = () => no(t.error); });
}

/** What was kept under this name, or `otherwise`. */
export async function load(name, otherwise = null) {
  let text;
  try {
    text = phone ? phone.load(name) : await table('readonly', s => s.get(name));
  } catch {                                       // private mode
    text = memory.get(name);
  }
  if (!text) return otherwise;
  try {
    return JSON.parse(text);
  } catch (e) {                                   // never seen so far; what is left of it stays, so that nothing overwrites it
    console.error('damaged: ' + name, e);
    const copy = name + '-damaged-' + Date.now().toString(36);
    if (phone) phone.save(copy, text);
    else await table('readwrite', s => s.put(text, copy)).catch(() => {});
    return otherwise;
  }
}

/** Keeps a value; null deletes it. Says false when there was no room for it. */
export async function save(name, value) {
  const text = value === null ? null : JSON.stringify(value);
  try {
    if (phone) return phone.save(name, text);
    await table('readwrite', s => (text === null ? s.delete(name) : s.put(text, name)));
    if (others) others.postMessage(name);
    return true;
  } catch {
    if (text === null) memory.delete(name);
    else memory.set(name, text);
    return false;
  }
}

/** Gives a text to the person: `to` is 'file' (saved where they choose) or 'app' (sent to another app of the phone). An Error has words for them. */
export async function giveOut(name, text, to) {
  if (phone) return to === 'app' ? phone.send(name, text) : phone.saveFile(name, text);
  if (window.claude && window.claude.use) {                                         // on claude.ai the page around this one saves the files
    const host = await Promise.race([window.claude.use('downloads'), new Promise(ok => { setTimeout(ok, 9000, null); })]).catch(() => null);
    if (!host) throw new Error('No file can be saved here. Open this page in a browser at claude.ai');
    try {
      await host.save({ filename: name.replace(/\.gpx$/, '') + '.zip', data: packText(name, text) });
    } catch (e) {
      if (e.code !== 'declined') throw new Error(e.code === 'host_unavailable' ? 'The Claude app cannot save files. Open this page in a browser' : 'The file could not be saved. Please try again');
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/gpx+xml' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

/** Lets the person choose files. */
export function chooseFiles(accept, multiple) {
  return new Promise(yes => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = phone ? '' : accept;
    i.multiple = Boolean(multiple);
    i.hidden = true;
    i.onchange = () => { yes([...i.files]); i.remove(); };
    i.oncancel = () => { yes([]); i.remove(); };
    document.body.append(i);
    i.click();
  });
}

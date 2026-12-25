// Saves the whole log on this phone, twice: localStorage (instant) and IndexedDB (backup copy).
// On open, the newer copy wins.
import { blankState } from './rules.js';

const KEY = 'ppl-log';
let failed = false;

function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(KEY, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('s');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
let dbp;
const db = () => (dbp ??= idb().catch(() => null));

async function readDb() {
  const d = await db();
  if (!d) return null;
  return new Promise((ok) => {
    const r = d.transaction('s').objectStore('s').get('state');
    r.onsuccess = () => ok(r.result ?? null);
    r.onerror = () => ok(null);
  });
}

const parse = (t) => { try { const s = JSON.parse(t); return s && s.v === 1 ? s : null; } catch { return null; } };

export async function load() {
  let a = null;
  try { a = parse(localStorage.getItem(KEY)); } catch { /* storage blocked */ }
  const b = parse(await Promise.race([readDb().catch(() => null), new Promise((r) => setTimeout(r, 1500, null))]));
  const best = !a ? b : !b ? a : b.rev > a.rev ? b : a;
  const base = blankState();
  if (!best) return base;
  return { ...base, ...best, settings: { ...base.settings, ...best.settings, ramadan: { ...base.settings.ramadan, ...best.settings?.ramadan } } };
}

export function save(state, onFail) {
  state.rev++;
  const text = JSON.stringify(state);
  let ok = false;
  try { localStorage.setItem(KEY, text); ok = true; } catch { /* full or blocked */ }
  db().then((d) => {
    if (!d) throw new Error('no db');
    return new Promise((res, rej) => {
      const t = d.transaction('s', 'readwrite');
      t.objectStore('s').put(text, 'state');
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }).then(() => { failed = false; }).catch(() => { if (!ok && !failed) { failed = true; onFail(); } });
}

export function onOtherTab(fn) {
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { const s = parse(e.newValue); if (s) fn(s); } });
}

// Returns 'shared', 'saved' or 'cancelled'.
export async function exportFile(state, date) {
  const clean = { ...state, active: null };
  const file = new File([JSON.stringify(clean, null, 1)], `gym-log-${date}.json`, { type: 'application/json' });
  const phone = matchMedia('(pointer: coarse)').matches;
  if (phone && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return 'saved';
}

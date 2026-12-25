// The rest chime and the lock screen countdown.
// iPhones mute Web Audio on silent and can leave it dead in home screen apps, and they freeze timers
// when the phone locks. So the rest is an ordinary audio track: silence for as long as the rest lasts,
// then the chime. A playing track keeps going when locked and shows on the lock screen with the time left.
const RATE = 8000;
const NOTES = [{ hz: 587, at: 0, peak: 0.2 }, { hz: 880, at: 0.17, peak: 0.2 }]; // two soft notes
export const CHIME_SECONDS = 0.8;

function chimeSamples() {
  const out = new Int16Array(RATE * CHIME_SECONDS);
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (const n of NOTES) {
      const t = i / RATE - n.at;
      if (t > 0) v += n.peak * Math.min(1, t / 0.012) * Math.exp(-t * 7) * Math.sin(2 * Math.PI * n.hz * t);
    }
    out[i] = v * Math.min(1, (out.length - i) / 400) * 32767; // fades to nothing, no click at the end
  }
  return out;
}

export function track(seconds, chime) {
  const quiet = Math.max(0, Math.round(seconds * RATE));
  const tail = chime ? chimeSamples() : new Int16Array(RATE / 10);
  const bytes = (quiet + tail.length) * 2;
  const head = new DataView(new ArrayBuffer(44));
  const word = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); head.setUint32(4, 36 + bytes, true); word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, RATE, true); head.setUint32(28, RATE * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  word(36, 'data'); head.setUint32(40, bytes, true);
  return new Blob([head.buffer, new ArrayBuffer(quiet * 2), tail], { type: 'audio/wav' });
}

const media = globalThis.navigator?.mediaSession;
let el, url, key = null, now = null, playing = false, rang = false, held = false;

function play(blob) {
  if (!el) {
    el = new Audio();
    el.addEventListener('ended', () => {
      if (!now?.lock || !key) return;
      rang = true;
      label('Rest over', now.next);
    });
  }
  const old = url;
  url = URL.createObjectURL(blob);
  el.src = url;
  if (old) URL.revokeObjectURL(old);
  return el.play();
}
function label(title, artist) {
  if (!media || typeof MediaMetadata === 'undefined') return;
  media.metadata = new MediaMetadata({ title, artist, album: now?.album ?? '', artwork: [{ src: new URL('./icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }] });
}
// "ambient" plays over other apps' music. "auto" is a normal track: it takes over the lock screen and ignores the silent switch.
function mix(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* older phones */ } }

// Call after every tap while resting. Phones only let a tap start sound, so a failed start is retried on the next tap.
// r: { end, title, next, album, lock, chime }
export function rest(r) {
  const k = `${r.end}|${r.lock}|${r.chime}`;
  const text = now && now.title === r.title && now.next === r.next;
  now = r;
  if (k === key) { if (!text && r.lock) label(r.title, r.next); return; }
  key = k; playing = rang = held = false;
  mix(r.lock ? 'auto' : 'ambient');
  if (!r.lock && !r.chime) return;
  if (r.lock) label(r.title, r.next);
  // Without the lock screen, a blip of silence now earns permission to play the chime later.
  play(r.lock ? track((r.end - Date.now()) / 1000, r.chime) : track(0, false))
    .then(() => { if (k === key) playing = true; }, () => { if (k === key) key = null; });
}

// The rest just ended with the app open. Normally the chime is already in the track.
export function due(end) {
  if (!now || now.end !== end || !now.chime) return;
  if (now.lock && playing && (rang || !el.paused)) return;
  play(track(0, true)).catch(() => {});
}

export function stop() {
  if (!key && !now) return;
  key = now = null;
  if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
  if (url) { URL.revokeObjectURL(url); url = null; }
  if (media) { media.metadata = null; }
}

// True when a call or another app cut the countdown off, not the person.
export const cutOff = () => !!(key && now?.lock && playing && !rang && !held && el?.paused);
export function again() { key = null; held = false; }

export function test(lock) { again(); mix(lock ? 'auto' : 'ambient'); return play(track(0.1, true)); }

export function controls({ skip, resume }) {
  if (!media) return;
  const on = (name, fn) => { try { media.setActionHandler(name, fn); } catch { /* not offered here */ } };
  on('nexttrack', skip);
  on('pause', () => { held = true; el?.pause(); });
  on('play', () => { again(); resume(); });
}

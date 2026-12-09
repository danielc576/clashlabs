/* WebAudio. The core: UI clicks; the fight sounds (clips in assets/sfx) are in sfx.js (lazy). tap() feeds the video. */
let ctx = null, master = null, out = null, taps = [], fx = null, loading = null, stale = false, warm = null;
const resets = [];
const KEY = 'cl-sound';

function on() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  out = ctx.createDynamicsCompressor();
  out.threshold.value = -16; out.ratio.value = 4;
  master.connect(out); out.connect(ctx.destination);
  // iOS: a call, the lock screen or another app interrupts the context; a resumed one sometimes stays silent
  const c = ctx;
  c.onstatechange = () => { if (c === ctx && c.state !== 'running') stale = true; };
  return ctx;
}
/** Only a tap may restart audio on iOS: after an interruption, build a fresh context (decoded clips carry over). */
function wake() {
  if (!on()) return;
  if (!ctx) { Sound.unlock(); return; } // the first tap anywhere: start audio and fetch this matchup's clips
  if (ctx.state === 'running' && !stale) return;
  if (stale || ctx.state === 'interrupted') {
    ctx.close().catch(() => {}); // the old one, interrupted
    ctx = null; stale = false; taps = [];
    ensure();
    for (const f of resets) f();
  } else ctx.resume().catch(() => {});
}
for (const k of ['pointerdown', 'touchend', 'keydown']) addEventListener(k, wake, { capture: true, passive: true });
export const onReset = (f) => resets.push(f);
export const au = () => ({ ctx, master });

export function noiseBuffer(sec) {
  const n = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3.5; }
  return b;
}

export function tone(type, f0, f1, dur, vol, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

const CORE = {
  click() { tone('square', 900, 700, 0.04, 0.05); },
  pick() { tone('triangle', 700, 1100, 0.08, 0.1); }
};
const load = () => loading || (loading = import('./sfx.js').then((m) => { fx = m.FX; if (warm) fx.prep(warm); }).catch(() => { loading = null; }));

export const Sound = {
  get enabled() { return on(); },
  set enabled(v) {
    try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* private mode */ }
    if (!v && fx) fx.stop();
  },
  unlock() { if (!on()) return; const c = ensure(); if (c && c.state !== 'running') c.resume().catch(() => {}); load(); },
  /** Fetch a matchup's clips ahead of FIGHT (once sound is on), so a slow connection doesn't skip the face-off. */
  warm(o) { warm = o; if (fx && on()) fx.prep(o); },
  play(name, arg) {
    if (!on()) return;
    const c = ensure();
    if (!c) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    const run = (set) => { try { if (set && set[name]) set[name](arg); } catch { /* audio is optional */ } };
    if (CORE[name]) run(CORE);
    if (fx) run(fx); else load().then(run);
  },
  tap() {
    const c = ensure();
    if (!c || !c.createMediaStreamDestination) return null;
    const d = c.createMediaStreamDestination();
    out.connect(d);
    taps.push(d);
    return d.stream;
  },
  untap() { for (const d of taps) { try { out.disconnect(d); } catch { /* already gone */ } } taps = []; }
};

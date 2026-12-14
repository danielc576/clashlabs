/*
 * SoundEngine: every arcade sound is synthesised with the Web Audio API. No audio files.
 *   SoundEngine.unlock()          call inside a tap: browsers only start audio after one
 *   SoundEngine.play(name, opts)  drumroll, go, bonk, slap, pop, yeet, gasp, boom, airhorn, fanfare, sting, chime, lose, click, pick
 *   SoundEngine.stopAll()         cut everything (skip, new fight, mute)
 *   SoundEngine.tap() / untap()   the mix as a MediaStream, for the clip recorder
 * The mute setting is kept in localStorage (cl-sound).
 */
const KEY = 'cl-sound';
let ctx = null, bus = null, out = null, taps = [], stale = false, hits = 0;
let live = new Set();

const isOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  bus = ctx.createGain(); bus.gain.value = 0.6;
  out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5;
  bus.connect(out); out.connect(ctx.destination);
  // iOS interrupts the context for a call or the lock screen, and a resumed one can stay silent
  const c = ctx;
  c.onstatechange = () => { if (c === ctx && c.state !== 'running') stale = true; else if (c === ctx) stale = false; };
  return ctx;
}
/** Only a tap may start audio. After an interruption, build a fresh context. */
function wake() {
  if (!isOn() || !ctx || ctx.state === 'running') return;
  if (ctx.state === 'interrupted' || (stale && live.size === 0 && !taps.length)) { ctx.close().catch(() => {}); ctx = null; stale = false; noise = null; live = new Set(); ensure(); }
  if (ctx) ctx.resume().catch(() => {});
}
for (const k of ['pointerdown', 'touchend', 'keydown']) addEventListener(k, wake, { capture: true, passive: true });

// ------------------------------------------------------------------ building blocks
const track = (n) => { live.add(n); n.onended = () => live.delete(n); return n; };
/** A volume envelope: attack to v, then a fall to silence at the end. */
function env(t, v, dur, attack = 0.005) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}
/** An oscillator sliding from f0 to f1. */
function osc(type, f0, f1, t, dur, v, { attack, to = bus, detune = 0 } = {}) {
  const o = track(ctx.createOscillator()), g = env(t, v, dur, attack);
  o.type = type; o.detune.value = detune;
  o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur * 0.92);
  o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.03);
  return o;
}
let noise = null;
function hiss(t, dur, v, { type = 'bandpass', f0 = 1500, f1 = f0, q = 1, attack } = {}) {
  if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = track(ctx.createBufferSource()), f = ctx.createBiquadFilter(), g = env(t, v, dur, attack);
  s.buffer = noise; s.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.03);
}
const vary = (k = 0.35) => 1 + (Math.random() - 0.5) * 2 * k;

// ------------------------------------------------------------------ the sounds
const FX = {
  click(t) { osc('square', 900, 640, t, 0.045, 0.16); },
  pick(t) { osc('triangle', 520, 1040, t, 0.09, 0.25); osc('triangle', 780, 1560, t + 0.05, 0.08, 0.15); },
  /** Snare roll that speeds up, gets louder and climbs in pitch. o.dur: seconds until the bell. */
  drumroll(t, { dur = 1.4 } = {}) {
    for (let x = 0; x < dur;) {
      const k = x / dur;
      hiss(t + x, 0.07, 0.1 + k * 0.28, { type: 'highpass', f0: 1600 + k * 2200 });
      osc('triangle', 170 + k * 130, 90 + k * 70, t + x, 0.07, 0.12 + k * 0.2);
      x += 0.075 - k * 0.042;
    }
    osc('sawtooth', 110, 440, t, dur, 0.07, { attack: dur * 0.9 });
  },
  go(t) { for (const d of [0, 0.13]) for (const [f, v] of [[830, 0.3], [1245, 0.16], [2090, 0.09]]) osc('sine', f, f * 0.995, t + d, 0.9, v); hiss(t, 0.05, 0.3, { type: 'highpass', f0: 3000 }); },
  /** Cartoon coconut knock: a fast pitch drop, different every time. o.size 0..1: bigger is lower. */
  bonk(t, { size = 0.4 } = {}) { const f = (760 - size * 480) * vary(); osc('sine', f, f * 0.42, t, 0.15, 0.5); osc('triangle', f * 2.4, f * 0.9, t, 0.05, 0.25); hiss(t, 0.025, 0.25, { f0: 2400 }); },
  slap(t) { hiss(t, 0.09, 0.6, { type: 'highpass', f0: 1400 * vary(0.2) }); osc('sine', 420, 130, t, 0.06, 0.3); },
  pop(t) { const f = 380 * vary(0.45); osc('sine', f, f * 2.9, t, 0.07, 0.4); },
  clang(t) { const f = 520 * vary(0.15); for (const [m, v] of [[1, 0.22], [2.76, 0.17], [5.4, 0.09], [8.9, 0.05]]) osc('square', f * m, f * m * 0.99, t, 0.45, v * 0.6); },
  boing(t) { const o = osc('sine', 170, 330, t, 0.42, 0.4), l = track(ctx.createOscillator()), g = ctx.createGain(); l.frequency.value = 17; g.gain.value = 70; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + 0.45); },
  yeet(t) { osc('sine', 420, 1700, t, 0.5, 0.2, { attack: 0.02 }); hiss(t, 0.35, 0.14, { f0: 700, f1: 3500 }); },
  /** The plot twist: a breath in, then a minor synth stab with a shimmer on top. */
  gasp(t) {
    hiss(t, 0.3, 0.35, { f0: 700, f1: 3200, q: 2.5, attack: 0.24 });
    const s = t + 0.3;
    for (const f of [146.8, 220, 349.2, 466.2]) for (const d of [-9, 9]) osc('sawtooth', f, f, s, 1.2, 0.1, { detune: d });
    osc('sine', 73.4, 55, s, 1.1, 0.5);
    for (let i = 0; i < 7; i++) osc('sine', 1400 * 1.19 ** i, 1400 * 1.19 ** i, s + 0.05 + i * 0.055, 0.5, 0.06);
  },
  whoosh(t) { hiss(t, 0.45, 0.3, { f0: 300, f1: 2600, q: 1.4, attack: 0.2 }); },
  boom(t) { osc('sine', 155, 28, t, 1.5, 1.1); osc('triangle', 80, 30, t, 0.8, 0.6); hiss(t, 0.7, 0.6, { type: 'lowpass', f0: 1400, f1: 90 }); },
  airhorn(t) {
    const blast = (s, d) => { for (const f of [466.2, 554.4, 698.5]) for (const c of [-14, 12]) osc('sawtooth', f * 0.94, f, s, d, 0.1, { attack: 0.02, detune: c }); };
    blast(t, 0.17); blast(t + 0.21, 0.17); blast(t + 0.42, 0.75);
  },
  fanfare(t) { [[523.3, 0], [659.3, 0.13], [784, 0.26], [1046.5, 0.42]].forEach(([f, d], i) => { for (const [type, m, v] of [['square', 1, 0.2], ['triangle', 2, 0.22], ['sawtooth', 0.5, 0.13]]) osc(type, f * m, f * m, t + d, i === 3 ? 0.9 : 0.16, v); }); },
  /** The site's signature "bling", always the same three notes, so people learn it. */
  sting(t) { osc('triangle', 1047, 1047, t, 0.09, 0.2); osc('triangle', 1319, 1319, t + 0.075, 0.09, 0.2); for (const [f, v, d] of [[1568, 0.3, 1.4], [784, 0.18, 1.1], [3136, 0.05, 0.5]]) osc('sine', f, f, t + 0.15, d, v); },
  /** First discovery: a glittering run up. */
  chime(t) { [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => { osc('sine', f, f, t + i * 0.07, 0.6, 0.18); osc('triangle', f * 2, f * 2, t + i * 0.07, 0.25, 0.06); }); },
  lose(t) { [392, 370, 349, 311].forEach((f, i) => osc('sawtooth', f, i === 3 ? f * 0.86 : f, t + i * 0.24, i === 3 ? 0.8 : 0.22, 0.3)); },
  cheer(t) { hiss(t, 2.2, 0.3, { f0: 1100, f1: 1500, q: 0.6, attack: 0.3 }); for (let i = 0; i < 6; i++) osc('sine', 700 * vary(0.3), 1300 * vary(0.3), t + 0.1 + i * 0.16, 0.35, 0.035); }
};

export const SoundEngine = {
  get muted() { return !isOn(); },
  set muted(v) {
    try { localStorage.setItem(KEY, v ? 'off' : 'on'); } catch { /* private mode */ }
    if (v) SoundEngine.stopAll(); else SoundEngine.unlock();
  },
  unlock() { if (!isOn()) return; const c = ensure(); if (c && c.state !== 'running') c.resume().catch(() => {}); },
  play(name, opts) {
    if (!isOn() || !FX[name] || !ensure()) return;
    if (ctx.state !== 'running') { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) ctx.resume().catch(() => {}); else return; }
    // a swarm lands dozens of hits a second: keep it punchy instead of a wall of noise
    if (name === 'bonk' || name === 'pop' || name === 'slap') { if (hits > 4) return; hits++; setTimeout(() => { hits--; }, 110); }
    try { FX[name](ctx.currentTime + 0.005, opts || {}); } catch { /* sound is optional */ }
  },
  stopAll() { for (const n of live) { try { n.stop(); } catch { /* already over */ } } live.clear(); },
  tap() {
    const c = ensure();
    if (!c || !c.createMediaStreamDestination) return null;
    const d = c.createMediaStreamDestination();
    out.connect(d); taps.push(d);
    return d.stream;
  },
  untap() { for (const d of taps) { try { out.disconnect(d); } catch { /* already gone */ } } taps = []; }
};

/** The arena's events as sounds (the page and the clip recorder both use it). */
let yeetAt = 0;
export function arenaSound(k, d = {}) {
  const S = SoundEngine, play = S.play;
  if (k === 'ready') { S.stopAll(); play('drumroll', { dur: 1.45 }); }
  else if (k === 'go') play('go');
  else if (k === 'hit') { if (d.e && d.e.panned) play('clang'); else { const r = Math.random(); play(r < 0.55 ? 'bonk' : r < 0.8 ? 'slap' : 'pop', { size: d.size }); } }
  else if (k === 'heave') { play('bonk', { size: 0.95 }); play('whoosh'); }
  else if (k === 'step') play('pop');
  else if (k === 'sweep') { play('bonk', { size: 1 }); play('slap'); }
  else if (k === 'yeet') { const now = Date.now(); if (now - yeetAt > 420) { yeetAt = now; play('yeet'); } }
  else if (k === 'twist') { if (d.real) { S.stopAll(); play('gasp'); } else { play('whoosh'); play('boing'); } }
  else if (k === 'climax') play('drumroll', { dur: 1.35 });
  else if (k === 'boom') play('boom');
  else if (k === 'ko') { S.stopAll(); play('boom'); play('yeet'); play('airhorn'); }
  else if (k === 'win' || k === 'skip') { if (k === 'skip') S.stopAll(); play('fanfare'); play('sting'); play('cheer'); }
}

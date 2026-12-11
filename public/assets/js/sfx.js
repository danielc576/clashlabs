/*
 * The fight sounds, loaded on the first tap (audio.js keeps only the UI clicks, for the first-visit budget).
 * Recorded clips (CC0 / public domain / CC BY, credited in about.html and assets/sfx/CREDITS.md) for the
 * crowd, the bell, hits, falls and every character's voice; prep() fetches only what a fight needs.
 * Synthesised: the signature "bling" (sting), the same three notes on every win, Daily, quiz and unlock so
 * people learn it, and the unlock panel's pips.
 */
import { au, noiseBuffer, onReset } from './audio.js';

const A = () => au().ctx, bus = () => au().master;
let NB = null;
const nbuf = () => NB || (NB = noiseBuffer(2.5));
const R = Math.random;

/** An envelope: silence, a quick rise to vol, a fall back to silence after dur. */
function env(g, t, vol, dur, attack = 0.008) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function osc(type, f0, f1, t, dur, vol, dest = bus(), attack) {
  const o = A().createOscillator(), g = A().createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  env(g, t, vol, dur, attack);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
/** Filtered noise: type is a biquad type, f0 → f1 sweeps the filter. */
function nz(t, dur, vol, type, f0, f1 = f0, q = 1, dest = bus(), attack) {
  const s = A().createBufferSource(), f = A().createBiquadFilter(), g = A().createGain();
  s.buffer = nbuf(); s.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, vol, dur, attack);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, R() * 2); s.stop(t + dur + 0.05);
}
/** An FM bell: ratio 2 is a warm chime. */
function bell(f, t, dur, vol, ratio = 2, bright = 2.2) {
  const c = A().createOscillator(), m = A().createOscillator(), mg = A().createGain(), g = A().createGain();
  c.frequency.value = f; m.frequency.value = f * ratio;
  mg.gain.setValueAtTime(f * bright, t); mg.gain.exponentialRampToValueAtTime(1, t + dur);
  m.connect(mg); mg.connect(c.frequency);
  env(g, t, vol, dur, 0.004);
  c.connect(g); g.connect(bus()); c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
}
const now = (d = 0) => A().currentTime + d;

// ------------------------------------------------------------------ the clips
const DIR = new URL('../sfx/', import.meta.url).href, BEDS = ['murmur', 'roar'];
const buf = {}, wait = {};
let pend = [];
/** A bed loops: cut the encoder padding and cross-fade the last 0.8 s into the start, so there is no seam. */
function loopify(b) {
  const sr = b.sampleRate, P = Math.round(0.06 * sr), X = Math.round(0.8 * sr), L = b.length - 2 * P - X;
  if (L < sr) return b;
  const src = b.getChannelData(0), o = A().createBuffer(1, L, sr), d = o.getChannelData(0);
  for (let i = 0; i < L; i++) {
    const v = src[P + i];
    if (i < X) { const a = (i / X) * Math.PI / 2; d[i] = v * Math.sin(a) + src[P + L + i] * Math.cos(a); } else d[i] = v;
  }
  return o;
}
function get(n) {
  if (!n) return Promise.resolve();
  return wait[n] || (wait[n] = fetch(DIR + n + '.mp3')
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((a) => new Promise((ok, no) => A().decodeAudioData(a, ok, no)))
    .then((b) => { buf[n] = BEDS.includes(n) ? loopify(b) : b; })
    .catch(() => { delete wait[n]; }));
}
/** Play clip n in d s: vol, rate (pitch and speed), len cuts it short with a fade. A clip not loaded yet is skipped (and fetched). */
function clip(n, { d = 0, vol = 1, rate = 1, len = 0, loop = false, dest = bus() } = {}) {
  const b = buf[n];
  if (!b) { get(n); return null; }
  const s = A().createBufferSource(), g = A().createGain(), t = now(d);
  s.buffer = b; s.loop = loop; s.playbackRate.value = rate;
  g.gain.value = vol;
  if (len) { g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len); }
  s.connect(g); g.connect(dest); s.start(t);
  if (len) s.stop(t + len + 0.02);
  if (d > 0.5) pend.push([s, t]);
  return { s, g };
}

// ------------------------------------------------------------------ the crowd: a murmur at the face-off, a roar in the fight
const bed = {};
function crowdTo(n, level, time = 0.5) {
  let c = bed[n];
  if (!c) { if (level <= 0.001) return; c = clip(n, { vol: 0.0001, loop: true }); if (!c) return; bed[n] = c; }
  const p = c.g.gain, t = now();
  p.cancelScheduledValues(t); p.setValueAtTime(Math.max(0.0001, p.value), t); p.exponentialRampToValueAtTime(Math.max(0.0001, level), t + time);
}
onReset(() => { for (const n of BEDS) delete bed[n]; pend = []; }); // a fresh context: the old one's nodes are gone
/** Drop the clips scheduled for later (a skip, or the result came first). */
function cut() { const t = now(); for (const [s, at] of pend) if (at > t) { try { s.stop(); } catch { /* not started */ } } pend = []; }
function crowdOff(fade = 1.6) {
  for (const n of BEDS) {
    const c = bed[n];
    if (!c) continue;
    delete bed[n];
    const p = c.g.gain, t = now();
    p.cancelScheduledValues(t); p.setValueAtTime(Math.max(0.0001, p.value), t); p.exponentialRampToValueAtTime(0.0001, t + fade);
    c.s.stop(t + fade + 0.05);
  }
}

// ------------------------------------------------------------------ character voices
// [clip, pitch]: heavier fighters of a kind sound lower; a clip shared by kinds is pitched to fit (a lion is a
// tiger a little lower, a T. rex a tiger far lower). Humans have no call (the crowd cheers for them) but cry out when hurt.
const VOICE = {
  toddler: ['baby'], kid: ['kid'], grandma: ['woman', 0.88], woman: ['woman'], man: ['man'], gymbro: ['man', 0.97], mma: ['man', 0.94],
  lineman: ['man', 0.86], sumo: ['man', 0.85], strongman: ['man', 0.84], viking: ['man', 0.92], knight: ['man', 0.93], ninja: ['man', 1.06],
  gladiator: ['man', 0.92], firefighter: ['man', 0.95], chicken: ['hen'], goose: ['goose'], cat: ['cat'], dog: ['dog'], penguin: ['penguin'],
  wolf: ['wolf'], chimp: ['chimp'], gorilla: ['gorilla'], lion: ['tiger', 0.86], tiger: ['tiger'], cheetah: ['hiss', 0.92], grizzly: ['bear'],
  polarbear: ['bear', 0.9], panda: ['goat', 0.82], horse: ['horse'], bull: ['bull'], hippo: ['bear', 0.72], rhino: ['bull', 0.7],
  elephant: ['elephant'], trex: ['tiger', 0.56], mammoth: ['elephant', 0.82], jaguar: ['tiger', 1.08], croc: ['hiss', 0.62], honeybadger: ['hiss', 1.2], leopard: ['tiger', 1.14]
};
const HUMAN = ['toddler', 'kid', 'grandma', 'woman', 'man', 'gymbro', 'mma', 'lineman', 'sumo', 'strongman', 'viking', 'knight', 'ninja', 'gladiator', 'firefighter'];
const HURT = { chicken: 'henfright' };
const clipsOf = (id) => { const v = VOICE[id]; return v ? [v[0], HURT[id]] : []; };
/**
 * A side's voice. mood: call (face-off, win), hurt (a hit, a knock-down: higher and cut short, a yelp) or lose (the
 * loser's full cry, just before the result) or effort (mid-fight: humans strain, animals call). A crowd of n gets
 * 2 or 3 overlapping voices.
 */
function voice(o, mood = 'call', d = 0, vol = 0.9) {
  const id = o && o.id, v = VOICE[id];
  if (!v || (mood === 'call' && HUMAN.includes(id))) return;
  if (mood === 'effort') mood = HUMAN.includes(id) ? 'lose' : 'call';
  const n = (mood !== 'call' && HURT[id]) || v[0], k = v[1] || 1, hurt = mood === 'hurt' && !HUMAN.includes(id);
  const voices = o.n >= 20 ? 3 : o.n > 1 ? 2 : 1;
  for (let i = 0; i < voices; i++) {
    clip(n, { d: d + (i ? 0.07 + R() * 0.22 : 0), vol: vol / Math.sqrt(voices) * (i ? 0.7 : 1), rate: k * (hurt ? 1.18 : mood === 'lose' && !HUMAN.includes(id) ? 0.94 : 1) * (i ? 0.94 + R() * 0.12 : 1), len: hurt ? 0.5 : 0 });
  }
}
let lastYelp = 0, lastHit = 0;
const BODY = ['charge', 'lift', 'seesaw', 'brawl', 'wall'];

export const voiceOf = (id) => VOICE[id], clipNames = () => [...new Set(Object.values(VOICE).map((v) => v[0]).concat(Object.values(HURT), BEDS, ['bell', 'cheer', 'clap', 'buzzer', 'whoosh', 'punch1', 'punch2', 'punch3', 'punch4', 'fall1', 'fall2']))];
export const FX = {
  /**
   * Fetch what a fight needs before it starts: { ids, test, res, done }. done() runs when all are in (or failed),
   * so the video export can wait for them.
   */
  prep(o = {}) {
    const r = o.res || {}, need = ['murmur', 'roar', 'bell', 'whoosh', 'cheer'];
    for (const id of o.ids || []) need.push(...clipsOf(id));
    if (BODY.includes(o.test)) need.push('fall1', 'fall2');
    if (o.test === 'brawl') need.push('punch1', 'punch2', 'punch3', 'punch4');
    if (r.winner === 'draw') need.push('clap');
    if (r.dq || r.winner === 'none') need.push('buzzer');
    Promise.all(need.filter(Boolean).map(get)).then(() => o.done && o.done());
  },
  /** The signature: "ba-da-BLING". Two quick plucks up a major third, then a bright chime with a sub under it. */
  sting(d = 0) {
    const t = now(d);
    osc('triangle', 1047, 1047, t, 0.09, 0.2);
    osc('triangle', 1319, 1319, t + 0.075, 0.09, 0.2);
    bell(1568, t + 0.15, 1.5, 0.34, 2, 2.4);
    bell(784, t + 0.15, 1.1, 0.2, 2, 1.6);
    bell(3136, t + 0.16, 0.5, 0.05, 2, 1);
    osc('sine', 98, 49, t + 0.15, 0.5, 0.45);
  },
  /** Face-off: the crowd murmurs, a whoosh as the camera swings to the side. dur = seconds to the go. */
  ready(dur = 1.3) {
    FX.stop(true);
    crowdTo('murmur', 0.5, 0.6); crowdTo('roar', 0.0001, 0.6);
    clip('whoosh', { d: Math.max(0, dur - 0.45), vol: 0.5 });
  },
  /** The go: the bell, and the murmur becomes a roar. o = { test, dur, A, B }: outside the ring each side strains once mid-way. */
  go(o = {}) {
    clip('bell', { vol: 0.8 });
    if (o.test !== 'brawl' && o.A) { voice(o.A, 'effort', o.dur * 0.38, 0.5); voice(o.B, 'effort', o.dur * 0.56, 0.5); }
    crowdTo('roar', 0.32, 0.5); crowdTo('murmur', 0.15, 1.2);
  },
  punch() {
    const t = now();
    if (t - lastHit < 0.06) return; // a skip fires every hit at once: one is enough
    lastHit = t;
    clip('punch' + (1 + Math.floor(R() * 4)), { vol: 0.85, rate: 0.9 + R() * 0.2 });
  },
  /** The side that took a hit grunts now and then. */
  hurt(o) { if (o && now() - lastYelp > 1.1 && R() < 0.5) { lastYelp = now(); voice(o, 'hurt', 0.03, 0.55); } },
  impact() { clip('fall1', { rate: 0.7 }); clip('punch1', { vol: 0.8, rate: 0.8 }); crowdTo('roar', 0.55, 0.15); setTimeout(() => bed.roar && crowdTo('roar', 0.35, 1.2), 600); },
  thud() { clip('fall2', { vol: 0.8, rate: 0.85 }); },
  /** A climber made it over the wall: the crowd lifts. */
  top() { clip('cheer', { vol: 0.45, rate: 1.05 }); crowdTo('roar', 0.5, 0.2); setTimeout(() => bed.roar && crowdTo('roar', 0.34, 1), 800); },
  /** Somebody went down: a body on the canvas, a yelp (not for every one of a big crowd) and a lift in the crowd. */
  ko(o) {
    clip(R() < 0.5 ? 'fall1' : 'fall2', { vol: 0.8, rate: 0.9 + R() * 0.2 });
    crowdTo('roar', 0.48, 0.2); setTimeout(() => bed.roar && crowdTo('roar', 0.32, 1), 700);
    if (o && now() - lastYelp > 0.35) { lastYelp = now(); voice({ id: o.id, n: 1 }, 'hurt', 0.04, 0.7); }
  },
  /** Just before the result: the side that is about to lose cries out. */
  lose(o) { cut(); if (o) { lastYelp = now() + 1; voice(o, 'lose', 0, 0.85); } },
  /** The win: the signature, the crowd cheers and the winner calls. */
  win(o) {
    cut(); FX.sting(0.05); clip('cheer', { d: 0.12, vol: 0.75 });
    crowdTo('roar', 0.45, 0.2); setTimeout(crowdOff, 900, 2.6);
    if (o) voice(o, 'call', 0.35, 1);
  },
  /** A side's entrance call at the face-off (o = { id, n, d }), or any voice on the sound page (o.mood). */
  call(o) { if (o) voice(o, o.mood || 'call', o.d || 0, o.vol || 0.9); },
  /** A dead heat: polite applause. */
  draw() { cut(); clip('clap', { vol: 0.7 }); crowdOff(1.5); },
  /** Disqualified: the buzzer. */
  dq() { cut(); clip('buzzer', { vol: 0.6 }); crowdOff(1.5); },
  end() {},
  stop(keepCrowd) { cut(); if (!keepCrowd) crowdOff(0.3); },

  // ---------------------------------------------------------------- the unlock panel
  /** One tap on the clicker: a coin pip that climbs with the charge (k = 0..1). */
  tap(k = 0) { const t = now(), f = 520 * Math.pow(2, k * 1.5); osc('square', f, f, t, 0.05, 0.09); osc('triangle', f * 2, f * 2, t + 0.035, 0.07, 0.13); },
  /** A full charge: a quick power-up run. */
  charged() { const t = now(); [523, 659, 784, 1047, 1319].forEach((f, i) => osc('square', f, f, t + i * 0.05, 0.08, 0.07)); bell(2093, t + 0.25, 0.6, 0.08); },
  spin() { const t = now(); nz(t, 3.2, 0.45, 'bandpass', 2500, 400, 1.5, bus(), 0.05); },
  tick() { const t = now(); osc('square', 1800, 1200, t, 0.018, 0.11, bus(), 0.001); },
  /** A prize: the signature, then a shower of coins. */
  jackpot() {
    FX.sting();
    const t = now(0.3);
    for (let i = 0; i < 10; i++) { const f = 1800 + R() * 1400, s = t + i * 0.07 + R() * 0.03; osc('square', f, f, s, 0.04, 0.04); osc('triangle', f * 1.5, f * 1.5, s + 0.03, 0.06, 0.04); }
  }
};

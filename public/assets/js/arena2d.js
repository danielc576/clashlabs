/*
 * The arcade arena: a 2D canvas that plays a fight script (clash.js) as nine seconds of slapstick.
 *
 *   const arena = new Arena(canvas, { onEvent, reduced })
 *   arena.setSize(w, h, dpr); arena.setMatch(A, B, test) the two sides bob about, waiting for a bet
 *   arena.play(makeFight(A, B, seed)); arena.skip()
 *   new Arena(canvas, { manual: true, hook: true })     the clip recorder drives it with renderAt(t)
 *
 * The script decides who wins and when; the arena only acts it out. It steps at a fixed 60 Hz with seeded noise (never
 * Math.random), so the same seed shows the same fight. Distances are world units: the canvas is `this.U` wide.
 * Events: ready, go, hit { size, e }, sweep, yeet, twist, climax, ko, win, end.
 */
import { FACE, TWIST, CLIMAX, KO, END, rng, hash, hpAt, barAt, titleOf, nameOf } from './clash.js';
import * as games from './arena-games.js';
import { fmtCount } from './physics.js';
import { withMod, wordOf, castById } from './memes.js';
import { sprite, rrect, TEAM } from './sprites.js';

const INK = '#17151f', PAPER = '#fff8e7', GOLD = '#ffd23f';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const DT = 1 / 60, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const backOut = (k) => { const c = 1.9, x = clamp(k, 0, 1) - 1; return 1 + (c + 1) * x ** 3 + c * x ** 2; };
const other = (k) => (k === 'A' ? 'B' : 'A');
const BIRDS = new Set(['bird', 'penguin']);

/** Santa hats on the crowd from December 1 to January 6 (?xmas=1 / ?xmas=0 override it). */
export function festive(d = new Date(), q = location.search) {
  const x = new URLSearchParams(q).get('xmas');
  return x ? x === '1' : d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
}
/** How tall a fighter looks: real heights squeezed, so an ant stays visible and a T. rex still towers. */
function visualSize(e) {
  const type = e.look.type, h = Math.max(e.h, e.len * 0.42);
  return clamp(Math.sqrt(h), 0.36, 3.2) * (type === 'quad' ? (e.look.head === 'croc' ? 1 : 1.2) : 1) * (e.mod === 'giant' ? 1.25 : e.mod === 'tiny' ? 0.8 : 1);
}
const halfWidth = (e) => ({ quad: e.look.head === 'croc' ? 0.8 : 0.45, rex: 0.5, vacuum: 0.6, insect: 0.45, ape: 0.42 }[e.look.type] || 0.3);

export class Arena {
  constructor(canvas, { onEvent = () => {}, reduced = false, manual = false, hook = null, watermark = '' } = {}) {
    Object.assign(this, { cv: canvas, c: canvas.getContext('2d'), onEvent, reduced, manual, hook, watermark, w: 0, h: 0, dpr: 1, f: null, t: 0, mode: 'idle', clock: 0, paused: false, offscreen: false });
    this.xmas = festive();
    this.units = []; this.parts = []; this.words = []; this.props = [];
    this.cam = { x: 0, y: 0, z: 1 };
    if (!manual) { this.last = 0; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop); }
  }

  // ---------------------------------------------------------------- set-up
  setSize(w, h, dpr = 1) {
    if (!w || !h || (w === this.w && h === this.h && dpr === this.dpr)) return;
    const oldU = this.U;
    Object.assign(this, { w, h, dpr });
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const ar = w / h;
    this.U = ar > 1.25 ? 1000 : ar > 0.8 ? 760 : 620;
    this.k = w / this.U; this.H = h / this.k;
    // the strip of ground the fighters run on (y of the far and near edge)
    this.g0 = this.H * (this.hook ? 0.64 : 0.63); this.g1 = this.H * (this.hook ? 0.79 : 0.93);
    this.hud = this.hook ? w / 420 : clamp(w / 460, 0.8, 1.5);
    this.crowdBmp = null;
    if (this.units.length) { if (this.mode === 'idle') this.setMatch(this.A, this.B, this.test); else for (const u of this.units) u.x *= this.U / oldU; }
    this.draw(); // a resized canvas is blank until it is drawn again
  }
  setMatch(A, B, test = 'brawl') {
    this.A = A; this.B = B; this.test = test; this.mode = 'idle'; this.f = null; this.t = 0;
    this.deploy(hash(titleOf(A) + titleOf(B)));
    this.draw();
  }
  play(f) {
    this.A = f.A; this.B = f.B; this.f = f; this.test = f.test; this.mode = 'fight'; this.t = 0; this.acc = 0; this.mark = 0;
    this.deploy(hash(titleOf(f.A) + titleOf(f.B)) ^ Math.imul(f.seed + 1, 2654435761));
    this.onEvent('ready', {});
  }
  /** Jump to the result. */
  skip() {
    if (this.mode !== 'fight' || this.t >= END) return;
    const fire = this.onEvent; this.onEvent = () => {};
    while (this.t < END - 0.02) this.step();
    this.onEvent = fire; this.trauma = 0;
    this.onEvent('skip', {});
  }

  /** Line both sides up. */
  deploy(seed) {
    this.R = rng(seed);
    const R = this.R, band = this.g1 - this.g0;
    Object.assign(this, { parts: [], words: [], props: [], trauma: 0, flash: 0, sweepT: 0.3, wordT: 0, rateNow: 1, sim: 0, gravity: 1500, sky: null, koAt: null, focus: null, lastOne: null, hero: null, fx: null, ring: null, hitN: 0, freeze: 0 });
    Object.assign(this.cam, { x: 0, y: 0, z: 1 });
    const max = this.U < 800 ? 58 : 84;
    this.S = {};
    for (const k of ['A', 'B']) {
      const s = this[k], e = withMod(s.e, s.mod);
      const n = s.n <= max * 0.7 ? s.n : Math.round(Math.min(max, max * 0.7 + Math.log10(s.n / (max * 0.7)) * max * 0.12));
      this.S[k] = { e, n, vis: visualSize(e), hw: halfWidth(e), bird: BIRDS.has(e.look.type), solo: n === 1 };
    }
    const { A, B } = this.S;
    // one fighter against a crowd is the star of the show: draw it bigger
    const star = (v) => v * clamp(1.8 / v, 1, 1.9); // a goose needs the help, an elephant doesn't
    if (A.solo && B.n > 6) A.vis = star(A.vis); if (B.solo && A.n > 6) B.vis = star(B.vis);
    const need = A.n * A.vis ** 2 + B.n * B.vis ** 2;
    const big = Math.max(A.vis * (A.solo ? 1 : 0.8), B.vis * (B.solo ? 1 : 0.8));
    const unit = clamp(Math.sqrt((1.25 * this.U * (band + 70)) / need), 40, Math.min(this.U * 0.24, (this.H * (this.hook ? 0.34 : 0.46)) / big));
    this.units = [];
    for (const k of ['A', 'B']) {
      const s = this.S[k], d = k === 'A' ? -1 : 1, size = s.vis * unit;
      s.size = size; s.r = size * s.hw;
      const cols = s.n === 1 ? 1 : Math.max(1, Math.ceil(Math.sqrt(s.n * (this.U * 0.36) / Math.max(90, band * 1.4)))), rows = Math.ceil(s.n / cols);
      const inner = Math.max(s.r * 0.9, this.U * 0.1), outer = this.U * 0.46;
      for (let i = 0; i < s.n; i++) {
        const c = Math.floor(i / rows), r = i % rows;
        const fx = cols === 1 ? 0.45 : c / (cols - 1), fz = rows === 1 ? 0.55 : (r + 0.5) / rows;
        const x0 = d * (lerp(inner, outer, fx) + (s.n > 1 ? (R() - 0.5) * 26 : 0)), z0 = clamp(fz + (s.n > 1 ? (R() - 0.5) * 0.14 : 0), 0.02, 1);
        this.units.push({ k, i, x: x0, z: z0, x0, y: 0, vx: 0, vy: 0, vz: 0, rot: 0, vr: 0, sq: 0, ph: R() * TAU, cool: R() * 0.25, face: -d, a: R() * TAU, dead: false, gone: false, hurt: 0, atk: 0, stun: 0, s: 1, s1: 1, tag: 0, hit: 0, j: 0.85 + R() * 0.3 });
      }
      s.alive = s.n;
    }
    if (this.test !== 'brawl') games.arrange(this);
    // the poses a fight needs, drawn one per frame beforehand so the first punch doesn't stutter
    this.warm = []; for (const k of ['A', 'B']) for (const z of [1, 1.34]) for (const pose of ['a', 'b', 'hurt', 'win', 'idle']) this.warm.push([k, pose, z]);
  }

  // ---------------------------------------------------------------- time
  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    if (this.paused || this.offscreen || !this.w || !this.A || document.hidden) return;
    this.clock += dt;
    if (this.mode === 'fight') { this.acc += dt; while (this.acc >= DT) { this.step(); this.acc -= DT; } }
    const w = this.warm.pop(); if (w) sprite(this.S[w[0]].e, { pose: w[1], side: w[0], px: this.S[w[0]].size * this.k * this.dpr * w[2] });
    this.draw();
  }
  /** For the recorder: bring the fight to time t and draw it. */
  renderAt(t) { while (this.t < t) this.step(); this.clock = this.t; this.draw(); }

  /** How fast the action runs at time t: normal, slow motion for the twist and the last hit. */
  rate(t) {
    if (t < FACE) return 0;
    if (t < TWIST) return 1.1;
    if (t < CLIMAX) return 0.24;
    if (t < KO - 0.3) return 1.45;
    return t < KO + 0.4 ? 0.22 : 1;
  }
  step() {
    const t = (this.t += DT), f = this.f;
    this.rateNow += (this.rate(t) - this.rateNow) * 0.25;
    const was = t - DT, at = (x) => was < x && t >= x;
    if (at(FACE)) { this.onEvent('go', {}); this.trauma = 0.5; for (const u of this.units) u.sq = 0.25; }
    if (at(TWIST)) { this.words = []; this.wordT = 1.6; this.onEvent('twist', { real: !!f.twist }); if (f.twist) this.startTwist(); }
    if (at(CLIMAX)) { this.onEvent('climax', {}); if (f.twist) this.endTwist(); }
    if (at(KO)) { this.words = []; this.wordT = 9; this.knockout(); }
    if (at(KO + 0.45)) this.onEvent('win', {});
    if (at(END)) this.onEvent('end', {});
    this.trauma = Math.max(0, this.trauma - DT * 1.7); this.flash = Math.max(0, this.flash - DT * 3.2); this.wordT -= DT;
    if (t < FACE) return;
    const dt = DT * clamp(this.rateNow, 0.1, 2);
    this.sim += dt;
    if (f.test === 'brawl') {
      if (f.twist && t > TWIST) this.runTwist(dt, t);
      this.cull(t);
      this.move(dt, t);
      this.sweep(dt, t);
      this.fly(dt);
    } else { this.fly(dt); games.step(this, dt, t); }
    this.aim(t);
  }

  // ---------------------------------------------------------------- the brawl
  /** Put down as many fighters as the script's health curve says. */
  cull(t) {
    if (t >= KO) return;
    for (const k of ['A', 'B']) {
      const s = this.S[k], want = k === this.lastOne ? 1 : Math.max(1, Math.ceil(s.n * hpAt(this.f, k, t)));
      for (let i = 0; s.alive > want && i < (k === this.lastOne ? 9 : 3); i++) {
        let best = null, score = -1e9;
        for (const u of this.units) if (u.k === k && !u.dead && !u.star) { const v = u.hit * 3 + (u.y > 5 ? 1 : 0) - Math.abs(u.x) / this.U; if (v > score) { score = v; best = u; } }
        if (!best) break;
        this.launch(best, 1);
      }
    }
  }
  /** Out of the fight: a cartoon exit over the crowd. */
  launch(u, power) {
    const R = this.R, d = u.k === 'A' ? -1 : 1;
    u.dead = true; u.hurt = 9; this.S[u.k].alive--;
    u.vx = d * (260 + R() * 420) * power; u.vy = (620 + R() * 480) * power; u.vr = d * (7 + R() * 11);
    this.burst(u, 4, 1);
    this.onEvent('yeet', {});
  }
  knockout() {
    if (this.test !== 'brawl') { games.finish(this); this.trauma = 1; this.flash = 1; this.onEvent('ko', {}); return; }
    const L = this.f.loser, left = this.units.filter((u) => (!L || u.k === L) && !u.dead); // a draw floors both sides
    const last = left.find((u) => u.star) || left[0];
    for (const u of left) { this.launch(u, u === last ? 1.25 : 1); if (u === last) { u.vx *= 0.45; u.vy = 1150; } }
    this.koAt = last; this.trauma = 1; this.flash = 1;
    if (last) { this.burst(last, 26, 2.2); this.ring = { x: last.x, z: last.z, t: 0 }; }
    for (const u of this.units) if (u.k === this.f.winner && !u.dead) { u.stun = 0; u.s1 = u.star ? u.s1 : 1; u.cool = 0; }
    this.onEvent('ko', { e: this.S[L || 'A'].e });
  }
  move(dt, t) {
    const us = this.units, over = t >= KO, band = this.g1 - this.g0;
    const alive = { A: us.filter((u) => u.k === 'A' && !u.dead), B: us.filter((u) => u.k === 'B' && !u.dead) };
    for (const u of us) {
      const S = this.S[u.k], O = this.S[other(u.k)], foes = alive[other(u.k)];
      u.cool -= dt; u.hurt -= dt; u.atk -= dt; u.stun -= dt; u.hit *= 0.97;
      u.s += (u.s1 - u.s) * Math.min(1, dt * 14);
      u.sq *= Math.exp(-dt * 9);
      if (u.dead || u.y > 0 || u.vy > 0) continue;
      u.rot *= Math.exp(-dt * 12);
      if (over) { // the winners jump about
        u.vx *= 0.9;
        if (this.R() < dt * 2.6) { u.vy = 170 + this.R() * 190; u.sq = -0.2; }
        continue;
      }
      if (u.stun > 0 || !foes.length) { u.vx *= Math.exp(-dt * 6); u.x += u.vx * dt; continue; }
      // pick somebody to bother, then run at a spot around them
      if (!u.foe || u.foe.dead || this.R() < dt * 1.5) { let d = 1e9; for (let i = 0; i < 6; i++) { const o = foes[Math.floor(this.R() * foes.length)], q = Math.abs(o.x - u.x) + Math.abs(o.z - u.z) * 120; if (q < d) { d = q; u.foe = o; } } }
      const o = u.foe, reach = (S.r * u.s + O.r * o.s) * 0.8;
      const tx = o.x + Math.cos(u.a) * reach * 0.8, tz = clamp(o.z + Math.sin(u.a) * reach * 0.5 / band, 0, 1);
      const dx = tx - u.x, dz = (tz - u.z) * band, d = Math.hypot(dx, dz) || 1;
      const slick = S.e.mod === 'skates', sp = (S.solo ? 300 : 350) * u.j * (S.e.mod === 'caffeinated' ? 1.5 : 1) * (slick ? 1.5 : 1) * (u.cool > 0 ? 0.35 : 1);
      const grip = Math.min(1, dt * (slick ? 2 : 8));
      u.vx += (dx / d * sp - u.vx) * grip; u.vz += (dz / d * sp * 0.6 - u.vz) * grip;
      u.vx -= u.x * dt * 2.4; // the fight stays in the middle of the ring
      u.x += u.vx * dt; u.z = clamp(u.z + u.vz * dt / band, 0, 1);
      u.ph += dt * (12 + Math.abs(u.vx) * 0.03);
      const toFoe = o.x - u.x; if (Math.abs(toFoe) > 6) u.face = toFoe > 0 ? 1 : -1;
      if (u.cool <= 0 && Math.abs(o.x - u.x) < reach && Math.abs(o.z - u.z) * band < reach * 0.8) this.hit(u, o, S, O);
    }
    const lim = this.U * 0.48;
    for (const u of us) if (!u.dead && Math.abs(u.x) > lim) { u.x = Math.sign(u.x) * lim; u.vx *= -0.8; u.sq = 0.3; }
  }
  hit(u, o, S, O) {
    const R = this.R, d = o.x >= u.x ? 1 : -1, m = S.size * u.s / (S.size * u.s + O.size * o.s);
    u.atk = 0.16; u.cool = 0.22 + R() * 0.45;
    u.vx = -d * (130 + R() * 190) * (1.5 - m); u.vy = (90 + R() * 210) * (1.4 - m); u.sq = -0.22;
    o.sq = 0.32 * m + 0.08; o.hit = 1; if (!O.solo || S.n < 5 || R() < 0.12) o.hurt = 0.22; // alone against a crowd it would wince non-stop
    o.vx += d * 170 * m;
    if (m > 0.55 && o.y <= 0) { o.vy = (170 + R() * 260) * m; o.vr = d * (3 + R() * 6) * m; o.vx += d * 230 * m; }
    this.spark((u.x + o.x) / 2, lerp(u.z, o.z, 0.5), O.size * o.s * 0.45, O);
    this.trauma = Math.min(0.6, this.trauma + 0.05 + 0.1 * m);
    this.onEvent('hit', { size: m, e: S.e });
    if (this.wordT <= 0) this.word((u.x + o.x) / 2, this.groundY(o.z) - O.size * o.s * 1.15, (R() < 0.6 && wordOf(S.e)) || ['BONK!', 'POW!', 'SMACK!', 'BOP!', 'WHAM!', 'OOF!'][Math.floor(R() * 6)]);
  }
  /** One big fighter in a crowd clears the space around it twice a second. */
  sweep(dt, t) {
    if (t >= KO || (this.sweepT -= dt) > 0) return;
    this.sweepT = 0.42 + this.R() * 0.2;
    for (const k of ['A', 'B']) {
      const S = this.S[k], o = other(k);
      if (!S.solo || this.S[o].n < 4) continue;
      const u = this.units.find((x) => x.k === k && !x.dead);
      if (!u || u.stun > 0) continue;
      let n = 0;
      for (const v of this.units) if (v.k === o && !v.dead && Math.abs(v.x - u.x) < S.r * u.s * 2.2 + 30 && v.y < 40) {
        const d = v.x >= u.x ? 1 : -1; n++;
        v.vy = 340 + this.R() * 380; v.vx = d * (180 + this.R() * 380); v.vr = d * (6 + this.R() * 9); v.hurt = 0.7; v.hit = 1;
      }
      if (!n) continue;
      u.atk = 0.22; u.sq = -0.3; u.vy = 110;
      this.trauma = Math.min(0.85, this.trauma + 0.32);
      this.spark(u.x, u.z, S.size * 0.5, this.S[o], 9);
      this.word(u.x, this.groundY(u.z) - S.size * u.s * 1.2, wordOf(S.e) || 'WHOOSH!', true);
      this.onEvent('sweep', { e: S.e });
    }
  }
  fly(dt) {
    const g = this.gravity;
    for (const u of this.units) {
      if (u.y <= 0 && u.vy <= 0) continue;
      u.vy -= g * dt; u.y += u.vy * dt; u.x += u.vx * dt; u.rot += u.vr * dt;
      if (u.dead) { if (u.y < -this.H || Math.abs(u.x) > this.U) u.gone = true; continue; }
      if (u.y <= 0) {
        u.y = 0; u.sq = clamp(-u.vy / 1400, 0.1, 0.45);
        if (u.vy < -420 && this.R() < 0.5) { u.vy *= -0.35; } else { u.vy = 0; u.vr = 0; }
        u.rot = ((u.rot + Math.PI) % TAU + TAU) % TAU - Math.PI; u.vx *= 0.5;
      }
    }
    for (const p of this.parts) { p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.vx *= 1 - dt * p.drag; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const w of this.words) w.life -= DT;
    this.words = this.words.filter((w) => w.life > 0);
    if (this.ring) { this.ring.t += DT; if (this.ring.t > 0.7) this.ring = null; }
    if (this.t > KO && this.t < END - 0.3 && this.parts.length < 150) for (let i = 0; i < 3; i++) this.confetti();
  }

  // ---------------------------------------------------------------- particles and words
  part(type, x, z, y, v, life, size, col, g = 900) {
    if (this.parts.length > 240) return;
    const R = this.R, a = R() * Math.PI * 1.3 - Math.PI * 0.15;
    this.parts.push({ type, x, z, y, vx: Math.cos(a) * v * (0.5 + R()), vy: Math.abs(Math.sin(a)) * v * (0.6 + R()), rot: R() * TAU, vr: (R() - 0.5) * 14, life, max: life, size, col, g, drag: 1 });
  }
  spark(x, z, y, S, n = 3) {
    for (let i = 0; i < n; i++) {
      const r = this.R();
      if (r < 0.45) this.part('star', x, z, y, 260, 0.55, 15, GOLD); else if (r < 0.7 || !S.bird) this.part('sweat', x, z, y + 10, 300, 0.5, 12, '#5cc8ff'); else this.part('feather', x, z, y, 220, 0.9, 16, '#ffffff', 260);
    }
    this.part('puff', x, z, y, 40, 0.16, 17, '#ffffff', 0);
  }
  burst(u, n, k) { for (let i = 0; i < n; i++) this.part(i % 3 ? 'star' : 'puff', u.x, u.z, u.y + 20, (i % 3 ? 360 : 90) * k, (i % 3 ? 0.5 : 0.2) + this.R() * 0.3, i % 3 ? 15 * Math.sqrt(k) : 20, i % 3 ? GOLD : '#fff', i % 3 ? 900 : 0); }
  confetti() {
    const R = this.R, x = (R() - 0.5) * this.U * 1.1;
    this.parts.push({ type: 'conf', x, z: R(), y: this.H * 0.75, vx: (R() - 0.5) * 120, vy: -40, rot: R() * TAU, vr: (R() - 0.5) * 16, life: 2.2, max: 2.2, size: 13, col: ['#ff3b4e', '#1f8bff', GOLD, '#27d17f', '#ff6bb5'][Math.floor(R() * 5)], g: 320, drag: 0.6 });
  }
  word(x, y, text, big = false) {
    while (this.words.length > (this.U < 800 ? 0 : 1)) this.words.shift();
    this.wordT = big ? 0.3 : 0.42;
    const lim = this.U * 0.34;
    this.words.push({ x: clamp(x + (this.R() - 0.5) * 40, -lim, lim), y: Math.max(y, this.H * (this.hook ? 0.46 : 0.36)), text, life: 0.6, max: 0.6, rot: (this.R() - 0.5) * 0.4, size: big ? 46 : 34, col: ['#ffffff', GOLD, '#ff9ecb', '#9be7ff'][Math.floor(this.R() * 4)] });
  }

  // ---------------------------------------------------------------- plot twists
  startTwist() {
    const f = this.f, [fx, arg] = f.twist.fx.split(':'), fav = this.units.filter((u) => u.k === f.fav && !u.dead), und = this.units.filter((u) => u.k === f.und && !u.dead);
    this.fx = fx; this.arg = arg; this.flash = 0.8; this.trauma = 0.7; this.rainT = 0;
    const until = 0.75, stun = (list) => { for (const u of list) u.stun = until; };
    this.focus = f.twist.hits === 'fav' ? f.fav : f.twist.hits === 'und' ? f.und : null;
    const mid = (l) => l.reduce((s, u) => s + u.x, 0) / Math.max(1, l.length);
    if (fx === 'aura') { const u = und.reduce((a, b) => (!a || Math.abs(b.x) < Math.abs(a.x) ? b : a), null); if (u) { u.star = true; u.s1 = this.S[f.und].solo ? 1.45 : 2.3; u.z = 0.6; this.hero = u; } }
    if (f.twist.id === 'anime') this.lastOne = f.und;
    if (fx === 'grow') for (const u of und) u.s1 = this.S[f.und].solo ? 1.6 : 1.75;
    if (fx === 'shrink') for (const u of fav) u.s1 = 0.5;
    if (fx === 'phalanx') for (const u of und) { u.tag = 1; u.s1 = 1.15; }
    if (fx === 'moon') { this.sky = 'moon'; this.gravity = 260; for (const u of this.units) if (!u.dead) { u.vy = 150 + this.R() * 170; u.vr = (this.R() - 0.5) * 3; } }
    if (fx === 'disco') { this.sky = 'disco'; for (const u of this.units) u.tag = 2; }
    if (fx === 'shiny') { const half = fav.filter((_, i) => i % 2 === 0); stun(half); this.props.push({ type: 'gem', x: clamp(mid(fav), -this.U * 0.3, this.U * 0.3), y: this.H * 0.8, to: this.S[f.fav].size * 1.7, vy: 0, rot: 0, size: 70 }); for (const u of half) u.tag = 3; }
    if (fx === 'nap') { stun(fav); for (const u of fav) u.tag = 4; }
    if (fx === 'phone') { stun(fav); for (const u of fav) u.tag = 5; }
    if (fx === 'lag') { stun(fav); for (const u of fav) u.tag = 6; }
    if (fx === 'duck') this.props.push({ type: 'duck', x: clamp(mid(fav), -this.U * 0.28, this.U * 0.28), y: this.H * 1.5, to: 0, vy: -100, rot: 0, size: 230, hits: f.fav });
    if (fx === 'intruder') this.props.push({ type: 'vac', x: -this.U * 0.75, y: 0, vx: this.U * 2.3, rot: 0, size: 130 });
  }
  endTwist() {
    const f = this.f;
    this.gravity = 1500; this.sky = null;
    for (const u of this.units) { if (!u.dead) { u.s1 = 1; u.star = false; u.stun = Math.min(u.stun, 0.1); if (u.k === f.fav) u.tag = 0; } }
    this.fx = null; this.hero = null;
  }
  runTwist(dt, t) {
    const R = this.R, f = this.f;
    if (this.fx === 'rain' && t < KO - 0.2 && (this.rainT -= dt) < 0) {
      this.rainT = 0.045;
      const l = this.units.filter((u) => u.k === f.fav && !u.dead), u = l[Math.floor(R() * l.length)];
      if (u) this.props.push({ type: this.arg, x: u.x + (R() - 0.5) * 60, z: u.z, y: this.H * 0.85, vy: -300, rot: R() * 6, vr: this.arg === 'anvil' ? 0 : (R() - 0.5) * 12, size: this.arg === 'anvil' ? 62 : 46, u });
    }
    for (const p of this.props) {
      if (p.type === 'vac') {
        p.x += p.vx * dt; p.rot = Math.sin(t * 40) * 0.04;
        if (Math.abs(p.x) > this.U * 0.95 && t < KO - 0.5) { p.vx *= -1; p.x = Math.sign(p.x) * this.U * 0.94; }
        for (const u of this.units) if (!u.dead && u.y < 30 && Math.abs(u.x - p.x) < 80) { const d = p.vx > 0 ? 1 : -1; u.vy = 420 + R() * 330; u.vx = d * (150 + R() * 260); u.vr = d * 9; u.hurt = 0.8; u.hit = 1; this.trauma = Math.min(0.9, this.trauma + 0.12); this.onEvent('hit', { size: 0.7, e: castById.robovac }); }
        continue;
      }
      if (p.type === 'gem') { p.y += (p.to - p.y) * Math.min(1, dt * 9); p.rot += dt * 4; if (R() < 0.3) this.part('star', p.x, 0.4, p.y, 130, 0.5, 11, '#ffffff', 0); continue; }
      p.vy -= 1700 * dt; p.y += p.vy * dt; p.rot += (p.vr || 0) * dt;
      if (p.y <= (p.to || 0) && !p.done) {
        p.y = 0;
        if (p.type === 'duck') {
          this.trauma = 1; this.onEvent('boom', {}); p.squash = 0.4; p.done = true; p.life = 9; p.vy = 0;
          for (const u of this.units) if (!u.dead && u.k === p.hits && Math.abs(u.x - p.x) < p.size * 0.9) { u.sq = 0.6; u.vy = 420 + R() * 330; u.vx = Math.sign(u.x - p.x || 1) * 420; u.vr = 8; u.hurt = 1.2; u.hit = 1; }
        } else {
          p.done = true; p.life = 0.5; p.vy = 0;
          const u = p.u; if (u && !u.dead) { u.sq = 0.55; u.hurt = 0.6; u.hit = 1; if (p.type === 'banana') { u.vy = 300; u.vr = (u.face || 1) * 12; } this.onEvent('hit', { size: 0.8, e: p.type === 'anvil' ? { panned: true } : {} }); }
          this.trauma = Math.min(0.8, this.trauma + 0.16);
        }
      }
      if (p.done) { p.vy = 0; p.y = 0; p.life -= dt; if (p.squash) p.squash *= Math.exp(-dt * 6); }
    }
    this.props = this.props.filter((p) => !p.done || p.life > 0);
    if (this.fx === 'nap' && R() < 0.12) { const u = this.units[Math.floor(R() * this.units.length)]; if (u && !u.dead && u.tag === 4) this.part('zzz', u.x, u.z, this.S[u.k].size * 0.7, 50, 1.1, 24, '#6c5ce7', -60); }
  }

  // ---------------------------------------------------------------- camera
  aim(t) {
    const c = this.cam;
    let x = 0, z = 1.04, y = 0;
    const mean = (k) => { const l = this.units.filter((u) => u.k === k && !u.dead); return l.length ? l.reduce((s, u) => s + u.x, 0) / l.length : 0; };
    if (t >= TWIST && t < CLIMAX) { z = 1.24; x = this.hero ? this.hero.x : this.focus ? mean(this.focus) : 0; }
    else if (t >= KO - 0.3 && t < KO + 0.4) { z = 1.34; x = this.koAt ? this.koAt.x : mean(this.f.loser); y = this.koAt ? Math.min(this.koAt.y * 0.4, 130) : 0; }
    else if (t >= KO + 0.4) { z = 1.14; x = mean(this.f.winner); }
    if (this.test === 'wall') { z = t < KO - 0.3 ? 1.05 : t < KO + 0.4 ? 1.12 : 1.04; x *= 0.5; y = 0; } // the whole tower stays in the picture
    const lim = this.U / 2 * (1 - 1 / z), k = DT * (t > KO - 0.3 && t < KO + 0.4 ? 9 : 5);
    c.x += (clamp(x, -lim, lim) - c.x) * k; c.y += (y - c.y) * k; c.z += (z - c.z) * k;
  }
  groundY(z) { return lerp(this.g0, this.g1, z); }

  // ---------------------------------------------------------------- drawing
  draw() {
    if (!this.w || !this.A || !this.units.length) return;
    const c = this.c, K = this.k * this.dpr, t = this.mode === 'fight' ? this.t : 0, cam = this.cam, calm = this.reduced;
    const shake = calm ? 0 : this.trauma ** 2 * 26, q = this.clock * 47;
    const z = calm ? 1 : cam.z, cx = calm ? 0 : cam.x, cy = calm ? 0 : cam.y;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.backdrop(c, K);
    // world: x = 0 in the middle; zooms around the ground line
    c.setTransform(K * z, 0, 0, K * z, this.cv.width / 2 - cx * K * z + Math.sin(q * 1.3) * shake * K, (this.g1 * 0.86) * K * (1 - z) + cy * K + Math.cos(q * 1.7) * shake * K);
    this.stage(c);
    const depth = (u) => (u.dead ? 3 : u.z + (this.S[u.k].solo || u.star ? 0.35 : 0)); // the star of the fight stays in sight
    const order = this.units.filter((u) => !u.gone).sort((a, b) => depth(a) - depth(b));
    if (this.test !== 'brawl') games.under(this, c);
    for (const u of order) if (!u.dead) this.shadow(c, u);
    for (const u of order) this.unit(c, u, t, K * z);
    if (this.test !== 'brawl') games.over(this, c);
    for (const p of this.props) this.prop(c, p, K * z);
    for (const p of this.parts) this.particle(c, p);
    if (this.ring) { const k = this.ring.t / 0.7; c.globalAlpha = 1 - k; c.beginPath(); c.arc(this.ring.x, this.groundY(this.ring.z) - 40, 30 + k * 420, 0, TAU); c.lineWidth = 26 * (1 - k) + 2; c.strokeStyle = '#fff'; c.stroke(); c.globalAlpha = 1; }
    for (const w of this.words) this.burstWord(c, w);
    // screen: the overlays and the text
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (t > TWIST && t < CLIMAX && !calm) this.speedLines(c, t);
    if (this.flash > 0 && !calm) { c.globalAlpha = this.flash * 0.75; c.fillStyle = '#fff'; c.fillRect(0, 0, this.w, this.h); c.globalAlpha = 1; }
    this.overlay(c, t);
  }
  backdrop(c, K) {
    const W = this.cv.width, H = this.cv.height, moon = this.sky === 'moon', disco = this.sky === 'disco', gy = this.g0 * K - 46 * K;
    c.fillStyle = moon ? '#15142e' : disco ? `hsl(${(this.clock * 260) % 360} 70% 24%)` : PAPER; c.fillRect(0, 0, W, H);
    if (moon) {
      const R = rng(5); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const s = (1 + R() * 2.4) * K; c.fillRect(R() * W, R() * gy, s, s); }
      c.beginPath(); c.arc(W * 0.8, H * 0.24, H * 0.085, 0, TAU); c.fillStyle = '#3f9bff'; c.fill(); c.lineWidth = 4 * K; c.strokeStyle = INK; c.stroke();
      c.beginPath(); c.ellipse(W * 0.79, H * 0.23, H * 0.045, H * 0.03, 0.5, 0, TAU); c.fillStyle = '#4cc46a'; c.fill();
      return;
    }
    // sunburst: red rays for the red corner, blue rays for the blue one
    const n = 22, a0 = this.reduced ? 0 : this.clock * 0.06, far = Math.hypot(W, H);
    for (let i = 0; i < n; i += 2) {
      const a = a0 + i / n * TAU, left = Math.cos(a + TAU / n / 2) < 0;
      c.beginPath(); c.moveTo(W / 2, gy); c.lineTo(W / 2 + Math.cos(a) * far, gy + Math.sin(a) * far); c.lineTo(W / 2 + Math.cos(a + TAU / n) * far, gy + Math.sin(a + TAU / n) * far); c.closePath();
      c.fillStyle = disco ? `hsla(${(i * 40 + this.clock * 300) % 360},90%,60%,0.5)` : left ? '#ffe0d6' : '#dcebff'; c.fill();
    }
  }
  /** The crowd and the ground. They move with the camera, so they are drawn a bit wider than the screen. */
  stage(c) {
    const U = this.U * 1.5, g = this.g0 - 46, moon = this.sky === 'moon', disco = this.sky === 'disco';
    if (!moon) {
      if (!this.crowdBmp) this.crowdBmp = this.crowd();
      const b = this.crowdBmp, w = b.width / b.s, h = b.height / b.s, hype = this.mode === 'fight' && this.t > FACE ? 9 : 3;
      for (const [row, dy] of [[0, -20], [1, 4]]) { const j = this.reduced ? 0 : Math.abs(Math.sin(this.clock * (row ? 7.5 : 6.3) + row)) * hype; c.drawImage(b, -w / 2 + (row ? 24 : 0), g - h + dy + 6 - j, w, h); }
    }
    c.fillStyle = moon ? '#c9cad6' : disco ? '#2b2350' : '#ffc93d'; c.fillRect(-U / 2, g, U, this.H * 1.5);
    c.fillStyle = INK; c.fillRect(-U / 2, g - 3, U, 7);
    if (moon) for (const [x, z, r] of [[-0.32, 0.5, 60], [0.2, 0.8, 80], [0.38, 0.2, 42], [-0.08, 0.1, 34]]) { c.beginPath(); c.ellipse(x * this.U, this.groundY(z), r, r * 0.3, 0, 0, TAU); c.fillStyle = '#a9aabb'; c.fill(); }
    else if (disco) { const s = this.U / 10; for (let i = -7; i < 7; i++) for (let j = 0; j < 5; j++) { c.fillStyle = `hsl(${(i * 47 + j * 91 + Math.floor(this.clock * 6) * 60) % 360} 85% 58%)`; c.fillRect(i * s + 3, g + 10 + j * s * 0.62, s - 6, s * 0.62 - 6); } }
    else { c.fillStyle = 'rgba(23,21,31,0.09)'; for (let j = 0; j < (this.H - g) / 30; j++) for (let i = -17; i <= 17; i++) { const r = 2 + j * 1.1; c.beginPath(); c.ellipse((i + (j % 2) / 2) * this.U / 22, g + 24 + j * 30, r * 1.5, r, 0, 0, TAU); c.fill(); } }
  }
  crowd() {
    const s = Math.min(2, this.k * this.dpr), w = this.U * 1.5, h = 96, b = document.createElement('canvas'), R = rng(3);
    b.s = s; b.width = Math.ceil(w * s); b.height = Math.ceil(h * s);
    const c = b.getContext('2d'); c.scale(s, s); c.lineWidth = 4; c.strokeStyle = INK;
    const cols = ['#f7b2a0', '#b9d7ff', '#ffe08a', '#c6f0c2', '#e3c6ff', '#ffd1e6'];
    for (let x = 10; x < w; x += 48) {
      const y = 46 + R() * 10; c.fillStyle = cols[Math.floor(R() * 6)];
      rrect(c, x, y + 18, 42, 60, 16); c.fill(); c.stroke();
      c.beginPath(); c.arc(x + 21, y, 17, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = INK; for (const d of [15, 27]) { c.beginPath(); c.arc(x + d, y - 1, 2.6, 0, TAU); c.fill(); }
      c.beginPath(); c.arc(x + 21, y + 6, 4.5, 0, TAU); c.fill();
      if (this.xmas) { c.fillStyle = '#e63946'; c.beginPath(); c.moveTo(x + 4, y - 12); c.lineTo(x + 34, y - 38); c.lineTo(x + 38, y - 12); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; rrect(c, x + 1, y - 17, 40, 9, 4); c.fill(); c.stroke(); c.beginPath(); c.arc(x + 34, y - 38, 6, 0, TAU); c.fill(); c.stroke(); }
    }
    return b;
  }
  shadow(c, u) {
    const S = this.S[u.k], k = clamp(1 - u.y / 420, 0.35, 1), w = S.size * u.s * (S.hw + 0.06) * k;
    if (this.test === 'wall' && u.y > 2) return; // it is on the wall
    c.globalAlpha = 0.2 * k; c.fillStyle = INK; c.beginPath(); c.ellipse(this.entryX(u), this.groundY(u.z), w, w * 0.26, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  /** During the face-off the sides slide in from the wings. */
  entryX(u) {
    if (this.mode !== 'fight' || this.t > 0.8) return u.x;
    const k = backOut((this.t - u.i * 0.0035) / 0.42);
    return u.x + (u.k === 'A' || this.test === 'sprint' ? -1 : 1) * (1 - k) * this.U * 0.6;
  }
  unit(c, u, t, K) {
    const S = this.S[u.k], fight = this.mode === 'fight', over = fight && t >= KO + 0.15, idle = !fight || t < FACE;
    let pose = 'idle', hop = 0, tilt = 0, x = this.entryX(u), size = S.size * u.s * (0.9 + 0.1 * u.z);
    if (u.pose && !idle) pose = u.pose;
    else if (u.dead || u.hurt > 0.05) pose = 'hurt';
    else if (over && u.k === this.f.winner) pose = 'win';
    else if (!idle && this.test !== 'brawl') { if (this.test !== 'seesaw' && u.y <= 0) { pose = Math.sin(u.ph) > 0 ? 'a' : 'b'; if (this.test === 'sprint') hop = Math.abs(Math.sin(u.ph)) * size * 0.1; } if (over) pose = this.test === 'sprint' ? 'idle' : 'hurt'; } // arms up would read as cheering
    else if (idle) { hop = this.reduced ? 0 : Math.abs(Math.sin(this.clock * 5 + u.ph)) * size * 0.05; if (fight && t > 0.6) x += Math.sin(this.clock * 70 + u.ph) * 1.6; }
    else if (u.tag === 3 && u.stun > 0) pose = 'win';
    else if (u.stun > 0) { pose = 'idle'; if (u.tag === 4) tilt = u.face * -1.35; if (u.tag === 6) x += (Math.floor(this.clock * 9 + u.ph) % 3 - 1) * 14; }
    else if (u.atk > 0) { pose = 'a'; tilt = u.face * 0.25; }
    else if (u.y <= 0) { pose = Math.sin(u.ph) > 0 ? 'a' : 'b'; hop = Math.abs(Math.sin(u.ph)) * size * 0.1; tilt = Math.sin(u.ph) * 0.09 + clamp(u.vx / 2600, -0.16, 0.16); }
    if (u.tag === 2) tilt += Math.sin(this.clock * 12 + u.ph) * 0.35;
    if (this.sky === 'moon' && u.y > 0 && !u.dead) tilt += Math.sin(this.clock * 2 + u.ph) * 0.2;
    const sp = sprite(S.e, { pose, side: u.k, px: size * K }), y = this.groundY(u.z);
    if (u === this.hero && !u.dead) this.aura(c, x, y - u.y, size);
    const sq = this.reduced ? 0 : u.sq, rot = u.rot + tilt;
    c.save();
    c.translate(x, y - u.y - hop);
    if ((u.y > 0 && !u.foot) || u.dead) { c.translate(0, -size * 0.45); c.rotate(rot); c.translate(0, size * 0.45); } else c.rotate(rot);
    c.scale(u.face * size * (1 + sq), size * (1 - sq));
    c.drawImage(sp.cv, -sp.ox, -sp.oy, sp.w, sp.h);
    c.restore();
    if (u.dead) return;
    const ty = y - u.y - hop - size * 1.08;
    if (u.tag === 1 && (u.i % 3 === 0 || S.alive < 7)) this.sign(c, x + u.face * size * 0.2, ty + size * 0.1, size * 0.5, 'UNION');
    if (u.stun > 0 && u.tag === 5 && (S.n < 12 || u.i % 4 === 0)) this.bubble(c, x, ty, Math.max(26, size * 0.26), 'MOM');
    if (u.stun > 0 && u.tag === 6 && (S.n < 12 || u.i % 4 === 0)) { const r = Math.max(9, size * 0.1); c.lineWidth = r * 0.5; c.strokeStyle = INK; c.beginPath(); c.arc(x, ty, r, this.clock * 9, this.clock * 9 + 4.4); c.stroke(); }
  }
  aura(c, x, y, size) {
    for (const [k, col] of [[1, '#ff9f1c'], [0.78, '#ffe27a']]) {
      c.beginPath();
      for (let i = 0; i <= 26; i++) { const a = Math.PI + i / 26 * Math.PI, r = size * k * (i % 2 ? 0.62 : 0.95 + 0.25 * Math.sin(this.clock * 22 + i * 2)); c.lineTo(x + Math.cos(a) * r * 0.72, y - size * 0.18 + Math.sin(a) * r * 1.15); }
      c.closePath(); c.fillStyle = col; c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1;
      if (k === 1) { c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); }
    }
  }
  sign(c, x, y, s, text) {
    c.fillStyle = INK; c.fillRect(x - s * 0.05, y, s * 0.1, s * 0.9);
    rrect(c, x - s * 0.75, y - s * 0.55, s * 1.5, s * 0.75, s * 0.08); c.fillStyle = GOLD; c.fill(); c.lineWidth = Math.max(3, s * 0.08); c.strokeStyle = INK; c.stroke();
    c.font = `900 ${s * 0.4}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(text, x, y - s * 0.16);
  }
  bubble(c, x, y, s, text) {
    const j = Math.sin(this.clock * 40) * 2;
    rrect(c, x - s * 1.3 + j, y - s * 1.2, s * 2.6, s * 1.2, s * 0.4); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    rrect(c, x - s * 1.1 + j, y - s, s * 0.42, s * 0.8, s * 0.1); c.fillStyle = '#27d17f'; c.fill(); c.lineWidth = 3; c.stroke();
    c.font = `900 ${s * 0.66}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(text, x + s * 0.3 + j, y - s * 0.57);
  }
  prop(c, p, K) {
    c.save();
    c.translate(p.x, this.groundY(p.z ?? 0.55) - p.y); c.lineJoin = c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = INK;
    const s = p.size, fill = (col) => { c.fillStyle = col; c.fill(); c.stroke(); };
    if (p.type === 'vac') { const sp = sprite(castById.robovac, { pose: 'a', px: s * 1.3 * K }); c.rotate(p.rot); c.scale((p.vx > 0 ? 1 : -1) * s * 1.3, s * 1.3); c.drawImage(sp.cv, -sp.ox, -sp.oy, sp.w, sp.h); }
    else if (p.type === 'gem') {
      c.beginPath(); c.moveTo(0, -this.H); c.lineTo(0, -s * 0.5); c.stroke();
      c.beginPath(); c.arc(0, 0, s * 0.5, 0, TAU); fill('#d9e6ff');
      for (let i = 0; i < 12; i++) { const a = i * 2.4 + p.rot, r = s * 0.38 * Math.sqrt((i + 0.5) / 12); c.fillStyle = `hsl(${(i * 60 + this.clock * 200) % 360} 90% 70%)`; c.fillRect(Math.cos(a) * r - 5, Math.sin(a) * r - 5, 10, 10); }
    } else if (p.type === 'duck') {
      const q = p.squash || 0; c.scale(1 + q, 1 - q);
      c.beginPath(); c.ellipse(0, -s * 0.3, s * 0.5, s * 0.3, 0, 0, TAU); fill('#ffd23f');
      c.beginPath(); c.moveTo(-s * 0.42, -s * 0.42); c.lineTo(-s * 0.66, -s * 0.6); c.lineTo(-s * 0.3, -s * 0.52); c.closePath(); fill('#ffd23f');
      c.beginPath(); c.arc(s * 0.24, -s * 0.7, s * 0.25, 0, TAU); fill('#ffd23f');
      c.beginPath(); c.ellipse(s * 0.5, -s * 0.66, s * 0.13, s * 0.065, 0, 0, TAU); fill('#ff8c1a');
      c.beginPath(); c.ellipse(-s * 0.08, -s * 0.32, s * 0.2, s * 0.12, 0.2, 0, TAU); fill('#ffbe0b');
      c.beginPath(); c.arc(s * 0.3, -s * 0.76, s * 0.04, 0, TAU); c.fillStyle = INK; c.fill();
    } else if (p.type === 'anvil') {
      c.beginPath(); c.moveTo(-s * 0.6, -s * 0.8); c.lineTo(s * 0.45, -s * 0.8); c.lineTo(s * 0.45, -s * 0.5); c.lineTo(s * 0.16, -s * 0.4); c.lineTo(s * 0.16, -s * 0.18); c.lineTo(s * 0.4, 0); c.lineTo(-s * 0.4, 0); c.lineTo(-s * 0.16, -s * 0.18); c.lineTo(-s * 0.16, -s * 0.42); c.closePath(); fill('#4b4f5e');
    } else if (p.type === 'banana') {
      c.translate(0, -s * 0.3); c.rotate(p.rot); c.beginPath(); c.arc(0, -s * 0.2, s * 0.5, 0.35, Math.PI - 0.35); c.quadraticCurveTo(0, s * 0.12, s * 0.46, 0); c.closePath(); fill('#ffe135');
    } else { // a parking ticket
      c.translate(0, -s * 0.4); c.rotate(p.rot); c.beginPath(); c.rect(-s * 0.3, -s * 0.42, s * 0.6, s * 0.84); fill('#fff');
      c.lineWidth = 3; for (const y of [-0.22, -0.06, 0.1]) { c.beginPath(); c.moveTo(-s * 0.18, y * s); c.lineTo(s * 0.18, y * s); c.stroke(); }
      c.fillStyle = '#ff3b4e'; c.fillRect(-s * 0.18, s * 0.2, s * 0.36, s * 0.1);
    }
    c.restore();
  }
  particle(c, p) {
    const k = p.life / p.max;
    c.save(); c.translate(p.x, this.groundY(p.z) - p.y); c.globalAlpha = Math.min(1, k * 2.5); c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round'; c.fillStyle = p.col;
    const s = p.size;
    if (p.type === 'puff') { c.beginPath(); c.arc(0, 0, s * (1.3 - k * 0.7), 0, TAU); c.fill(); c.stroke(); }
    else if (p.type === 'zzz') { c.font = `900 ${s * (1.6 - k * 0.6)}px ${FONT}`; c.fillText('Z', 0, 0); }
    else {
      c.rotate(p.type === 'sweat' ? Math.atan2(p.vx, p.vy) : p.rot); c.beginPath();
      if (p.type === 'star') for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = i / 10 * TAU; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      else if (p.type === 'sweat') { c.moveTo(0, -s); c.quadraticCurveTo(s * 0.75, s * 0.2, 0, s * 0.55); c.quadraticCurveTo(-s * 0.75, s * 0.2, 0, -s); }
      else if (p.type === 'feather') c.ellipse(0, 0, s, s * 0.35, 0, 0, TAU);
      else { c.scale(1, Math.cos(p.rot * 2)); c.rect(-s / 2, -s / 3, s, s * 0.66); }
      c.closePath(); c.fill(); if (p.type !== 'conf') c.stroke();
    }
    c.restore();
  }
  burstWord(c, w) {
    const k = 1 - w.life / w.max, s = w.size * (k < 0.18 ? backOut(k / 0.18) : 1) * (this.U < 800 ? 1.1 : 1);
    if (s <= 0) return;
    c.save(); c.translate(w.x, w.y - k * 26); c.rotate(w.rot); c.globalAlpha = clamp(w.life / 0.14, 0, 1);
    c.font = `900 italic ${s}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const tw = c.measureText(w.text).width / 2 + s * 0.5, th = s * 0.95;
    c.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? 1 : 1.32; c.lineTo(Math.cos(a) * tw * r, Math.sin(a) * th * r); } c.closePath();
    c.fillStyle = w.col; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = INK; c.fillText(w.text, 0, 1);
    c.restore();
  }
  speedLines(c, t) {
    const R = rng(Math.floor(t * 14)), W = this.w, H = this.h, r0 = Math.hypot(W, H) / 2;
    c.fillStyle = 'rgba(23,21,31,0.16)';
    for (let i = 0; i < 34; i++) { const a = R() * TAU, r = r0 * (0.62 + R() * 0.2), d = 0.012 + R() * 0.022; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); c.lineTo(W / 2 + Math.cos(a - d) * r0 * 1.3, H / 2 + Math.sin(a - d) * r0 * 1.3); c.lineTo(W / 2 + Math.cos(a + d) * r0 * 1.3, H / 2 + Math.sin(a + d) * r0 * 1.3); c.closePath(); c.fill(); }
  }

  // ---------------------------------------------------------------- text
  fit(c, text, size, max, style = '900') { c.font = `${style} ${size}px ${FONT}`; const w = c.measureText(text).width; if (w > max) { size *= max / w; c.font = `${style} ${size}px ${FONT}`; } return size; }
  wrap(c, text, max, again = true) { const out = []; let l = ''; for (const w of text.split(' ')) { const n = l ? `${l} ${w}` : w; if (l && c.measureText(n).width > max) { out.push(l); l = w; } else l = n; } out.push(l); return again && out.length === 2 && l.length < out[0].length * 0.3 ? this.wrap(c, text, c.measureText(text).width * 0.56, false) : out; } // no word left alone on a line
  /** Big outlined text. */
  shout(c, text, x, y, size, max, col, { scale = 1, rot = 0, alpha = 1 } = {}) {
    if (scale <= 0) return;
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(scale, scale); c.globalAlpha = alpha;
    const s = this.fit(c, text, size, max, '900 italic');
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = s * 0.2; c.strokeText(text, 0, s * 0.07); c.strokeText(text, 0, 0);
    c.fillStyle = col; c.fillText(text, 0, 0);
    c.restore();
  }
  /** A comic-book box with centred lines. Returns its height. */
  card(c, lines, x, y, size, col, { scale = 1, rot = 0, pad = 0.7 } = {}) {
    c.font = `900 ${size}px ${FONT}`;
    const w = Math.max(...lines.map((l) => c.measureText(l).width)) + size * pad * 2.2, h = lines.length * size * 1.18 + size * pad * 1.4;
    c.save(); c.translate(x, y + h / 2); c.rotate(rot); c.scale(scale, scale);
    c.fillStyle = INK; rrect(c, -w / 2 + size * 0.22, -h / 2 + size * 0.22, w, h, size * 0.35); c.fill();
    rrect(c, -w / 2, -h / 2, w, h, size * 0.35); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(2.5, size * 0.16); c.strokeStyle = INK; c.stroke();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.18));
    c.restore();
    return h;
  }
  overlay(c, t) {
    const W = this.w, H = this.h, P = this.hud, f = this.f, fight = this.mode === 'fight', mid = W / 2;
    let y = this.hook ? this.drawHook(c, W, H) : 8 * P;
    y = this.bars(c, y, P, W, t);
    const wall = this.test === 'wall' && !(fight && t >= KO && !f.base.climb.A.made && !f.base.climb.B.made); // somebody is up there: the big words go on the tower
    if (!fight) { this.shout(c, 'VS', mid, H * (wall ? 0.6 : 0.42), 56 * P, W, GOLD, { rot: -0.08, scale: this.reduced ? 1 : 1 + Math.sin(this.clock * 3.4) * 0.05 }); return; }
    if (t < FACE) {
      const k = backOut((t - 0.18) / 0.35), n = (s) => titleOf(s).toUpperCase();
      if (this.hook) { this.shout(c, 'VS', mid, H * 0.49, 92 * P, W, GOLD, { scale: t > 0.3 ? backOut((t - 0.3) / 0.25) : 0, rot: -0.1 }); return; } // the headline already names them
      this.shout(c, n(f.A), W * 0.5 - (1 - k) * W, H * 0.31, 36 * P, W * 0.86, '#ff6472', { rot: -0.04 });
      this.shout(c, 'VS', mid, H * 0.45, 46 * P, W, GOLD, { scale: t > 0.3 ? backOut((t - 0.3) / 0.25) : 0, rot: -0.1 });
      this.shout(c, n(f.B), W * 0.5 + (1 - k) * W, H * 0.59, 36 * P, W * 0.86, '#5aadff', { rot: -0.04 });
      return;
    }
    if (t < FACE + 0.75) this.shout(c, this.test === 'brawl' ? 'FIGHT!' : this.test === 'tug' ? 'PULL!' : 'GO!', mid, H * (wall ? 0.62 : this.hook ? 0.52 : 0.47), 76 * P, W * 0.8, GOLD, { scale: 1 + Math.max(0, 1 - (t - FACE) / 0.13) * 1.4, rot: -0.07, alpha: clamp((FACE + 0.75 - t) / 0.2, 0, 1) });
    // commentary
    const line = [...f.lines].reverse().find((l) => t >= l.t && t < l.t + 1.15);
    if (line && !(t >= TWIST && t < CLIMAX)) { const s = 14.5 * P; c.font = `900 ${s}px ${FONT}`; this.card(c, this.wrap(c, line.text.toUpperCase(), W * 0.8), mid, y + 6 * P, s, '#ffffff', { scale: backOut((t - line.t) / 0.16), rot: -0.012 }); }
    // the twist banner
    if (t >= TWIST && t < CLIMAX + 0.05) {
      const k = backOut((t - TWIST) / 0.22), s = 17 * P, real = !!f.twist;
      c.font = `900 ${s}px ${FONT}`;
      const ls = this.wrap(c, f.banner.text, W * 0.8), top = y + 8 * P;
      this.shout(c, f.banner.tag + (real ? '!' : ''), mid, top + 17 * P, 36 * P, W * 0.9, real ? '#ff5fa8' : '#ffffff', { scale: k, rot: -0.03 });
      this.card(c, ls, mid, top + 42 * P, s, GOLD, { scale: backOut((t - TWIST - 0.1) / 0.22), rot: 0.012 });
    }
    if (t >= KO && t < KO + 0.62) this.shout(c, f.ko, mid, H * (wall ? 0.63 : this.hook ? 0.47 : 0.42), 58 * P, W * 0.9, '#ff5fa8', { scale: 1 + Math.max(0, 1 - (t - KO) / 0.12) * 1.5, rot: -0.06 });
    else if (t >= KO + 0.62) {
      const wy = H * (wall ? (this.hook ? 0.6 : 0.58) : this.hook ? 0.44 : 0.36), W1 = f[f.winner];
      if (!W1) this.shout(c, 'DRAW!', mid, wy + 22 * P, 60 * P, W * 0.9, GOLD, { scale: backOut((t - KO - 0.62) / 0.22), rot: -0.04 });
      else {
      this.shout(c, nameOf(W1).toUpperCase(), mid, wy, 44 * P, W * 0.9, f.winner === 'A' ? '#ff6472' : '#5aadff', { scale: backOut((t - KO - 0.62) / 0.22), rot: -0.04 });
      this.shout(c, W1.n === 1 ? 'WINS!' : 'WIN!', mid, wy + 44 * P, 50 * P, W * 0.8, GOLD, { scale: backOut((t - KO - 0.7) / 0.22), rot: -0.04 });
      }
    }
    if (this.watermark) { c.globalAlpha = 0.72; c.font = `900 ${W * 0.04}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(this.watermark, mid, H * 0.83); c.globalAlpha = 1; }
  }
  /** The health bars: names, how many are still standing. Returns the y below them. */
  bars(c, y, P, W, t) {
    const h = 17 * P, gap = 34 * P, m = (this.hook ? 18 : 10) * P, w = (W - gap - m * 2) / 2;
    for (const k of ['A', 'B']) {
      const s = this[k], x = k === 'A' ? m : m + w + gap, hp = this.f ? barAt(this.f, k, t) : 1;
      const left = this.test !== 'brawl' ? s.n : this.f && t >= KO && k !== this.f.winner ? 0 : k === this.lastOne ? 1 : Math.max(1, Math.round(s.n * hp));
      rrect(c, x, y, w, h, 5 * P); c.fillStyle = '#ffffff'; c.fill();
      const fw = Math.max(0, w * hp); if (fw > 1) { c.save(); rrect(c, x, y, w, h, 5 * P); c.clip(); c.fillStyle = TEAM[k]; c.fillRect(k === 'A' ? x + w - fw : x, y, fw, h); c.restore(); }
      rrect(c, x, y, w, h, 5 * P); c.lineWidth = 2.6 * P; c.strokeStyle = INK; c.stroke();
      c.textBaseline = 'middle'; c.textAlign = k === 'A' ? 'left' : 'right';
      const label = s.n > 1 ? `${fmtCount(left)} ${nameOf(left === 1 ? { ...s, n: 1 } : s)}` : nameOf(s), fs = this.fit(c, label, 13 * P, w), tx = k === 'A' ? x : x + w, ty = y + h + 11 * P;
      c.lineJoin = 'round'; c.lineWidth = fs * 0.3; c.strokeStyle = '#ffffff'; c.strokeText(label, tx, ty); c.fillStyle = INK; c.fillText(label, tx, ty);
    }
    return y + h + 24 * P;
  }
  /** The clip's headline. Kept out of the strips TikTok and Shorts cover with their own buttons. */
  drawHook(c, W, H) {
    const top = H * 0.075, s = W * 0.072;
    c.font = `900 ${s}px ${FONT}`;
    const [a, b] = this.hook, la = [a].flat().flatMap((l) => this.wrap(c, l, W * 0.84)), h = this.card(c, la, W / 2, top, s, '#ffffff', { rot: -0.012 });
    return top + h + this.card(c, [b], W / 2, top + h - s * 0.1, s * 0.82, GOLD, { rot: 0.015 }) + s * 0.35;
  }
}

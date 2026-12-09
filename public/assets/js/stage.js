/*
 * Stage: the 3D fight arena. Builds the stadium, the two crowds and each power test's set, then plays
 * the physics timeline (from physics.simulate) as a directed scene: intro swoop, action, slow-mo finish,
 * victory orbit with confetti.
 *
 *   const st = new Stage(canvas, { onEvent, onFrame, layout: 'wide' | 'tall', quality, reduced, manual, festive })
 *                              // festive: Santa hats on the crowd and the fighters, and snow (the season; see app.js)
 *   st.setMatch(A, B, testId)  // idle preview; A/B = { e, n }
 *   st.play(result)            // events: ready, go, impact, lose, end, done
 *   st.skip();  st.renderAt(t) // manual mode (video export)
 */
import { Engine, Node, MAT, blob, cyl, torus, disc, lin, mixc, shade, updateWorld } from './gl.js';
import { makeAvatar, armStance } from './avatars.js';

// the intro opens on a face-off (fighters turn to the camera) for the first FACE share, then swings to the side
export const INTRO = 2.3, OUTRO = 3.6, FACE = 0.45;
/** The festive season, Dec 1 to Jan 6 on the visitor's clock: Santa hats and snow. ?xmas=1 or ?xmas=0 forces it. */
export function festive(d = new Date(), q = typeof location !== 'undefined' ? location.search : '') {
  const f = /[?&]xmas=([01])/.exec(q);
  if (f) return f[1] === '1';
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
}
const FALLS = { tug: 1, sumo: 1, truck: 1 };
// Nothing sinks into the floor: put() measures each posed body's lowest point (an analytic bound per shape, in the side's
// frame, which sits at the origin) and lifts the body onto what it stands on. Long bodies fall onto their side, not their nose.
const IDN = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const SIDEWAYS = { quad: 1, rex: 1, ant: 1, insect: 1 };
function shapeOf(g) {
  if (!g._lo) { const k = g.key.split(':'); g._lo = k[0] === 'blob' ? ['b', +k[1]] : k[0] === 'cyl' ? ['c', 0] : k[0] === 'torus' ? ['t', +k[1]] : ['d', 0]; }
  return g._lo;
}
function lowest(n, min) {
  if (!n.visible) return min;
  if (n.geo && n.cast !== false) {
    const w = n.world, sh = shapeOf(n.geo), r = Math.hypot(w[1], w[9]);
    let ext;
    if (sh[0] === 'b') { const l2 = Math.hypot(w[1], w[5], w[9]); ext = l2 + (Math.abs(w[1]) + Math.abs(w[5]) + Math.abs(w[9]) - l2) * (1 - sh[1]); }
    else ext = sh[0] === 'c' ? r + 0.5 * Math.abs(w[5]) : sh[0] === 't' ? r + sh[1] * Math.hypot(w[1], w[5], w[9]) : r;
    if (w[13] - ext < min) min = w[13] - ext;
  }
  for (const c of n.children) min = lowest(c, min);
  return min;
}
const NOFACE = { arm: 1, lift: 1 }; // fighters bolted to a prop: don't turn them round
// test sets loaded on demand (EXT_SRC: stage-fight.js, stage-wall.js): { build, anim, bounds, events, el, follow, cap, noFace, wide }
const EXT = {};
export function extendStage(sets) { Object.assign(EXT, sets); }
const EXT_SRC = { brawl: './stage-fight.js', wall: './stage-wall.js' }, extLoad = {};
const C = {
  red: lin('#ff4757'), blue: lin('#2e9bff'), gold: lin('#ffd23f'), white: lin('#ffffff'),
  redDeep: lin('#34142a'), blueDeep: lin('#10224a'), floor: lin('#1a1d48'), rope: lin('#d9a95b'),
  clay: lin('#d9a978'), straw: lin('#efd9a0'), wood: lin('#8a5a34'), woodLight: lin('#b07a48'),
  asphalt: lin('#2b2f45'), line: lin('#f4f4f8'), mud: lin('#5c3b26'), dust: lin('#e8d6bd'), steel: lin('#7d8797'),
  track: lin('#c4563a'), navy: lin('#3a3f78')
};
const SPH = blob(1, 1, 24, 16), SPHL = blob(1, 1, 12, 8), BOX = blob(0.22, 0.22, 20, 12), FLAT = blob(0.18, 0.5, 32, 10);
const CYL = cyl(1, 16), CYLH = cyl(1, 28), DISC = disc(48), RING = torus(0.06, 64, 8), TIRE = torus(0.45, 24, 10), CONE = cyl(0, 32);
// low-poly pieces for the crowd in the stands (hundreds of them, always far away)
const FAN_BODY = blob(0.35, 0.35, 10, 6), FAN_HEAD = blob(1, 1, 10, 7), FAN_ARM = cyl(1, 6), FAN_SIGN = blob(0.15, 0.15, 6, 4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const backOut = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
function P(geo, col, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const n = new Node(geo, col, mat); n.at(x, y, z); n.scl(sx, sy ?? sx, sz ?? sx); n.rot(rx, ry, rz); return n; }
/** What a lazily loaded test set needs from here. */
export const kit = () => ({ C, P, SPH, SPHL, BOX, FLAT, CYL, CYLH, DISC, RING, CONE, TIRE, clamp, lerp, ease, easeOut, rng, frameAt, Rope, sagPath, Node, MAT, lin, shade, makeAvatar, updateWorld });

// sky colours are sRGB; fog must match them after tone mapping, so invert ACES once
const aces = (x) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);
function invTone(srgb, exposure) {
  return srgb.map((c) => { const y = Math.pow(c, 2.2); let lo = 0, hi = 8; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (aces(m * exposure) < y) lo = m; else hi = m; } return (lo + hi) / 2; });
}
const SKY = { top: [0.09, 0.08, 0.27], bot: [0.24, 0.17, 0.47], glow: [0.33, 0.2, 0.62] };
const EXPOSURE = 0.95;
const FOG = invTone(SKY.bot, EXPOSURE);

function frameAt(frames, t) {
  if (!frames || !frames.length) return null;
  if (t <= frames[0].t) return frames[0];
  const last = frames[frames.length - 1];
  if (t >= last.t) return last;
  let lo = 0, hi = frames.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (frames[m].t <= t) lo = m; else hi = m; }
  const a = frames[lo], b = frames[hi], k = (t - a.t) / (b.t - a.t || 1);
  const o = {};
  for (const key in a) o[key] = typeof a[key] === 'number' ? a[key] + (b[key] - a[key]) * k : a[key];
  return o;
}

// ------------------------------------------------------------------ props
class Rope {
  constructor(parent, color, r, n = 26) {
    this.segs = [];
    this.r = r;
    for (let i = 0; i < n; i++) { const s = new Node(CYL, color, MAT.cloth); s.visible = false; parent.add(s); this.segs.push(s); }
  }
  set(pts) {
    const segs = this.segs;
    let k = 0;
    for (let i = 0; i < pts.length - 1 && k < segs.length; i++, k++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const len = Math.hypot(dx, dy, dz) || 1e-4;
      const s = segs[k];
      s.visible = true;
      s.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      s.rot(Math.acos(clamp(dy / len, -1, 1)), Math.atan2(dx, dz), 0);
      s.scl(this.r, len * 1.04, this.r);
    }
    for (; k < segs.length; k++) segs[k].visible = false;
  }
}
function sagPath(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n; pts.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * sag, lerp(a[2], b[2], k)]); }
  return pts;
}

/** Display length for real-world objects (same compression as fighters). */
const dlen = (m) => 1.75 * Math.pow(m / 1.75, 0.58);

function vehicle(id) {
  const root = new Node(), body = new Node();
  root.add(body);
  const wheels = [];
  const wheel = (x, z, r, col = lin('#1f2230')) => {
    const w = new Node(); w.at(x, r, z);
    w.add(P(TIRE, col, MAT.vinyl, 0, 0, 0, r * 0.72, r * 0.72, r * 0.72, Math.PI / 2, 0, 0));
    w.add(P(CYL, lin('#c9ced8'), MAT.metal, 0, 0, 0, r * 0.45, r * 0.5, r * 0.45, Math.PI / 2, 0, 0));
    body.add(w); wheels.push({ w, r });
  };
  let len = 4.5, H = 1.5;
  const win = lin('#1d2b4a');
  switch (id) {
    case 'toycar': case 'car': {
      const toy = id === 'toycar';
      len = toy ? 0.15 : 4.5;
      const col = toy ? lin('#ff3e7f') : lin('#ff5a3c');
      body.add(P(BOX, col, MAT.vinyl, 0, 0.42, 0, 0.5, 0.2, 0.24));
      body.add(P(BOX, col, MAT.vinyl, -0.06, 0.66, 0, 0.28, 0.16, 0.21));
      body.add(P(BOX, win, MAT.eye, -0.06, 0.67, 0, 0.29, 0.11, 0.215));
      for (const s of [-1, 1]) body.add(P(SPH, lin('#fff6c8'), MAT.unlit, 0.49, 0.45, s * 0.15, 0.03, 0.035, 0.05));
      for (const x of [-0.3, 0.3]) for (const z of [-0.22, 0.22]) wheel(x, z, 0.13);
      H = 0.8; break;
    }
    case 'wagon': {
      len = 1.0; const col = lin('#e63946');
      body.add(P(BOX, col, MAT.vinyl, 0, 0.32, 0, 0.5, 0.13, 0.3));
      body.add(P(CYL, lin('#333'), MAT.metal, 0.62, 0.3, 0, 0.02, 0.3, 0.02, 0, 0, Math.PI / 2 - 0.3));
      for (const x of [-0.32, 0.32]) for (const z of [-0.28, 0.28]) wheel(x, z, 0.12, lin('#2a2a2a'));
      H = 0.5; break;
    }
    case 'barrow': {
      len = 1.4; const col = lin('#2e9bff');
      body.add(P(BOX, col, MAT.metal, 0, 0.45, 0, 0.4, 0.16, 0.3));
      body.add(P(SPH, lin('#b8874f'), MAT.cloth, 0, 0.6, 0, 0.36, 0.12, 0.26));
      for (const z of [-0.18, 0.18]) body.add(P(CYL, C.wood, MAT.vinyl, -0.45, 0.38, z, 0.025, 0.5, 0.025, 0, 0, Math.PI / 2 + 0.3));
      wheel(0.42, 0, 0.16);
      H = 0.7; break;
    }
    case 'golfcart': {
      len = 2.4;
      body.add(P(BOX, lin('#f4f4f4'), MAT.vinyl, 0, 0.35, 0, 0.5, 0.15, 0.3));
      body.add(P(BOX, lin('#2f8f5b'), MAT.cloth, -0.1, 0.55, 0, 0.18, 0.08, 0.27));
      body.add(P(BOX, lin('#f4f4f4'), MAT.vinyl, 0, 1.0, 0, 0.44, 0.03, 0.32));
      for (const x of [-0.38, 0.32]) for (const z of [-0.26, 0.26]) body.add(P(CYL, lin('#cccccc'), MAT.metal, x, 0.72, z, 0.015, 0.55, 0.015));
      for (const x of [-0.3, 0.3]) for (const z of [-0.27, 0.27]) wheel(x, z, 0.12);
      H = 1.05; break;
    }
    case 'pickup': {
      len = 5.5; const col = lin('#2e9bff');
      body.add(P(BOX, col, MAT.vinyl, 0, 0.42, 0, 0.5, 0.17, 0.24));
      body.add(P(BOX, col, MAT.vinyl, 0.15, 0.68, 0, 0.18, 0.17, 0.22));
      body.add(P(BOX, win, MAT.eye, 0.17, 0.7, 0, 0.185, 0.11, 0.225));
      body.add(P(BOX, shade(col, 0.6), MAT.vinyl, -0.25, 0.55, 0, 0.22, 0.04, 0.2));
      for (const x of [-0.3, 0.32]) for (const z of [-0.23, 0.23]) wheel(x, z, 0.14);
      H = 0.9; break;
    }
    case 'van': {
      len = 7.5;
      body.add(P(BOX, lin('#ffd23f'), MAT.vinyl, 0.36, 0.38, 0, 0.14, 0.2, 0.24));
      body.add(P(BOX, win, MAT.eye, 0.42, 0.46, 0, 0.09, 0.08, 0.245));
      body.add(P(BOX, lin('#f2f2f6'), MAT.vinyl, -0.12, 0.5, 0, 0.36, 0.3, 0.26));
      body.add(P(BOX, lin('#ff4757'), MAT.unlit, -0.12, 0.52, 0.262, 0.25, 0.07, 0.004));
      for (const x of [-0.32, 0.33]) for (const z of [-0.25, 0.25]) wheel(x, z, 0.12);
      H = 0.82; break;
    }
    case 'bus': {
      len = 12;
      body.add(P(BOX, lin('#ffc21a'), MAT.vinyl, 0, 0.36, 0, 0.5, 0.25, 0.12));
      body.add(P(BOX, win, MAT.eye, 0, 0.45, 0, 0.47, 0.08, 0.125));
      body.add(P(BOX, lin('#202020'), MAT.vinyl, 0, 0.2, 0, 0.5, 0.03, 0.122));
      for (const x of [-0.33, 0.36]) for (const z of [-0.12, 0.12]) wheel(x, z, 0.07);
      H = 0.62; break;
    }
    case 'semi': {
      len = 18;
      body.add(P(BOX, lin('#e63946'), MAT.vinyl, 0.43, 0.25, 0, 0.07, 0.15, 0.08));
      body.add(P(BOX, win, MAT.eye, 0.47, 0.3, 0, 0.035, 0.05, 0.082));
      body.add(P(BOX, lin('#eef0f6'), MAT.vinyl, -0.08, 0.3, 0, 0.42, 0.17, 0.085));
      body.add(P(BOX, lin('#2e9bff'), MAT.unlit, -0.08, 0.32, 0.087, 0.3, 0.05, 0.003));
      for (const x of [-0.42, -0.3, 0.2, 0.43]) for (const z of [-0.08, 0.08]) wheel(x, z, 0.045);
      H = 0.48; break;
    }
    case 'sleigh': {
      // Santa's sleigh: gold runners curling up at the front, a red body, a sack and parcels behind the seat
      len = 3.2;
      const red = lin('#c8102e'), gold = C.gold, trim = lin('#f4d35e');
      for (const z of [-0.2, 0.2]) {
        body.add(P(BOX, gold, MAT.metal, -0.04, 0.02, z, 0.42, 0.012, 0.016));
        body.add(P(CYL, gold, MAT.metal, 0.42, 0.075, z, 0.012, 0.13, 0.012, 0, 0, 0.75));
        body.add(P(SPH, gold, MAT.metal, 0.46, 0.13, z, 0.022));
        for (const x of [-0.28, 0.2]) body.add(P(CYL, gold, MAT.metal, x, 0.07, z, 0.01, 0.1, 0.01));
      }
      body.add(P(BOX, red, MAT.vinyl, -0.04, 0.17, 0, 0.32, 0.07, 0.21));
      body.add(P(BOX, red, MAT.vinyl, 0.27, 0.22, 0, 0.07, 0.09, 0.2, 0, 0, -0.45));
      body.add(P(BOX, red, MAT.vinyl, -0.31, 0.3, 0, 0.06, 0.15, 0.21));
      body.add(P(BOX, trim, MAT.metal, -0.04, 0.245, 0, 0.33, 0.01, 0.215));
      body.add(P(BOX, lin('#5a1020'), MAT.cloth, -0.12, 0.25, 0, 0.12, 0.02, 0.18));
      body.add(P(SPH, lin('#b98a52'), MAT.cloth, -0.17, 0.35, 0.02, 0.12, 0.13, 0.13));
      for (const [x, y, z, s, c] of [[-0.02, 0.29, -0.11, 0.05, '#22c39a'], [0.06, 0.28, 0.09, 0.045, '#2e9bff'], [-0.04, 0.35, 0.06, 0.04, '#ffd23f']]) {
        body.add(P(BOX, lin(c), MAT.vinyl, x, y, z, s, s, s));
        body.add(P(BOX, C.white, MAT.cloth, x, y, z, s * 1.02, s * 1.02, s * 0.22));
      }
      H = 0.5; break;
    }
    case 'jet': {
      len = 70;
      body.add(P(SPH, lin('#f4f6fb'), MAT.vinyl, 0, 0.12, 0, 0.5, 0.06, 0.06));
      body.add(P(BOX, lin('#cfd6e4'), MAT.vinyl, 0.02, 0.1, 0, 0.1, 0.008, 0.42, 0, 0.35, 0));
      body.add(P(BOX, lin('#2e9bff'), MAT.vinyl, -0.44, 0.2, 0, 0.05, 0.08, 0.006, 0, 0, -0.4));
      body.add(P(BOX, lin('#cfd6e4'), MAT.vinyl, -0.44, 0.12, 0, 0.04, 0.005, 0.14));
      for (const z of [-0.2, 0.2]) body.add(P(CYL, lin('#9aa4b6'), MAT.metal, 0.06, 0.07, z, 0.022, 0.08, 0.022, 0, 0, Math.PI / 2));
      for (const x of [-0.05, 0.38]) wheel(x, 0, 0.025);
      H = 0.25; break;
    }
  }
  const L = dlen(len);
  root.add(body);
  body.scl(L);
  return { root, body, wheels, L, H: H * L, hitchX: L * 0.5 };
}

// ------------------------------------------------------------------ the stage
export class Stage {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.onEvent = opts.onEvent || (() => {});
    this.onFrame = opts.onFrame || null;
    this.layout = opts.layout || 'wide';
    this.reduced = !!opts.reduced;
    this.manual = !!opts.manual;
    this.festive = !!opts.festive;
    const low = opts.quality === 'low';
    this.eng = new Engine(canvas, { shadowSize: low ? 1024 : 2048, preserve: !!opts.preserve });
    this.dpr = opts.dpr || Math.min(low ? 1.5 : 2, window.devicePixelRatio || 1);
    this.scene = new Node();
    this.world = new Node();
    this.scene.add(this.world);
    this.buildArena();
    this.set = new Node(); this.world.add(this.set);
    this.fx = new Node(); this.world.add(this.fx);
    this.cam = { eye: [0, 4, 12], target: [0, 1, 0], fov: 0.62 };
    this.camSmooth = null;
    this.inset = { top: 0, bottom: 0 }; this.insetS = null;
    this.state = 'empty';
    this.t0 = 0; this.time = 0;
    this.fired = new Set();
    this.res = null;
    this.buildFx();
    if (!this.manual) this.loop();
  }

  // ---------------------------------------------------------------- environment
  buildArena() {
    const w = this.world;
    this.floor = P(DISC, C.floor, MAT.ground, 0, 0, 0, 90, 1, 90).noShadow();
    w.add(this.floor);
    // bleachers: curved stands full of toy fans, red supporters on the left, blue on the right
    const stands = new Node();
    const crowd = new Node();
    const r = rng(7);
    const skins = ['#ffd6b0', '#f1c29c', '#e8b48a', '#c98d62', '#a86b4a', '#7a4a32'].map(lin);
    const hairs = ['#2b1a10', '#4a2f1d', '#141414', '#d89a3a', '#7a3b12', '#e6e8ef'].map(lin);
    const neutral = [lin('#ffd23f'), lin('#f4f4f8'), lin('#9b5cff'), lin('#22c39a')];
    const seatA = lin('#262a5c'), seatB = lin('#2c3168');
    this.fans = [];
    const rh = rng(11), hatRed = lin('#d62839');
    for (let row = 0; row < 5; row++) {
      const R = 26 + row * 2.2, y = row * 1.05;
      const steps = 46 + row * 4;
      for (let i = 0; i < steps; i++) {
        const a = Math.PI * (0.06 + 0.88 * (i / (steps - 1)));
        const x = Math.cos(a) * R, z = -Math.sin(a) * R * 0.75 - 6;
        stands.add(P(BOX, row % 2 ? seatA : seatB, MAT.vinyl, x, y + 0.4, z, 1.6, 0.5, 1.1, 0, -a + Math.PI / 2, 0).noShadow().still());
        if (r() > 0.86) continue;
        const side = x < 0 ? 'A' : 'B';
        const team = r() < 0.72 ? (side === 'A' ? C.red : C.blue) : neutral[Math.floor(r() * neutral.length)];
        const col = shade(team, 0.8 + r() * 0.25), skin = skins[Math.floor(r() * skins.length)];
        const g = new Node().at(x + (r() - 0.5) * 0.5, y + 0.9, z + (r() - 0.5) * 0.25);
        g.r[1] = Math.atan2(-g.p[0], -g.p[2]);
        const sc = 0.95 + r() * 0.2;
        g.scl(sc);
        g.add(P(FAN_BODY, col, MAT.cloth, 0, 0.36, 0, 0.3, 0.36, 0.22).noShadow().still());
        g.add(P(FAN_HEAD, skin, MAT.vinyl, 0, 0.92, 0, 0.23).noShadow().still());
        if (r() < 0.7) g.add(P(FAN_HEAD, hairs[Math.floor(r() * hairs.length)], MAT.vinyl, 0, 1.02, -0.04, 0.24, 0.16, 0.24).noShadow().still());
        else if (r() < 0.5) g.add(P(FAN_HEAD, team, MAT.cloth, 0, 1.04, 0, 0.25, 0.13, 0.25).noShadow().still());
        if (this.festive && rh() < 0.8) {
          const hat = new Node().at(0, 1.1, -0.01); hat.r[0] = -0.3;
          hat.add(P(CONE, hatRed, MAT.cloth, 0, 0.17, 0, 0.21, 0.36, 0.21).noShadow().still(), P(FAN_HEAD, C.white, MAT.cloth, 0, 0, 0, 0.25, 0.07, 0.25).noShadow().still(), P(FAN_HEAD, C.white, MAT.cloth, 0, 0.36, 0, 0.065).noShadow().still());
          g.add(hat.still());
        }
        const arms = [];
        for (const sd of [-1, 1]) {
          const arm = new Node().at(sd * 0.27, 0.62, 0);
          arm.add(P(FAN_ARM, col, MAT.cloth, 0, 0.22, 0, 0.065, 0.44, 0.065).noShadow().still(), P(FAN_HEAD, skin, MAT.vinyl, 0, 0.46, 0, 0.085).noShadow().still());
          g.add(arm); arms.push(arm);
        }
        const roll = r();
        if (roll < 0.1) g.add(P(FAN_SIGN, r() < 0.5 ? C.white : C.gold, MAT.unlit, 0, 1.55, 0.08, 0.5, 0.3, 0.03).noShadow().still(), P(FAN_ARM, C.wood, MAT.vinyl, 0, 1.2, 0.06, 0.03, 0.5, 0.03).noShadow().still());
        else if (roll < 0.17) arms[1].add(P(FAN_SIGN, team, MAT.vinyl, 0, 0.62, 0.02, 0.1, 0.22, 0.05).noShadow().still());
        crowd.add(g);
        this.fans.push({ g, arms, base: g.p[1], ph: r() * 10, side, sp: 0.8 + r() * 0.5, wave: r() < 0.5 });
      }
    }
    // LED boards along the front of the stands
    for (let i = 0; i < 18; i++) {
      const a = Math.PI * (0.08 + 0.84 * (i / 17));
      const R = 24.6, x = Math.cos(a) * R, z = -Math.sin(a) * R * 0.75 - 6;
      stands.add(P(BOX, [C.red, C.gold, C.blue][i % 3], MAT.unlit, x, 0.45, z, 1.9, 0.32, 0.08, 0, -a + Math.PI / 2, 0).noShadow().still());
    }
    this.stands = new Node(); this.stands.add(stands, crowd);
    w.add(this.stands);
    // light towers glowing in the distance
    for (const s of [-1, 1]) {
      const tower = new Node(); tower.at(s * 22, 0, -18);
      tower.add(P(CYL, lin('#3a3f78'), MAT.vinyl, 0, 6, 0, 0.25, 12, 0.25).noShadow());
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) tower.add(P(SPHL, lin('#fff4d6'), MAT.unlit, (i - 1) * 0.9, 12.3 + j * 0.8, 0.3, 0.32));
      const g = P(DISC, lin('#ffe9b8'), MAT.glow, 0, 12.6, 0.6, 3.4, 1, 3.4, Math.PI / 2, 0, 0); g.alpha = 0.6; tower.add(g);
      w.add(tower);
    }
    // team spotlights on the floor
    this.spotA = P(DISC, C.red, MAT.glow, -4, 0.02, 0, 6, 1, 4); this.spotA.alpha = 0.2;
    this.spotB = P(DISC, C.blue, MAT.glow, 4, 0.02, 0, 6, 1, 4); this.spotB.alpha = 0.2;
    w.add(this.spotA, this.spotB);
  }

  buildFx() {
    // confetti
    this.confetti = [];
    const cols = [C.red, C.blue, C.gold, C.white, lin('#22c39a'), lin('#9b5cff')];
    const r = rng(42);
    for (let i = 0; i < 140; i++) {
      const n = P(BOX, cols[i % cols.length], MAT.unlit, 0, -10, 0, 0.07, 0.012, 0.045).noShadow();
      n.d = { x: r() * 2 - 1, z: r() * 2 - 1, sp: 0.5 + r(), ph: r() * 10, rs: 4 + r() * 8, delay: r() * 0.6 };
      n.visible = false;
      this.fx.add(n); this.confetti.push(n);
    }
    // impact flash + shockwave
    this.flash = P(DISC, lin('#fff3c4'), MAT.glow, 0, 1, 0, 1, 1, 1, Math.PI / 2, 0, 0); this.flash.visible = false;
    this.wave = P(RING, C.gold, MAT.unlit, 0, 0.05, 0, 1, 1, 1).noShadow(); this.wave.visible = false;
    this.fx.add(this.flash, this.wave);
    // dust puffs
    this.dust = [];
    for (let i = 0; i < 40; i++) { const d = P(DISC, C.dust, MAT.blob, 0, 0, 0, 0.3, 1, 0.3, Math.PI / 2, 0, 0); d.visible = false; d.k = i; this.fx.add(d); this.dust.push(d); }
    // snow (the festive season): flakes drift down through the whole scene
    this.snow = [];
    if (this.festive) {
      const r2 = rng(5);
      for (let i = 0; i < 260; i++) { const n = P(SPHL, C.white, MAT.unlit, 0, -10, 0, 0.04).noShadow(); n.d = { x: r2(), z: r2(), y: r2(), sp: 0.55 + r2() * 0.5, ph: r2() * 10, sz: 0.7 + r2() * 0.6 }; this.fx.add(n); this.snow.push(n); }
    }
    // sweat
    this.sweat = [];
    for (let i = 0; i < 24; i++) { const s = P(SPHL, lin('#8fd3ff'), MAT.eye, 0, 0, 0, 0.03); s.visible = false; this.fx.add(s); this.sweat.push(s); }
  }

  // ---------------------------------------------------------------- matchup + test set
  setMatch(A, B, testId, { keepCam = false } = {}) {
    const same = this.match && this.match.A.e === A.e && this.match.A.n === A.n && this.match.B.e === B.e && this.match.B.n === B.n;
    const sameTest = this.match && this.match.test === testId;
    this.match = { A, B, test: testId };
    this.state = 'idle';
    this.res = null;
    this.fired.clear();
    this.spawnAt = this.now();
    this.spawnSides = same ? null : { A: !this.prevA || this.prevA.e !== A.e || this.prevA.n !== A.n, B: !this.prevB || this.prevB.e !== B.e || this.prevB.n !== B.n };
    this.prevA = A; this.prevB = B;
    this.setPopAt = sameTest ? -10 : this.now();
    this.build(null);
    if (!keepCam && !this.camSmooth) this.camSmooth = null;
  }

  visCap(av, n, test) {
    if (n <= 1) return 1;
    const H = av.H;
    const cap = H > 2.2 ? 8 : H > 1.4 ? 30 : H > 0.7 ? 48 : H > 0.35 ? 70 : 96;
    const x = EXT[test] && EXT[test].cap;
    return Math.min(n, test === 'arm' ? Math.min(cap, 12) : test === 'lift' ? Math.min(cap, 28) : x ? Math.min(cap, x) : cap);
  }

  makeSide(key, s, test, res) {
    const sign = key === 'A' ? -1 : 1;
    const hat = this.festive;
    const proto = makeAvatar(s.e, { seed: 0, hat });
    let engaged = s.n;
    const limited = test === 'sumo' || test === 'arm' || test === 'lift' || test === 'seesaw';
    if (res && res[key] && res[key].engaged !== undefined && limited) engaged = res[key].engaged;
    const vis = this.visCap(proto, limited ? Math.max(1, engaged) : s.n, test);
    const avs = [proto];
    for (let i = 1; i < vis; i++) avs.push(makeAvatar(s.e, { seed: i, hat }));
    const node = new Node();
    for (const av of avs) node.add(av.root);
    // spectators (did not fit: sumo ring, arm, platform)
    const spect = [];
    const extra = Math.min(Math.max(0, s.n - Math.max(engaged, vis)), 14);
    if (limited && extra > 0 && s.n > engaged) {
      for (let i = 0; i < extra; i++) { const av = makeAvatar(s.e, { seed: 100 + i, hat }); spect.push(av); node.add(av.root); }
    }
    return { key, sign, e: s.e, n: s.n, avs, spect, node, H: proto.H, L: proto.L, W: proto.W, vis, engaged, col: key === 'A' ? C.red : C.blue };
  }

  /** Grid formation behind a front point, rows going away from the centre. */
  grid(side, n, { cols, spx = 1.08, spz = 1.18, jitter = 0.12, seed = 1 } = {}) {
    const r = rng(seed + (side.key === 'A' ? 0 : 99));
    const c = cols || clamp(Math.round(Math.sqrt(n * 0.85)), 1, 11);
    const dx = side.L * spx + 0.04, dz = side.W * spz + 0.04;
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / c), col = i % c;
      const inRow = Math.min(c, n - row * c);
      out.push({ x: row * dx + (row ? (r() - 0.5) * dx * jitter : 0), z: (col - (inRow - 1) / 2) * dz + (n > 1 ? (r() - 0.5) * dz * jitter : 0), row, col });
    }
    return { slots: out, depth: Math.ceil(n / c) * dx, width: Math.min(c, n) * dz, cols: c, dx, dz };
  }

  build(res) {
    const { A, B, test } = this.match;
    // clear
    this.set.children.length = 0;
    this.sides = { A: this.makeSide('A', A, test, res), B: this.makeSide('B', B, test, res) };
    const SA = this.sides.A, SB = this.sides.B;
    this.set.add(SA.node, SB.node);
    this.props = {};
    const build = { tug: this.buildTug, sumo: this.buildSumo, arm: this.buildArm, lift: this.buildLift, truck: this.buildTruck, charge: this.buildCharge, sprint: this.buildSprint, seesaw: this.buildSeesaw }[test] || (EXT[test] && EXT[test].build) || this.buildWait;
    if (build === this.buildWait) this.loadExt(test);
    build.call(this, SA, SB, res);
    for (const s of [SA, SB]) s.avs.forEach((av, i) => { av.idx = i; av.ph = i * 1.7 + (s.key === 'B' ? 0.5 : 0); });
    this.computeBounds();
  }

  /** A test whose set is still loading: line both sides up, then rebuild when it arrives. */
  loadExt(test) {
    if (!EXT_SRC[test]) return;
    if (!extLoad[test]) extLoad[test] = import(EXT_SRC[test]);
    extLoad[test].then(() => { if (!this.disposed && this.match && this.match.test === test && EXT[test]) { this.build(this.res); this.setPopAt = this.now(); } });
  }
  buildWait(SA, SB) {
    this.placeGrid(SA, -1, {}); this.placeGrid(SB, 1, {});
    this.spot(SA, SB, 3);
  }
  animWait(ctx) {
    for (const s of [this.sides.A, this.sides.B]) s.avs.forEach((av) => this.put(av, s, av.home[0], 0, av.home[2], av.yaw, { mode: 'idle' }, ctx));
  }

  placeGrid(side, frontX, { y = 0, z0 = 0, opts = {} } = {}) {
    const g = this.grid(side, side.avs.length, opts);
    side.g = g;
    side.avs.forEach((av, i) => {
      const s = g.slots[i];
      av.home = [frontX + side.sign * (s.x + side.L / 2), y, z0 + s.z];
      av.yaw = side.sign < 0 ? Math.PI / 2 : -Math.PI / 2;
      av.slot = s;
    });
    return g;
  }
  placeSpectators(side, cx, radius) {
    side.spect.forEach((av, i) => {
      const a = (side.sign < 0 ? Math.PI : 0) + (i / Math.max(1, side.spect.length - 1) - 0.5) * 1.6;
      const R = radius + side.L * 0.8 + (i % 2) * side.L;
      av.home = [cx + Math.cos(a) * R, 0, Math.sin(a) * R * 0.8 - radius * 0.2];
      av.yaw = Math.atan2(cx - av.home[0], -av.home[2]);
      av.spectator = true;
    });
  }

  buildTug(SA, SB) {
    const gap = Math.max(SA.L, SB.L) * 0.35 + 0.35;
    this.placeGrid(SA, -gap, { opts: { cols: clamp(Math.round(Math.sqrt(SA.avs.length * 0.5)), 1, 7), spx: 0.95 } });
    this.placeGrid(SB, gap, { opts: { cols: clamp(Math.round(Math.sqrt(SB.avs.length * 0.5)), 1, 7), spx: 0.95 } });
    const p = this.props;
    p.ropes = [];
    const rr = clamp(Math.min(SA.H, SB.H) * 0.02, 0.012, 0.05);
    for (let i = 0; i < SA.g.cols + SB.g.cols; i++) p.ropes.push(new Rope(this.set, C.rope, rr, 22));
    p.knot = P(SPH, C.red, MAT.cloth, 0, 0.5, 0, rr * 3.2, rr * 4, rr * 2.4);
    p.flag = P(BOX, C.red, MAT.cloth, 0, 0.5, 0, rr * 0.6, rr * 7, rr * 4);
    this.set.add(p.knot, p.flag);
    p.mud = P(DISC, C.mud, MAT.vinyl, 0, 0.012, 0, 0.9 + gap, 1, 1.2 + Math.max(SA.g.width, SB.g.width) * 0.3).noShadow();
    p.line = P(BOX, C.line, MAT.unlit, 0, 0.02, 0, 0.03, 0.01, 1.4 + Math.max(SA.g.width, SB.g.width) * 0.55);
    this.set.add(p.mud, p.line);
    this.platform(SA, SB);
  }

  buildSumo(SA, SB) {
    const need = SA.avs.length * SA.L * SA.W + SB.avs.length * SB.L * SB.W;
    const R = clamp(Math.sqrt(need / (Math.PI * 0.42)), 1.7, 9) + Math.max(SA.L, SB.L) * 0.3;
    const p = this.props; p.R = R;
    const hgt = clamp(R * 0.08, 0.12, 0.4);
    p.h = hgt;
    p.dohyo = new Node();
    p.dohyo.add(P(CYLH, C.clay, MAT.vinyl, 0, hgt / 2, 0, R * 1.18, hgt, R * 1.18));
    p.dohyo.add(P(CYLH, shade(C.clay, 0.8), MAT.vinyl, 0, hgt * 0.35, 0, R * 1.3, hgt * 0.7, R * 1.3));
    p.dohyo.add(P(RING, C.straw, MAT.cloth, 0, hgt + 0.01, 0, R, 1.6, R));
    for (const s of [-1, 1]) p.dohyo.add(P(BOX, C.white, MAT.unlit, s * R * 0.12, hgt + 0.005, 0, 0.03, 0.006, R * 0.18));
    this.set.add(p.dohyo);
    const fit = (side) => { const g = this.grid(side, side.avs.length, { cols: clamp(Math.round(Math.sqrt(side.avs.length * 0.55)), 1, 7), spx: 0.9, spz: 1.0 }); return g; };
    for (const s of [SA, SB]) {
      const g = fit(s); s.g = g;
      const other = s === SA ? SB : SA;
      const zoff = s.avs.length > other.avs.length * 2 ? -Math.max(0, g.width / 2 - other.W * 0.6) : 0; // crowd sits behind, lone fighter stays in view
      s.avs.forEach((av, i) => { const sl = g.slots[i]; av.home = [s.sign * (0.04 + sl.x + s.L / 2), hgt, sl.z + zoff]; av.yaw = s.sign < 0 ? Math.PI / 2 : -Math.PI / 2; av.slot = sl; });
      this.placeSpectators(s, 0, R * 1.3);
    }
    this.spot(SA, SB, R);
  }

  buildArm(SA, SB, res) {
    const p = this.props;
    const hmin = Math.min(SA.H, SB.H), hmax = Math.max(SA.H, SB.H);
    let th = clamp(hmin * 0.5, 0.18, 1.1), tw = clamp(hmax * 0.32, 0.35, 1.6);
    // four-legged sides sit up and paw-wrestle (the elephant uses its trunk): each sits where its face clears the middle and its
    // paw still reaches it; the paws meet a little below the lower shoulder, and the table fits under them
    p.cq = null;
    for (const sd of [SA, SB]) {
      const av = sd.avs[0], k = armStance(av), H = av.H;
      sd.stance = k;
      if (!k) continue;
      k.dist = k.trunk ? Math.max(k.fz * H + 0.03 * H, 0.15) : Math.max(k.fz * H + 0.04 * H, (k.sz + k.leg * 0.55) * H);
      if (!k.trunk) p.cq = Math.min(p.cq ?? Infinity, (k.sy - k.leg * 0.3) * H);
    }
    for (const sd of [SA, SB]) { const k = sd.stance; if (k && !k.trunk) tw = Math.min(tw, (k.dist - (k.sz + 0.08) * sd.avs[0].H) * 0.9); }
    if (p.cq != null) th = Math.min(th, p.cq * 0.62);
    th = Math.max(th, 0.08); tw = Math.max(tw, 0.1);
    p.th = th; p.tw = tw;
    p.table = new Node();
    p.table.add(P(BOX, C.woodLight, MAT.vinyl, 0, th, 0, tw, th * 0.06 + 0.02, tw * 0.6));
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.table.add(P(CYL, C.wood, MAT.vinyl, x * tw * 0.8, th / 2, z * tw * 0.45, 0.04, th, 0.04));
    for (const s of [-1, 1]) p.table.add(P(CYL, s < 0 ? C.red : C.blue, MAT.vinyl, s * tw * 0.55, th + 0.04, 0, 0.07, 0.03, 0.07));
    this.set.add(p.table);
    for (const s of [SA, SB]) {
      const front = s.avs[0];
      const q = front.kind === 'quad';
      front.home = [s.sign * (q ? s.stance.dist : tw + s.L * 0.28), 0, 0];
      front.yaw = s.sign < 0 ? Math.PI / 2 : -Math.PI / 2;
      // arm wrestling is a duel (physics.js sends one champion per side)
      this.placeSpectators(s, 0, tw + s.L * 2.3);
      // forearms (props)
      const col = s.avs[0].skin || s.avs[0].mainCol;
      const r = clamp(s.H * 0.035, 0.03, 0.2);
      s.fore = P(SPH, col, MAT.vinyl, 0, 0, 0, r, 1, r);
      s.fist = P(SPH, col, MAT.vinyl, 0, 0, 0, r * 1.5);
      s.foreR = r;
      const dq = res && res[s.key] && res[s.key].dq;
      s.dq = !!dq;
      if (!dq && !q) this.set.add(s.fore, s.fist);
    }
    this.spot(SA, SB, tw * 2);
  }

  buildLift(SA, SB) {
    const p = this.props;
    // station for each lifting side: platform carrying the other side's riders
    const station = (lifter, load) => {
      const g = this.grid(load, Math.min(load.avs.length, 16), { cols: clamp(Math.round(Math.sqrt(Math.min(load.avs.length, 16))), 1, 5), spx: 1.0, spz: 1.05, jitter: 0.05 });
      const w = Math.max(g.width + load.W * 0.3, 0.6 + load.W), d = Math.max(g.depth + load.L * 0.15, 0.6 + load.L * 0.6);
      return { g, w, d };
    };
    const stA = station(SA, SB), stB = station(SB, SA);
    const reach = (s) => s.avs[0].kind === 'human' || s.avs[0].kind === 'ape' || s.avs[0].kind === 'roo' ? s.H * 1.12 : s.H * 0.72;
    const sepA = stA.d / 2 + SA.L * 0.9 + 0.3, sepB = stB.d / 2 + SB.L * 0.9 + 0.3;
    const cxA = -sepA, cxB = sepB;
    p.st = [];
    for (const [lifter, load, st, cx] of [[SA, SB, stA, cxA], [SB, SA, stB, cxB]]) {
      const y0 = reach(lifter);
      const plat = new Node();
      plat.add(P(FLAT, C.woodLight, MAT.vinyl, 0, 0, 0, st.d / 2 + 0.08, 0.05, st.w / 2 + 0.08));
      plat.add(P(BOX, load.col, MAT.unlit, 0, -0.06, st.w / 2 + 0.09, st.d / 2, 0.02, 0.01));
      this.set.add(plat);
      // riders: the load side stands on top (separate avatars)
      const riders = [];
      st.g.slots.forEach((sl, i) => {
        const av = makeAvatar(load.e, { seed: 50 + i });
        av.rideOff = [-(sl.x - st.g.depth / 2 + load.L / 2) * 0.9, sl.z];
        av.yaw = load.sign < 0 ? Math.PI / 2 : -Math.PI / 2;
        plat.add(av.root); riders.push(av);
      });
      p.st.push({ lifter, load, plat, riders, cx, y0, w: st.w, d: st.d });
    }
    // lifters: around the platform edge (and underneath when tiny), facing the middle
    for (const stn of p.st) {
      const s = stn.lifter;
      const n = s.avs.length;
      const per = 2 * (stn.w + stn.d);
      s.avs.forEach((av, i) => {
        const k = (i + 0.5) / n;
        let u = k * per, x, z;
        if (u < stn.d) { x = -stn.d / 2 + u; z = -stn.w / 2; }
        else if ((u -= stn.d) < stn.w) { x = stn.d / 2; z = -stn.w / 2 + u; }
        else if ((u -= stn.w) < stn.d) { x = stn.d / 2 - u; z = stn.w / 2; }
        else { u -= stn.d; x = -stn.d / 2; z = stn.w / 2 - u; }
        const inset = s.W * 0.25;
        x -= Math.sign(x) * inset * (Math.abs(x) >= stn.d / 2 - 1e-6 ? 1 : 0); z -= Math.sign(z) * inset * (Math.abs(z) >= stn.w / 2 - 1e-6 ? 1 : 0);
        av.home = [stn.cx + x, 0, z];
        av.yaw = Math.atan2(-x, -z);
      });
      this.placeSpectators(s, stn.cx, Math.max(stn.w, stn.d) + 0.5);
    }
    this.spotAt(cxA, cxB, Math.max(stA.w, stB.w) + 1.5);
  }

  buildTruck(SA, SB, res) {
    const p = this.props;
    const vid = res ? res.vehicle.id : SA.e.sleigh || SB.e.sleigh ? 'sleigh' : 'car';
    p.lanes = [];
    let laneW = Math.max(SA.H, SB.H, 1) * 0.5 + Math.max(this.grid(SA, SA.avs.length, { cols: Math.min(4, SA.avs.length) }).width, this.grid(SB, SB.avs.length, { cols: Math.min(4, SB.avs.length) }).width) * 0.55 + 0.6;
    { const pv = vehicle(vid); laneW = Math.max(laneW, pv.L * 0.3 + pv.H * 0.45 + Math.max(SA.W, SB.W) * 0.5 + 0.4); }
    const course = clamp(9 + Math.max(SA.H, SB.H) * 2, 9, 22);
    p.course = course;
    // a sleigh runs on a snow track
    const snowy = vid === 'sleigh';
    const road = P(BOX, snowy ? lin('#e8eef8') : C.asphalt, MAT.ground, 0, 0.01, 0, course * 0.75 + 6, 0.012, laneW * 2.2).noShadow();
    this.set.add(road);
    this.set.add(P(BOX, snowy ? lin('#9fb4d6') : C.line, MAT.unlit, 0, 0.026, 0, course * 0.75 + 6, 0.004, 0.025));
    this.finishLine(course / 2, laneW);
    for (const [s, z] of [[SA, -laneW], [SB, laneW]]) {
      const v = vehicle(vid);
      v.root.at(-course / 2 - v.L / 2, 0, z);
      this.set.add(v.root);
      const g = this.grid(s, s.avs.length, { cols: clamp(Math.round(Math.sqrt(s.avs.length * 0.6)), 1, 4), spx: 0.95 });
      s.g = g;
      const ropeLen = 0.5 + s.L * 0.5;
      s.avs.forEach((av, i) => { const sl = g.slots[i]; av.homeRel = [ropeLen + (g.depth - sl.x) - s.L / 2, sl.z]; av.yaw = Math.PI / 2; });
      s.lane = { z, v, ropeLen };
      s.rope = new Rope(this.set, C.rope, 0.02, 4);
      s.harness = [];
      for (let i = 0; i < Math.min(g.cols, 4); i++) s.harness.push(new Rope(this.set, C.rope, 0.015, 2));
    }
    p.laneW = laneW;
  }

  buildCharge(SA, SB) {
    const p = this.props;
    const G = 3.2 + Math.max(SA.L, SB.L) * 1.2;
    p.G = G;
    this.placeGrid(SA, -0.02, { opts: { cols: clamp(Math.round(Math.sqrt(SA.avs.length * 0.9)), 1, 9) } });
    this.placeGrid(SB, 0.02, { opts: { cols: clamp(Math.round(Math.sqrt(SB.avs.length * 0.9)), 1, 9) } });
    p.mark = P(DISC, C.gold, MAT.glow, 0, 0.03, 0, 0.6, 1, 0.6); p.mark.alpha = 0.5;
    this.set.add(p.mark);
    this.platform(SA, SB, G + Math.max(SA.g.depth, SB.g.depth));
  }

  finishLine(fx, laneW, arch = true) {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) this.set.add(P(BOX, (i + j) % 2 ? C.white : lin('#16161c'), MAT.unlit, fx + j * 0.18, 0.028, -laneW * 2 + (i + 0.5) * (laneW * 4 / 16), 0.09, 0.004, laneW * 2 / 16));
    if (!arch) return;
    const nodes = [P(CYL, C.navy, MAT.vinyl, fx, 1.6, -laneW * 2.15, 0.08, 3.2, 0.08), P(CYL, C.navy, MAT.vinyl, fx, 1.6, laneW * 2.15, 0.08, 3.2, 0.08), P(BOX, C.gold, MAT.vinyl, fx, 3.25, 0, 0.12, 0.18, laneW * 2.2)];
    this.set.add(...nodes);
    this.props.arch = { fx, w: laneW * 2.3, nodes };
  }
  /** The finish arch hides whenever it stands between the camera and what it looks at (the face-off and close-ups look down the lanes through it). */
  archCheck(eye, target) {
    const a = this.props && this.props.arch;
    if (!a) return;
    const dx = target[0] - eye[0], t = Math.abs(dx) > 1e-6 ? (a.fx - eye[0]) / dx : -1;
    const y = eye[1] + (target[1] - eye[1]) * t, z = eye[2] + (target[2] - eye[2]) * t;
    const vis = !(t > 0 && t < 1.05 && y < 3.6 && Math.abs(z) < a.w);
    for (const n of a.nodes) n.visible = vis;
  }

  buildSprint(SA, SB) {
    const p = this.props;
    const cols = (s) => clamp(Math.round(Math.sqrt(s.avs.length * 0.45)), 1, 5);
    for (const s of [SA, SB]) s.g = this.grid(s, s.avs.length, { cols: cols(s), spx: 1.05, spz: 1.05 });
    const dep = Math.max(SA.g.depth, SB.g.depth);
    const laneW = Math.max(SA.g.width, SB.g.width, SA.W * 1.4, SB.W * 1.4, Math.max(SA.H, SB.H) * 0.9) * 0.5 + 0.45;
    const course = clamp(14 + Math.max(SA.L, SB.L) * 4 + dep, 14, 46);
    Object.assign(p, { course, laneW, dep });
    const sx = -course / 2, half = course / 2 + dep + 6;
    this.set.add(P(BOX, C.track, MAT.ground, 0, 0.01, 0, half, 0.012, laneW * 2.3).noShadow());
    for (const z of [-2, 0, 2]) this.set.add(P(BOX, C.line, MAT.unlit, 0, 0.026, z * laneW, half, 0.004, 0.022));
    this.set.add(P(BOX, C.line, MAT.unlit, sx, 0.027, 0, 0.05, 0.004, laneW * 2));
    for (const [k, z] of [['A', -laneW], ['B', laneW]]) this.set.add(P(BOX, k === 'A' ? C.red : C.blue, MAT.unlit, sx - 0.5, 0.028, z, 0.32, 0.004, laneW * 0.7));
    for (const f of [0.25, 0.5, 0.75]) for (const z of [-1, 1]) this.set.add(P(CYL, C.gold, MAT.vinyl, sx + course * f, 0.3, z * laneW * 2.2, 0.06, 0.6, 0.06));
    this.finishLine(course / 2, laneW, false);
    p.tapes = {};
    const tapeY = clamp(Math.max(SA.H, SB.H) * 0.55, 0.3, 2.2);
    for (const [s, z] of [[SA, -laneW], [SB, laneW]]) {
      s.lane = z;
      s.avs.forEach((av, i) => { av.slot = s.g.slots[i]; av.yaw = Math.PI / 2; });
      p.tapes[s.key] = P(BOX, C.gold, MAT.unlit, course / 2, tapeY, z, 0.012, 0.018, laneW * 0.96);
      this.set.add(p.tapes[s.key]);
    }
    p.fronts = { A: sx, B: sx };
    this.spotAt(sx - 2, sx - 2, 0.01);
  }

  buildSeesaw(SA, SB) {
    const p = this.props;
    const cols = (s) => clamp(Math.round(Math.sqrt(s.avs.length * 0.3)), 1, 4);
    for (const s of [SA, SB]) s.g = this.grid(s, s.avs.length, { cols: cols(s), spx: 0.92, spz: 1.0, jitter: 0.04 });
    const arm = clamp(Math.max(SA.g.depth, SB.g.depth, SA.L, SB.L) + 0.9, 2.4, 40);
    const bw = Math.max(SA.g.width, SB.g.width, SA.W, SB.W) * 0.55 + 0.15;
    const MAX = 0.28, h0 = arm * Math.sin(MAX) + 0.06, bt = clamp(arm * 0.018, 0.05, 0.3);
    Object.assign(p, { arm, bw, MAX, h0, bt });
    const board = new Node().at(0, h0, 0);
    board.add(P(BOX, C.woodLight, MAT.vinyl, 0, 0, 0, arm + 0.2, bt, bw));
    for (let i = 1; i < 6; i++) for (const sg of [-1, 1]) board.add(P(BOX, C.wood, MAT.vinyl, sg * (arm + 0.2) * (i / 6), bt + 0.002, 0, 0.012, 0.004, bw * 0.98));
    for (const sg of [-1, 1]) board.add(P(BOX, sg < 0 ? C.red : C.blue, MAT.unlit, sg * (arm + 0.05), bt + 0.004, 0, 0.14, 0.006, bw * 0.97));
    p.board = board;
    this.set.add(board);
    // fulcrum: a cone with a steel axle, on a round base
    this.set.add(P(CONE, C.navy, MAT.vinyl, 0, h0 / 2, 0, Math.max(0.3, h0 * 0.5), h0, Math.max(0.3, bw * 0.75)));
    this.set.add(P(CYL, C.steel, MAT.metal, 0, h0, 0, bt * 1.3, bw * 2.15, bt * 1.3, Math.PI / 2, 0, 0));
    this.set.add(P(CYLH, shade(C.navy, 0.7), MAT.vinyl, 0, 0.03, 0, Math.max(0.5, h0 * 0.75), 0.06, Math.max(0.5, bw * 1.1)));
    for (const sg of [-1, 1]) { const pad = P(DISC, sg < 0 ? C.redDeep : C.blueDeep, MAT.ground, sg * arm * 0.96, 0.014, 0, 0.7 + bw * 0.6, 1, bw * 1.3).noShadow(); this.set.add(pad); }
    for (const s of [SA, SB]) {
      s.avs.forEach((av, i) => {
        const sl = s.g.slots[i];
        av.slot = sl;
        av.u = s.sign * (arm - 0.08 - sl.x - s.L / 2);
        av.yaw = s.sign < 0 ? Math.PI / 2 : -Math.PI / 2;
        av.home = [av.u, h0 + bt, sl.z];
      });
      this.placeSpectators(s, 0, arm + 0.4);
    }
    this.spot(SA, SB, arm);
  }

  platform(SA, SB, half) {
    const h = half || Math.max(SA.g ? SA.g.depth : SA.L, SB.g ? SB.g.depth : SB.L) + 1.4;
    const d = Math.max(SA.g ? SA.g.width : SA.W, SB.g ? SB.g.width : SB.W, Math.max(SA.H, SB.H) * 0.8) * 0.75 + 1.4;
    for (const [s, col] of [[-1, C.redDeep], [1, C.blueDeep]]) {
      this.set.add(P(BOX, col, MAT.ground, s * (h / 2 + 0.3), -0.035, 0, h / 2 + 0.3, 0.05, d).noShadow());
      this.set.add(P(BOX, s < 0 ? C.red : C.blue, MAT.unlit, s * (h / 2 + 0.3), 0.012, d * 0.99, h / 2 + 0.2, 0.008, 0.03));
    }
    this.spot(SA, SB, h);
  }
  spot(SA, SB, h) { this.spotAt(-h * 0.6, h * 0.6, h * 1.1); }
  spotAt(xa, xb, r) { this.spotA.at(xa, 0.03, 0); this.spotB.at(xb, 0.03, 0); this.spotA.scl(r, 1, r * 0.7); this.spotB.scl(r, 1, r * 0.7); }

  computeBounds() {
    let minX = 1e9, maxX = -1e9, maxH = 0, maxZ = 0;
    const add = (x, z, h) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); maxZ = Math.max(maxZ, Math.abs(z)); maxH = Math.max(maxH, h); };
    const { test } = this.match;
    for (const s of [this.sides.A, this.sides.B]) {
      for (const av of s.avs) {
        if (av.home) add(av.home[0] - s.L * 0.6, av.home[2], av.H + (av.home[1] || 0)), add(av.home[0] + s.L * 0.6, av.home[2], av.H);
      }
    }
    if (test === 'charge') { const G = this.props.G; add(-G - this.sides.A.g.depth * 0.6, 0, 1); add(G + this.sides.B.g.depth * 0.6, 0, 1); }
    if (test === 'truck') { const c = this.props.course; add(-c / 2 - 2, this.props.laneW * 1.6, 1); add(c / 2 + 1, this.props.laneW * 1.6, 1); maxH = Math.max(maxH, 2.2); }
    if (test === 'lift') for (const st of this.props.st) { add(st.cx - st.d / 2 - 0.5, st.w / 2, st.y0 + st.load.H * 1.1 + st.lifter.H * 0.3); add(st.cx + st.d / 2 + 0.5, st.w / 2, 1); }
    if (test === 'arm') for (const s of [this.sides.A, this.sides.B]) { const av = s.avs[0]; if (s.stance && av.home) add(av.home[0], 0, s.stance.top * av.H); }
    if (test === 'sumo') { const R = this.props.R; add(-R * 1.15, R * 0.55, 1); add(R * 1.15, R * 0.55, 1); }
    if (test === 'sprint') { const p = this.props; add(-p.course / 2 - p.dep - 1, p.laneW * 2.2, 1); add(p.course / 2 + 2, p.laneW * 2.2, 1); maxH = Math.max(maxH, Math.max(this.sides.A.H, this.sides.B.H) * 1.1); }
    if (test === 'seesaw') { const p = this.props; add(-p.arm - 0.6, p.bw, 1); add(p.arm + 0.6, p.bw, p.h0 * 2 + Math.max(this.sides.A.H, this.sides.B.H)); }
    if (EXT[test] && EXT[test].bounds) EXT[test].bounds.call(this, add);
    this.bounds = { minX, maxX, maxH, maxZ, cx: (minX + maxX) / 2 };
    const f = Math.max(0.7, (maxX - minX) / 16, maxH / 3);
    this.stands.scl(f); this.stands.at((minX + maxX) / 2, 0, 0);
  }

  // ---------------------------------------------------------------- playback
  now() { return this.manual ? this.time : performance.now() / 1000; }
  play(res) {
    this.match = { A: res.sides.A, B: res.sides.B, test: res.test };
    this.res = res;
    this.build(res);
    // 6.5–11.5 s of action: clips run 15–20 s (see CLAUDE.md)
    const D0 = clamp(5.5 + 1.5 * Math.log1p(res.time * (res.test === 'charge' ? 0.9 : 1)), 6.5, 11.5);
    this.D = res.dq ? 1.8 : this.reduced ? Math.min(D0, 1.6) : D0;
    this.slowmo = res.test === 'charge' && !this.reduced ? 0.9 : 0;
    this.total = INTRO + this.D + this.slowmo + OUTRO;
    this.state = 'play';
    this.fired.clear();
    this.t0 = this.now();
    this.spawnSides = null;
    this.setPopAt = -10;
  }
  get duration() { return this.total || 0; }
  skip() { if (this.state === 'play') this.t0 = this.now() - (INTRO + this.D + this.slowmo); }
  playing() { return this.state === 'play' && this.now() - this.t0 < this.total; }

  /** Timeline position → phase info. */
  phaseAt(t) {
    if (this.state !== 'play' && this.state !== 'over') return { ph: 'idle', t };
    const D = this.D, S = this.slowmo;
    if (t < INTRO) return { ph: 'intro', k: t / INTRO, t };
    if (t < INTRO + D + S) {
      const u = t - INTRO;
      // optional slow-mo window around the impact (charge)
      let simT;
      const res = this.res;
      if (S && res.impactAt != null) {
        const iu = clamp(res.impactAt / res.time, 0.05, 0.95) * D; // real time of impact without slow-mo
        if (u < iu - 0.1) simT = (u / D) * res.time;
        else if (u < iu - 0.1 + S + 0.2) simT = ((iu - 0.1) / D) * res.time + ((u - (iu - 0.1)) / (S + 0.2)) * (0.2 / D) * res.time;
        else simT = ((u - S) / D) * res.time;
      } else simT = (u / D) * res.time;
      return { ph: 'action', k: clamp(u / (D + S), 0, 1), simT: clamp(simT, 0, res.time), t };
    }
    return { ph: 'outro', k: clamp((t - INTRO - D - S) / OUTRO, 0, 1), ft: t - INTRO - D - S, t };
  }

  events(t) {
    const fire = (k) => { if (!this.fired.has(k)) { this.fired.add(k); this.onEvent(k, this.res, this); } };
    if (this.state !== 'play') return;
    if (t >= INTRO * FACE) fire('ready');
    if (t >= INTRO) fire('go');
    if (this.res.test === 'charge' && this.res.impactAt != null && t >= INTRO + this.impactReal()) fire('impact');
    if (this.res.test === 'lift' && t >= INTRO + this.D * 0.55) fire('impact');
    if (this.res.test === 'seesaw' && (this.res.winner === 'A' || this.res.winner === 'B') && t >= INTRO + this.D) fire('impact');
    const ext = EXT[this.res.test];
    if (ext && ext.events) ext.events.call(this, t, fire);
    if (/^[AB]$/.test(this.res.winner) && !this.res.dq && t >= INTRO + this.D + this.slowmo - 0.7) fire('lose');
    if (t >= INTRO + this.D + this.slowmo) fire('end');
    if (t >= this.total) { fire('done'); this.state = 'over'; this.overAt = this.now(); }
  }
  impactReal() { const r = this.res; return clamp(r.impactAt / r.time, 0.05, 0.95) * this.D - 0.1 + 0.1; }

  loop() {
    const step = (ts) => {
      if (this.disposed) return;
      if (!this.paused && !(this.offscreen && this.state !== 'play')) {
        if (this.lastTs != null && ts - this.lastTs < 250) this.perf(ts - this.lastTs);
        this.lastTs = ts;
        this.frame();
      } else this.lastTs = null;
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  /** Adaptive resolution: if frames run long (fill-rate bound phones), render fewer pixels. */
  perf(dt) {
    const f = this.pf || (this.pf = { sum: 0, n: 0 });
    f.sum += dt; f.n++;
    if (f.n < 90) return;
    const avg = f.sum / f.n;
    f.sum = 0; f.n = 0;
    // down when frames run long, back up with headroom (a first-visit hitch shouldn't stick)
    this.dprMax = this.dprMax || this.dpr;
    const d = avg > 24 && this.dpr > 1 ? -0.25 : avg < 13 && this.dpr < this.dprMax ? 0.25 : 0;
    if (d) {
      this.dpr = clamp(Math.round((this.dpr + d) * 4) / 4, 1, this.dprMax);
      if (this.cssW) this.eng.setSize(this.cssW, this.cssH, this.dpr);
    }
  }
  // resizing clears the canvas, and the ResizeObserver runs after this frame drew: draw again, or the arena
  // flashes black while it grows (on phones it eases taller when a fight starts)
  setSize(w, h) { this.cssW = w; this.cssH = h; if (this.eng.setSize(w, h, this.dpr) && !this.manual) this.frame(); }
  /** CSS px covered by UI at the top and bottom of the canvas; the camera frames the action in between. */
  setInset(top, bottom) { this.inset = { top: Math.max(0, top), bottom: Math.max(0, bottom) }; }

  /** Render one frame. In manual mode pass the timeline time. */
  frame(tOverride) {
    if (!this.match || !this.cssW) return;
    const now = this.now();
    let t = tOverride ?? (this.state === 'play' ? now - this.t0 : this.state === 'over' ? this.total + (now - this.overAt) : now);
    if (this.state === 'play') this.events(Math.min(t, this.total));
    const info = this.phaseAt(t);
    const wall = now;
    this.animate(info, wall);
    this.direct(info, wall);
    this.animateArena(wall);
    const cam = this.camSmooth;
    const B = this.bounds;
    this.archCheck(cam.eye, cam.target);
    const env = {
      eye: cam.eye, target: cam.target, fov: cam.fov, near: 0.05, far: 300,
      sky: { top: SKY.top, bot: SKY.bot, glow: SKY.glow, glowAt: [0.5, 0.42] },
      light: { dir: norm3([-0.42, 1, 0.62]), col: [1.42, 1.36, 1.28] },
      amb: { sky: [0.3, 0.32, 0.52], ground: [0.15, 0.11, 0.17] }, rim: [0.55, 0.62, 1.25],
      shift: [0, (this.insetS.bottom - this.insetS.top) / Math.max(1, this.cssH)],
      fog: { col: FOG, near: 18 + (B.maxX - B.minX) * 0.6, far: 60 + (B.maxX - B.minX) * 1.2 }, exposure: EXPOSURE,
      shadow: { center: [cam.target[0], 0, 0], radius: clamp((B.maxX - B.minX) * 0.62 + 2, 4, 40) }
    };
    this.eng.render(this.scene, env);
    if (this.onFrame) this.onFrame(this.hudInfo(info));
  }

  hudInfo(info) {
    const out = { phase: info.ph, k: info.k ?? 0, sides: {} };
    for (const s of [this.sides.A, this.sides.B]) {
      let top = null, maxY = 0, sx = 0, n = 0;
      for (const av of s.avs) { const w = av.root.world; sx += w[12]; n++; if (w[13] + av.H > maxY) { maxY = w[13] + av.H; } }
      const cx = sx / Math.max(1, n);
      top = this.eng.project([cx, maxY + 0.35 * Math.max(1, s.H), 0]);
      out.sides[s.key] = { pos: top, hidden: s.vis < s.n ? s.n - s.vis : 0 };
    }
    out.meter = this.meter ?? 0;
    return out;
  }

  // ---------------------------------------------------------------- animation core
  animate(info, wall) {
    const { test } = this.match;
    const res = this.res;
    const fr = info.ph === 'action' ? frameAt(res.frames, info.simT) : info.ph === 'outro' || (this.state === 'over') ? frameAt(res && res.frames, res ? res.time : 0) : null;
    // the tests' intro choreography plays after the face-off
    const ctx = { ...info, k: info.ph === 'intro' ? clamp((info.k - FACE) / (1 - FACE), 0, 1) : info.k, k0: info.k, fr, wall, res, test };
    const fn = { tug: this.animTug, sumo: this.animSumo, arm: this.animArm, lift: this.animLift, truck: this.animTruck, charge: this.animCharge, sprint: this.animSprint, seesaw: this.animSeesaw }[test] || (EXT[test] && EXT[test].anim) || this.animWait;
    this.shake = 0;
    fn.call(this, ctx);
    this.faceCam(ctx);
    this.spawnFx(ctx);
    this.animFx(ctx);
  }

  /** Face-off: in the intro everyone turns to the camera in a ready stance; in the outro the winners do. */
  faceCam(ctx) {
    const eye = this.camSmooth && this.camSmooth.eye, test = this.match.test;
    if (!eye || NOFACE[test] || (EXT[test] && EXT[test].noFace)) return;
    let w = 0, only = null;
    if (ctx.ph === 'intro') w = ease(clamp(ctx.k0 / 0.1, 0, 1)) * (1 - ease(clamp((ctx.k0 - FACE + 0.06) / 0.14, 0, 1)));
    else if (ctx.ph === 'outro' || this.state === 'over') {
      only = this.res.winner;
      if (only !== 'A' && only !== 'B') return;
      w = ease(clamp(((ctx.ft ?? 9) - 1.3) / 0.6, 0, 1));
    }
    if (w <= 0) return;
    for (const s of [this.sides.A, this.sides.B]) {
      if (only && s.key !== only) continue;
      for (const av of s.avs) {
        const p = av.root.p;
        let d = Math.atan2(eye[0] - p[0], eye[2] - p[2]) - av.root.r[1];
        d = Math.atan2(Math.sin(d), Math.cos(d));
        av.root.r[1] += d * w;
        if (!only && w > 0.5) { av.pose({ t: ctx.wall + (av.ph || 0) * 0.3, phase: av.ph || 0, mode: 'ready', face: 'grit' }); this.settle(av); }
      }
    }
  }
  /** The two fighters nearest the middle, framed head-on for the face-off. */
  faceOff(halfH, halfV) {
    const near = (s) => s.avs.reduce((b, av) => (Math.abs(av.root.p[0]) + Math.abs(av.root.p[2]) * 0.5 < Math.abs(b.root.p[0]) + Math.abs(b.root.p[2]) * 0.5 ? av : b), s.avs[0]);
    const a = near(this.sides.A), b = near(this.sides.B);
    const H = Math.max(a.H + a.root.p[1], b.H + b.root.p[1], 0.3);
    // side by side in lanes (races): look down the lanes from the front, so nobody hides behind the other
    const lanes = Math.abs(b.root.p[2] - a.root.p[2]) > Math.abs(b.root.p[0] - a.root.p[0]);
    const w = lanes ? Math.abs(b.root.p[2] - a.root.p[2]) + Math.max(a.W, b.W) * 1.6 + 0.5 : Math.abs(b.root.p[0] - a.root.p[0]) + Math.max(a.L, b.L) * 1.3 + 0.5;
    let tx = lanes ? Math.max(a.root.p[0] + a.L * 0.5, b.root.p[0] + b.L * 0.5) : (a.root.p[0] + b.root.p[0]) / 2;
    const fit = (w, h) => Math.max(w / 2 / Math.tan(halfH), (h * 0.72) / Math.tan(halfV)) * 1.05;
    const near2 = fit(w, H);
    // a team behind the front pair: pull back (up to 2.4x) and rise, so the line-up isn't sliced by the frame edge
    // (a phone's narrow frame cut 8 men down to 2 and a half); a crowd too big to fit reads as a mass seen from above
    const ax = lanes ? 2 : 0;
    let lo = 1e9, hi = -1e9, top = H;
    for (const s of [this.sides.A, this.sides.B]) for (const av of s.avs) {
      const e = Math.max(av.W, av.L * 0.5) * 0.65 + 0.3, p = av.root.p[ax];
      lo = Math.min(lo, p - e); hi = Math.max(hi, p + e); top = Math.max(top, av.H + av.root.p[1]);
    }
    const all = (lanes ? fit(2 * Math.max(-lo, hi), top) : fit(hi - lo, top)) * 1.12, cap = near2 * 2.4;
    let dist = Math.min(all, cap);
    if (!lanes) {
      const half = dist * Math.tan(halfH) / 1.05, d0 = tx - w / 2, d1 = tx + w / 2;
      tx = clamp((lo + hi) / 2, d1 - half, d0 + half);
    }
    const el = 0.1 + 0.32 * clamp((all / near2 - 1) / 1.5, 0, 1);
    // the wall run's walls stand in front of the start line: keep the eye short of their foot (x = 0)
    if (lanes && this.match.test === 'wall') dist = Math.min(dist, (-0.6 - tx) / Math.cos(el));
    return { tx, ty: H * 0.5, dist, el, yaw: lanes ? Math.PI / 2 : 0 };
  }

  /** Common: place an avatar at home + offset, set pose, apply spawn drop. */
  put(av, side, x, y, z, yaw, pose, ctx, extra = {}) {
    av.root.at(x, y, z);
    av.root.r[1] = yaw;
    let pitch = extra.pitch || 0, roll = extra.roll || 0;
    if (extra.fall && SIDEWAYS[av.kind]) { roll = pitch + roll * 0.3; pitch = 0; if (Math.abs(roll) > 1.5) roll = Math.sign(roll) * 1.5; }
    av.root.r[0] = pitch; av.root.r[2] = roll;
    if (this.spawnSides && this.spawnSides[side.key] && ctx.ph === 'idle') {
      const dt = ctx.wall - this.spawnAt - (av.idx || 0) * 0.018;
      if (dt < 0) { av.root.visible = false; return; }
      av.root.visible = true;
      const k = clamp(dt / 0.55, 0, 1);
      av.root.p[1] += (1 - easeOut(k)) * (4 + side.H);
      const sq = k < 1 ? 1 : 1 + Math.max(0, 0.18 - (dt - 0.55)) * Math.sin((dt - 0.55) * 30) * 0.6;
      av.root.s[1] = sq; av.root.s[0] = av.root.s[2] = 2 - sq;
    } else { av.root.visible = true; av.root.s[0] = av.root.s[1] = av.root.s[2] = 1; }
    av.pose({ t: ctx.wall + (av.ph || 0) * 0.3, phase: av.ph || 0, ...pose });
    av._g = extra.free ? null : extra.ground ?? 0;
    this.settle(av);
  }
  /** Lift a posed body so nothing is below what it stands on (av._g, from put); call it again after re-posing a body. */
  settle(av) {
    if (av._g == null) return;
    updateWorld(av.root, IDN);
    const lo = lowest(av.root, 1e9) - (av._g - 0.015 * av.H);
    if (lo < 0) av.root.p[1] -= lo;
  }

  outcome(ctx, side) {
    const w = ctx.res && ctx.res.winner;
    if (!w || w === 'draw') return w === 'draw' ? 'draw' : null;
    if (w === 'none') return 'none';
    return w === side.key ? 'win' : 'lose';
  }
  endPose(ctx, side, i) {
    const o = this.outcome(ctx, side);
    const age = ctx.ft ?? 5;
    if (o === 'win') return { mode: 'win', age };
    // a loser who's knocked over (tug, sumo, truck) flails on the way down; everyone else is beaten and shows it
    if (o === 'lose') return FALLS[this.match.test] && age < 0.9 ? { mode: 'lose' } : { mode: 'sad' };
    if (o === 'none') return { mode: 'scared' };
    return { mode: 'idle', face: 'grit' };
  }

  animTug(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    let x = ctx.fr ? ctx.fr.x : 0;
    if (ctx.ph === 'outro' || this.state === 'over') x = ctx.res.winner === 'A' ? 1 : ctx.res.winner === 'B' ? -1 : x;
    const travel = Math.max(SA.L, SB.L) * 0.9 + 0.7;
    const outroK = ctx.ph === 'outro' ? easeOut(clamp(ctx.ft / 0.8, 0, 1)) : this.state === 'over' ? 1 : 0;
    const shift = -x * travel - (ctx.res && ctx.res.winner === 'A' ? 1 : ctx.res && ctx.res.winner === 'B' ? -1 : 0) * outroK * travel * 0.4;
    this.meter = x;
    const pulling = ctx.ph === 'action' || (ctx.ph === 'intro' && ctx.k > 0.55);
    for (const s of [SA, SB]) {
      const o = this.outcome(ctx, s);
      s.avs.forEach((av, i) => {
        let pose = ctx.ph === 'idle' ? { mode: 'idle' } : ctx.ph === 'intro' ? { mode: ctx.k > 0.55 ? 'pull' : 'ready', k: 0.6 } : ctx.ph === 'action' ? { mode: 'pull', k: 1 } : this.endPose(ctx, s, i);
        let pitch = 0, dx = 0;
        if ((ctx.ph === 'outro' || this.state === 'over') && o === 'lose') {
          const tt = (ctx.ft ?? 5) - (av.slot ? av.slot.row * 0.06 : 0);
          pitch = clamp(tt / 0.35, 0, 1) * 1.45;
          dx = -s.sign * easeOut(clamp(tt / 0.6, 0, 1)) * s.L * 0.4;
        }
        if (ctx.ph === 'action' && s === (x > 0.03 ? SB : x < -0.03 ? SA : null)) pose.face = 'scared';
        this.put(av, s, av.home[0] + shift + dx, 0, av.home[2], av.yaw, pose, ctx, { pitch, fall: true });
      });
    }
    // ropes: one per column, from the last unit through each unit's grip to the shared centre knot
    updateWorld(this.world);
    const gy = [];
    for (const s of [SA, SB]) for (const av of s.avs) if (!av.slot || av.slot.row === 0) gy.push(av.grab.world[13]);
    const ky = gy.length ? gy.reduce((a, b) => a + b, 0) / gy.length : 0.5;
    let ri = 0;
    for (const s of [SA, SB]) {
      const cols = new Map();
      s.avs.forEach((av) => { const c = av.slot ? av.slot.col : 0; if (!cols.has(c)) cols.set(c, []); cols.get(c).push(av); });
      for (const [, list] of cols) {
        list.sort((a, b) => Math.abs(b.home[0]) - Math.abs(a.home[0]));
        const pts = list.map((av) => { const w = av.grab.world; return [w[12], w[13], w[14]]; });
        if (!pts.length) continue;
        const tail = [pts[0][0] + s.sign * s.L * 0.6, Math.max(0.03, pts[0][1] - s.H * 0.25), pts[0][2]];
        const k = [shift, ky, 0];
        const slack = pulling ? 0.005 : 0.06 * Math.max(0.3, s.H);
        const path = [tail, ...pts, ...sagPath(pts[pts.length - 1], k, slack, 4).slice(1)];
        p.ropes[ri++].set(path);
      }
    }
    for (; ri < p.ropes.length; ri++) p.ropes[ri].set([]);
    p.knot.at(shift, ky, 0);
    p.flag.at(shift, ky - 0.08, 0);
    p.flag.color = this.meter > 0.05 ? C.red : this.meter < -0.05 ? C.blue : C.gold;
    if (pulling) this.dustAt(SA, ctx, 0.6); if (pulling) this.dustAt(SB, ctx, 0.6);
    this.sweatAt(ctx, pulling);
  }

  animSumo(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    let x = ctx.fr ? ctx.fr.x : 0;
    const over = ctx.ph === 'outro' || this.state === 'over';
    if (over) x = ctx.res.winner === 'A' ? 1 : ctx.res.winner === 'B' ? -1 : x;
    this.meter = x;
    const push = x * p.R * 0.72;
    const intro = ctx.ph === 'intro' ? ctx.k : 1;
    for (const s of [SA, SB]) {
      const o = this.outcome(ctx, s);
      s.avs.forEach((av, i) => {
        let pose, dx = 0, y = p.h, pitch = 0, roll = 0;
        if (ctx.ph === 'idle') { pose = { mode: 'idle' }; dx = s.sign * p.R * 0.35; }
        else if (ctx.ph === 'intro') {
          const run = clamp((intro - 0.35) / 0.65, 0, 1);
          dx = s.sign * p.R * 0.35 * (1 - easeOut(run));
          pose = run > 0 && run < 1 ? { mode: 'run', speed: 12 } : run >= 1 ? { mode: 'push' } : { mode: 'ready' };
        } else if (ctx.ph === 'action') pose = { mode: 'push', k: 1 };
        else pose = this.endPose(ctx, s, i);
        let X = av.home[0] + dx + push;
        if (over && o === 'lose') {
          // shoved out of the ring: slide past the edge, drop and tumble
          const tt = (ctx.ft ?? 5) - (av.slot ? av.slot.row * 0.05 : 0);
          const edge = s.sign * (p.R * 1.2 + s.L * 0.6);
          const k = easeOut(clamp(tt / 0.7, 0, 1));
          X = lerp(X, edge + s.sign * Math.abs(av.home[2]) * 0.1, k);
          if (Math.abs(X) > p.R * 1.18) y = Math.max(0, p.h - clamp((tt - 0.45) / 0.25, 0, 1) * p.h);
          pitch = -clamp((tt - 0.3) / 0.4, 0, 1) * 1.5;
        }
        // on the ring the floor is its top (p.h); off it, the ground
        this.put(av, s, X, y, av.home[2], av.yaw, pose, ctx, { pitch, roll, fall: true, ground: Math.abs(X) < p.R * 1.18 ? p.h : 0 });
      });
      s.spect.forEach((av) => this.put(av, s, av.home[0], 0, av.home[2], av.yaw, { mode: over && this.outcome(ctx, s) === 'win' ? 'win' : 'cheer', age: 9 }, ctx));
    }
    if (ctx.ph === 'action') { this.dustAt(SA, ctx, 0.8, p.h); this.dustAt(SB, ctx, 0.8, p.h); }
    this.sweatAt(ctx, ctx.ph === 'action');
  }

  animArm(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    let x = ctx.fr ? ctx.fr.x : 0;
    const over = ctx.ph === 'outro' || this.state === 'over';
    if (over) x = ctx.res.winner === 'A' ? 1 : ctx.res.winner === 'B' ? -1 : x;
    this.meter = x;
    const dq = ctx.res && ctx.res.dq;
    // forearms: elbows on the table, fists (or paws, or a trunk tip) meet in the middle and tip toward the loser
    const th = p.th + 0.04;
    const ang = (dq ? 0 : x) * 1.25;
    const sizes = [SA, SB].map((s) => clamp(s.H * (s.avs[0].kind === 'quad' ? 0.3 : 0.36), 0.1, 1.2));
    const fl = (sizes[0] + sizes[1]) / 2;
    const pivot = [0, th, 0];
    const rr = p.cq != null ? Math.max(p.cq - th, 0.05) : fl * 0.55;
    const fist = [pivot[0] + Math.sin(ang) * rr, pivot[1] + Math.cos(ang) * rr, 0];
    // paw targets in the animal's body units, [up, forward from its root]: one on the fist, the other on its own end of the table
    const reach = (s, av, x, y) => [y / av.H, ((x - av.home[0]) * -s.sign) / av.H];
    for (const s of [SA, SB]) {
      s.avs.forEach((av, i) => {
        let pose;
        if (ctx.ph === 'idle') pose = { mode: i === 0 ? 'ready' : 'idle' };
        else if (s.dq) pose = { mode: 'scared', face: 'dizzy' };
        else if (ctx.ph === 'intro' || ctx.ph === 'action') pose = { mode: 'arm', k: 1, reach: av.kind === 'quad' ? reach(s, av, fist[0], fist[1]) : null, rest: av.kind === 'quad' ? reach(s, av, s.sign * p.tw * 0.6, th + 0.02) : null, paw: s.sign < 0 ? 0 : 1 };
        else pose = this.endPose(ctx, s, i);
        // a quad that sat up to wrestle stands further back (stepping there over the outro's first 0.4 s)
        const sit = pose.mode === 'arm';
        const back = s.stance && !sit ? s.stance.back * av.H * (ctx.ph === 'outro' ? easeOut(clamp((ctx.ft || 0) / 0.4, 0, 1)) : 1) : 0;
        this.put(av, s, av.home[0] + s.sign * back, 0, av.home[2], av.yaw, pose, ctx);
      });
      s.spect.forEach((av) => this.put(av, s, av.home[0], 0, av.home[2], av.yaw, { mode: 'cheer' }, ctx));
    }
    for (const s of [SA, SB]) {
      if (!s.fore) continue;
      // the prop forearm only while wrestling; before and after, the fighter's own arm (it waves, it cheers)
      const on = !s.dq && (ctx.ph === 'intro' || ctx.ph === 'action');
      s.fore.visible = s.fist.visible = on;
      const arm = s.avs[0].arms && s.avs[0].arms[1];
      if (arm && arm.sh) arm.sh.visible = !on;
      const el = [s.sign * p.tw * 0.55, th + s.foreR, 0];
      const dx = fist[0] - el[0], dy = fist[1] - el[1];
      const len = Math.hypot(dx, dy);
      s.fore.at((el[0] + fist[0]) / 2, (el[1] + fist[1]) / 2, 0);
      s.fore.r[0] = 0; s.fore.r[1] = 0; s.fore.r[2] = -Math.atan2(dx, dy);
      s.fore.s[1] = len * 0.56;
      s.fist.at(fist[0] - s.sign * s.foreR * 0.4, fist[1], 0);
    }
    this.sweatAt(ctx, ctx.ph === 'action');
  }

  animLift(ctx) {
    const p = this.props;
    const res = ctx.res;
    const over = ctx.ph === 'outro' || this.state === 'over';
    const a = ctx.ph === 'action' ? ctx.k : over ? 1 : 0;
    for (const st of p.st) {
      const m = res ? res[st.lifter.key] : null;
      const score = m ? m.score : 0;
      const success = score >= 1;
      const won = res && res.winner === st.lifter.key;
      // platform height: lifters raise it toward their reach; failure = small strain then slam
      let rise = 0, shake = 0;
      if (ctx.ph === 'action') {
        const g = success ? easeOut(clamp(a / 0.6, 0, 1)) : clamp(score, 0.02, 0.9) * 0.25 * ease(clamp(a / 0.5, 0, 1));
        rise = g * Math.max(0.35, st.lifter.H * 0.45);
        shake = success ? 0 : Math.sin(ctx.wall * 40) * 0.012 * st.lifter.H;
        if (!success && a > 0.8) rise *= 1 - clamp((a - 0.8) / 0.1, 0, 1);
      } else if (over) {
        rise = success ? Math.max(0.35, st.lifter.H * 0.45) * (1 + Math.sin((ctx.ft ?? 5) * 4) * 0.04 * (won ? 1 : 0)) : 0;
      }
      const baseY = ctx.ph === 'idle' ? st.y0 : st.y0 * (ctx.ph === 'intro' ? lerp(1, 0.92, ctx.k) : 1);
      st.plat.at(st.cx, baseY + rise + shake, 0);
      st.plat.r[2] = !success && over ? 0.02 : 0;
      const kLift = ctx.ph === 'action' ? (success ? clamp(a / 0.6, 0, 1) : clamp(score, 0, 1) * 0.35) : over ? (success ? 1 : 0) : 0;
      st.lifter.avs.forEach((av, i) => {
        let pose = ctx.ph === 'idle' ? { mode: 'idle' } : ctx.ph === 'intro' ? { mode: 'lift', k: 0.0 } : ctx.ph === 'action' ? { mode: 'lift', k: kLift } : success ? (won ? { mode: 'lift', k: 1, face: 'happy' } : { mode: 'lift', k: 1 }) : won ? { mode: 'win', age: ctx.ft ?? 5 } : { mode: 'lose' };
        let pitch = 0;
        if (over && !success && !won) pitch = -clamp(((ctx.ft ?? 5) - i * 0.03) / 0.4, 0, 1) * 1.4;
        this.put(av, st.lifter, av.home[0], 0, av.home[2], av.yaw, pose, ctx, { pitch });
      });
      st.lifter.spect.forEach((av) => this.put(av, st.lifter, av.home[0], 0, av.home[2], av.yaw, { mode: 'cheer' }, ctx));
      st.riders.forEach((av, i) => {
        av.root.at(av.rideOff[0], 0.06, av.rideOff[1]);
        av.root.r[1] = av.yaw;
        const high = rise > 0.2;
        av.pose({ t: ctx.wall + i, phase: i, mode: high ? 'scared' : 'ride' });
      });
    }
    this.meter = res ? clamp((Math.min(res.A.score, 2) - Math.min(res.B.score, 2)) * a, -1, 1) : 0;
    this.sweatAt(ctx, ctx.ph === 'action');
  }

  animTruck(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    const res = ctx.res;
    const over = ctx.ph === 'outro' || this.state === 'over';
    const fr = ctx.fr || { dA: 0, dB: 0 };
    const course = p.course;
    for (const [s, dk] of [[SA, 'dA'], [SB, 'dB']]) {
      const d = (ctx.ph === 'action' || over ? fr[dk] : 0) * course;
      const v = s.lane.v;
      const vx = -course / 2 - v.L / 2 + d;
      v.root.at(vx, 0, s.lane.z);
      for (const w of v.wheels) w.w.r[2] = -d / (w.r * v.L);
      const hitch = [vx + v.L / 2, Math.min(0.5, v.H * 0.4), s.lane.z];
      const moving = ctx.ph === 'action' && d < course - 0.01 && (res[s.key].moved);
      const stuck = ctx.ph === 'action' && !res[s.key].moved;
      const o = this.outcome(ctx, s);
      s.avs.forEach((av, i) => {
        const X = hitch[0] + av.homeRel[0] + (ctx.ph === 'idle' ? 0.3 : 0);
        let pose;
        if (ctx.ph === 'idle') pose = { mode: 'idle' };
        else if (ctx.ph === 'intro') pose = { mode: ctx.k > 0.5 ? 'push' : 'ready' };
        else if (ctx.ph === 'action') pose = moving ? { mode: 'push', k: 1, face: 'grit' } : stuck ? { mode: 'push', k: 1, face: 'grit' } : { mode: 'idle', face: 'happy' };
        else pose = o === 'win' ? { mode: 'win', age: ctx.ft } : o === 'lose' ? { mode: 'lose' } : { mode: 'idle' };
        this.put(av, s, X, 0, s.lane.z + av.homeRel[1], av.yaw, pose, ctx, { pitch: over && o === 'lose' ? clamp((ctx.ft ?? 5) / 0.5, 0, 1) * 1.3 : 0, fall: true });
      });
      // ropes from the hitch to the back of the team
      updateWorld(s.node);
      const back = s.avs.reduce((m, av) => (av.root.p[0] < m.root.p[0] ? av : m), s.avs[0]);
      const bp = [back.root.p[0] - s.L * 0.3, hitch[1], s.lane.z];
      s.rope.set(sagPath(hitch, bp, ctx.ph === 'action' && moving ? 0.01 : 0.08, 3));
      if (ctx.ph === 'action' && moving) this.dustAt(s, ctx, 0.5);
    }
    this.meter = res ? clamp((fr.dA - fr.dB) * 3, -1, 1) : 0;
    this.sweatAt(ctx, ctx.ph === 'action');
  }

  animCharge(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props, G = p.G;
    const res = ctx.res;
    const over = ctx.ph === 'outro' || this.state === 'over';
    const fr = ctx.fr || { xA: -1, xB: 1, hit: false };
    const hit = ctx.ph === 'action' ? fr.hit : over;
    for (const s of [SA, SB]) {
      const o = this.outcome(ctx, s);
      const xn = ctx.ph === 'action' || over ? (s.key === 'A' ? fr.xA : fr.xB) : s.sign;
      const base = (xn - s.sign) * G + s.sign * G; // front position
      s.avs.forEach((av, i) => {
        let pose;
        let X = av.home[0] + base, y = 0, pitch = 0, roll = 0;
        if (ctx.ph === 'idle') pose = { mode: 'idle' };
        else if (ctx.ph === 'intro') pose = { mode: ctx.k > 0.6 ? 'ready' : 'idle' };
        else if (ctx.ph === 'action' && !hit) pose = { mode: 'run', speed: 12 + Math.min(8, (res[s.key].speed || 5)) };
        else if (ctx.ph === 'action') pose = { mode: o === 'lose' ? 'lose' : 'push', k: 1 };
        else pose = this.endPose(ctx, s, i);
        if (hit && o === 'lose' && this.impactWall != null) {
          // knocked back: bounce + spin, scaled by how lopsided the collision was
          const tt = Math.max(0, (ctx.ph === 'outro' ? this.D + this.slowmo - this.impactReal() + (ctx.ft || 0) : ctx.t - INTRO - this.impactReal()));
          const r = rng(av.idx * 13 + 7);
          const power = clamp(Math.log10(Math.max(1.0001, res.margin)) * 0.9 + 0.35, 0.35, 2.2);
          const v0 = (2 + r() * 2) * power, vy = (2 + r() * 2.5) * power * (0.4 + Math.min(1, 1.2 / s.H));
          const { dx, dy } = bounce(tt, v0, vy);
          X += s.sign * dx * Math.max(0.4, Math.min(1.6, s.H));
          y = dy * Math.max(0.3, Math.min(1.2, s.H * 0.6));
          // spins back and lands flat: on its back, or after more than half a turn on its front (never on its head)
          const spin = 1.4 + r() * 2, rest = spin < 2.4 ? Math.PI / 2 : Math.PI * 1.5;
          pitch = -Math.min(tt * 6 * power, rest);
          roll = (r() - 0.5) * Math.min(tt * 4, 0.6);
          pose = tt < 1.2 ? { mode: 'lose' } : { mode: 'sad', face: 'dizzy' };
        }
        this.put(av, s, X, y, av.home[2], av.yaw, pose, ctx, { pitch, roll, fall: true });
      });
      if (ctx.ph === 'action' && !hit) this.dustAt(s, ctx, 1.0);
    }
    if (hit && this.impactWall == null) this.impactWall = ctx.t;
    if (!hit) this.impactWall = null;
    const xi = (fr.xA ?? 0) * G;
    p.mark.at(xi, 0.03, 0);
    this.meter = res && hit ? (res.winner === 'A' ? 1 : res.winner === 'B' ? -1 : 0) : 0;
    // flash + shockwave
    const it = this.impactWall != null ? ctx.t - this.impactWall : -1;
    const big = Math.max(SA.H, SB.H);
    if (it >= 0 && it < 0.6) {
      const k = it / 0.6;
      this.flash.visible = true; this.flash.at(xi, big * 0.55, 0.6); this.flash.scl(big * (0.8 + k * 2.2)); this.flash.alpha = 1 - k;
      this.wave.visible = true; this.wave.at(xi, 0.05, 0); this.wave.scl(big * (0.3 + k * 3.5), 1, big * (0.3 + k * 3.5));
    } else { this.flash.visible = false; this.wave.visible = false; }
    this.shake = it >= 0 && it < 0.45 ? (1 - it / 0.45) * 0.12 * big : 0;
  }

  animSprint(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    const res = ctx.res;
    const over = ctx.ph === 'outro' || this.state === 'over';
    const fr = ctx.fr || { dA: 0, dB: 0 };
    const sx = -p.course / 2;
    for (const [s, dk] of [[SA, 'dA'], [SB, 'dB']]) {
      const o = this.outcome(ctx, s);
      const d = ctx.ph === 'action' || over ? fr[dk] : 0;
      let front = sx + d * p.course;
      const done = d >= 0.999;
      // only the winner runs on into the close-up (a loser in the near lane would block it)
      if (over && done) front += easeOut(clamp((ctx.ft ?? 3) / 1.4, 0, 1)) * (o === 'win' ? Math.max(1.6, s.L * 2.2) + 0.6 : s.L * 0.3);
      p.fronts[s.key] = front;
      const top = res ? res[s.key].top : s.e.spd;
      const running = ctx.ph === 'action' && !done;
      s.avs.forEach((av, i) => {
        let pose;
        if (ctx.ph === 'idle') pose = { mode: 'idle' };
        else if (ctx.ph === 'intro') pose = { mode: ctx.k > 0.35 ? 'ready' : 'idle' };
        else if (running) pose = { mode: 'run', speed: clamp(7 + top * 0.55, 8, 24) };
        else if (ctx.ph === 'action') pose = o === 'win' ? { mode: 'win', age: 0.5 } : o === 'lose' ? { mode: 'sad' } : { mode: 'idle' };
        else pose = this.endPose(ctx, s, i);
        const sl = av.slot;
        this.put(av, s, front - sl.x - s.L / 2, 0, s.lane + sl.z, av.yaw, pose, ctx, { pitch: running ? 0.06 : 0 });
      });
      p.tapes[s.key].visible = !(front >= p.course / 2 - 0.02 && res && res.winner === s.key);
      if (running) this.dustAt(s, ctx, 0.55, 0, 1);
    }
    this.meter = res ? clamp((fr.dA - fr.dB) * 3, -1, 1) : 0;
  }

  animSeesaw(ctx) {
    const { A: SA, B: SB } = this.sides;
    const p = this.props;
    const res = ctx.res;
    const over = ctx.ph === 'outro' || this.state === 'over';
    let x = ctx.ph === 'action' && ctx.fr ? ctx.fr.x : 0;
    if (over) x = res.winner === 'A' ? 1 : res.winner === 'B' ? -1 : 0;
    this.meter = x;
    const th = x * p.MAX, c = Math.cos(th), sn = Math.sin(th);
    p.board.r[2] = th;
    const ft = ctx.ph === 'outro' ? ctx.ft : this.state === 'over' ? 9 : -1;
    const power = res ? clamp((res.hitV || 0) / 4, 0, 2.2) : 0;
    for (const s of [SA, SB]) {
      const o = this.outcome(ctx, s);
      const down = (x > 0.02 && s.key === 'A') || (x < -0.02 && s.key === 'B');
      s.avs.forEach((av, i) => {
        let pose;
        if (ctx.ph === 'idle') pose = { mode: 'idle' };
        else if (ctx.ph === 'intro') pose = { mode: ctx.k > 0.5 ? 'ready' : 'idle' };
        else if (ctx.ph === 'action') pose = { mode: down ? 'idle' : 'scared', face: down ? 'happy' : 'scared' };
        else pose = this.endPose(ctx, s, i);
        let X = av.u * c - p.bt * sn, Y = p.h0 + av.u * sn + p.bt * c, pitch = 0;
        if (over && o === 'lose' && power > 0.35 && ft >= 0) {
          // the slam catapults the light end's riders: up, a flip if it was violent, and back down on the board
          const tt = ft - (av.slot ? av.slot.row * 0.05 : 0) - 0.02;
          const vy = (2 + (i % 3) * 0.45) * power * clamp(s.H, 0.5, 1.4);
          const T = (2 * vy) / 9.8;
          if (tt > 0 && tt < T) { Y += vy * tt - 4.9 * tt * tt; pitch = power > 0.9 ? s.sign * (tt / T) * Math.PI * 2 : Math.sin((tt / T) * Math.PI) * 0.4; pose = { mode: 'scared', face: 'scared' }; }
        }
        this.put(av, s, X, Y, av.slot.z, av.yaw, pose, ctx, { pitch });
      });
      s.spect.forEach((av) => this.put(av, s, av.home[0], 0, av.home[2], av.yaw, { mode: over && o === 'win' ? 'win' : 'cheer', age: 9 }, ctx));
    }
    if (over && ft >= 0 && ft < 0.45 && (res.winner === 'A' || res.winner === 'B')) {
      const big = Math.max(SA.H, SB.H);
      this.shake = (1 - ft / 0.45) * 0.08 * big * clamp(power, 0.3, 1.5);
      this.dustAt(this.sides[res.winner], ctx, 1.2);
    }
    this.sweatAt(ctx, ctx.ph === 'action');
  }

  // ---------------------------------------------------------------- particles
  dustAt(side, ctx, amt, y0 = 0, dir = null) {
    this.dustSides = this.dustSides || {};
    this.dustSides[side.key] = { side, amt, y0, wall: ctx.wall, dir };
  }
  animFx(ctx) {
    // dust: puffs near the feet of the front row of each active side
    let di = 0;
    const ds = this.dustSides || {};
    for (const key of ['A', 'B']) {
      const d = ds[key];
      if (!d || ctx.wall - d.wall > 0.05) continue;
      const s = d.side;
      const fronts = s.avs.filter((av) => !av.slot || av.slot.row <= 1).slice(0, 8);
      for (let j = 0; j < 8 && di < this.dust.length / 2 * (key === 'A' ? 1 : 2); j++, di++) {
        const av = fronts[j % Math.max(1, fronts.length)];
        if (!av) break;
        const n = this.dust[di];
        const life = ((ctx.wall * 1.6 + j * 0.37 + (key === 'B' ? 0.2 : 0)) % 1);
        n.visible = true;
        const r = Math.max(0.15, s.H * 0.18) * (0.5 + life * 1.4) * d.amt;
        n.at(av.root.p[0] - (d.dir ?? s.sign) * (0.1 + life * 0.4) * s.L, d.y0 + 0.05 + life * s.H * 0.12, av.root.p[2] + (j % 3 - 1) * 0.1);
        n.scl(r, 1, r);
        n.r[0] = Math.PI / 2;
        n.alpha = (1 - life) * 0.55;
      }
    }
    for (; di < this.dust.length; di++) this.dust[di].visible = false;
    this.dustSides = {};
    // confetti after the result
    const over = ctx.ph === 'outro' || this.state === 'over';
    const winner = ctx.res && ctx.res.winner;
    if (over && (winner === 'A' || winner === 'B') && !this.reduced) {
      const s = this.sides[winner];
      const ft = ctx.ph === 'outro' ? ctx.ft : OUTRO + (ctx.wall - (this.overAt || ctx.wall));
      const B = this.bounds;
      const cx = s.avs.reduce((a, av) => a + av.root.p[0], 0) / s.avs.length;
      const spread = Math.max(2.5, (B.maxX - B.minX) * 0.45);
      const top = B.maxH + 3;
      for (const n of this.confetti) {
        const d = n.d;
        const tt = ft - d.delay;
        if (tt < 0 || tt > 6) { n.visible = false; continue; }
        n.visible = true;
        const y = top - tt * (1.6 + d.sp) ;
        if (y < 0.02) { n.at(cx + d.x * spread, 0.02, d.z * spread * 0.6); n.rot(0, d.ph, 0); continue; }
        n.at(cx + d.x * spread + Math.sin(tt * 2 + d.ph) * 0.4, y, d.z * spread * 0.6 + Math.cos(tt * 1.7 + d.ph) * 0.3);
        n.rot(tt * d.rs, tt * d.rs * 0.7, d.ph);
      }
    } else for (const n of this.confetti) n.visible = false;
    this.animSnow(ctx);
  }
  animSnow(ctx) {
    if (!this.snow.length) return;
    const B = this.bounds, on = !this.reduced && B;
    if (!on) { for (const n of this.snow) n.visible = false; return; }
    // a box around the scene, scaled with it so flakes read the same on a toy car and a jumbo jet
    const span = Math.max(16, B.maxX - B.minX + 10), k = span / 16, top = Math.max(7, B.maxH * 2.2), t = ctx.wall;
    const eye = this.camSmooth && this.camSmooth.eye;
    for (const n of this.snow) {
      const d = n.d, fall = (d.y * top + t * d.sp * k) % top;
      n.visible = true;
      n.at(B.cx + (d.x - 0.5) * span + Math.sin(t * 0.6 + d.ph) * 0.35 * k, top - fall, -8 * k + d.z * 12 * k + Math.cos(t * 0.5 + d.ph) * 0.3 * k);
      n.scl(0.035 * d.sz * k);
      // none right in front of the lens (close-ups)
      if (eye && Math.hypot(n.p[0] - eye[0], n.p[1] - eye[1], n.p[2] - eye[2]) < 1.6) n.visible = false;
    }
  }
  sweatAt(ctx, on) {
    let i = 0;
    if (on && !this.reduced) {
      for (const s of [this.sides.A, this.sides.B]) {
        const heads = s.avs.slice(0, 4);
        for (const av of heads) {
          if (i >= this.sweat.length) break;
          for (let j = 0; j < 3 && i < this.sweat.length; j++, i++) {
            const n = this.sweat[i];
            const life = (ctx.wall * 1.4 + j * 0.33 + av.idx * 0.21) % 1;
            n.visible = true;
            const hx = av.root.p[0], hy = av.root.p[1] + av.H * 0.95, hz = av.root.p[2];
            n.at(hx + (j - 1) * av.H * 0.12 - s.sign * life * av.H * 0.2, hy + Math.sin(life * Math.PI) * av.H * 0.25 - life * av.H * 0.2, hz + (j - 1) * 0.05);
            n.scl(Math.max(0.012, av.H * 0.022) * (1 - life * 0.4));
          }
        }
      }
    }
    for (; i < this.sweat.length; i++) this.sweat[i].visible = false;
  }
  spawnFx() {}

  animateArena(wall) {
    const excited = this.state === 'play' || this.state === 'over';
    const w = this.state === 'over' || (this.res && this.state === 'play' && wall - this.t0 > INTRO + this.D) ? this.res.winner : null;
    for (const f of this.fans) {
      const hype = !excited ? 0.15 : w === f.side ? 1.25 : w && w !== 'draw' ? 0.35 : 0.85;
      const b = Math.sin(wall * (3 + 6 * hype) * f.sp + f.ph);
      f.g.p[1] = f.base + Math.max(0, b) * 0.32 * hype;
      const up = hype > 0.5;
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        f.arms[i].r[2] = up ? -sd * (0.35 + (f.wave ? Math.sin(wall * 7 + f.ph + i) * 0.35 : 0.1)) : sd * (2.75 + b * 0.05);
      }
    }
    // set pop-in when the test changes
    const k = clamp((wall - this.setPopAt) / 0.5, 0, 1);
    const s = k >= 1 ? 1 : backOut(k);
    this.set.s[0] = this.set.s[2] = 1; this.set.s[1] = s;
  }

  // ---------------------------------------------------------------- camera director
  direct(info, wall) {
    const B = this.bounds;
    const tall = this.cssH > this.cssW * 1.05;
    const aspect = this.cssW / Math.max(1, this.cssH);
    const fov = tall ? 0.78 : 0.58;
    // UI insets shrink the usable frame; ease them so overlays sliding in don't jerk the camera
    const ins = { top: Math.min(this.inset.top, this.cssH * 0.3), bottom: Math.min(this.inset.bottom, this.cssH * (tall ? 0.62 : 0.45)) };
    // frame-rate independent easing: the same feel at 30, 60 or 120 Hz
    const dt = clamp(wall - (this.lastWall ?? wall), 0, 0.1);
    this.lastWall = wall;
    const ease60 = (k) => 1 - Math.pow(1 - k, dt * 60);
    if (!this.insetS || this.manual) this.insetS = { ...ins };
    else for (const k of ['top', 'bottom']) this.insetS[k] = lerp(this.insetS[k], ins[k], ease60(0.12));
    const hEff = Math.max(0.3, 1 - (this.insetS.top + this.insetS.bottom) / Math.max(1, this.cssH));
    const halfV = Math.atan(Math.tan(fov / 2) * hEff), halfH = Math.atan(Math.tan(fov / 2) * aspect);
    // portrait video: centre on the contact point and let the back rows of a crowd crop out
    const vtall = this.cssH > this.cssW * 1.4 && !['truck', 'lift', 'sprint', 'seesaw'].includes(this.match.test) && !(EXT[this.match.test] && EXT[this.match.test].wide);
    const Lmax = Math.max(this.sides.A.L, this.sides.B.L);
    let width = vtall ? Math.min((B.maxX - B.minX) + 0.6, 2 * (Lmax * (this.match.test === 'charge' ? 1.1 : 1.8) + (this.match.test === 'charge' ? 0.9 : 1.4))) : (B.maxX - B.minX) + 0.6;
    const test0 = this.match.test;
    let sprintTx = null;
    if (test0 === 'sprint') {
      // follow the race: a window around the leader that widens to keep the chasers in shot
      const p = this.props, f = p.fronts;
      const lead = Math.max(f.A, f.B), trail = Math.min(f.A, f.B);
      const win = Math.max(Lmax * 3.2 + p.dep + 2.5, 7);
      const spread = Math.min(lead - trail, win * 0.7);
      width = win + spread;
      sprintTx = lead - spread / 2 - Lmax * 0.5 - p.dep * 0.35;
    }
    const ext = EXT[test0];
    // a set's follow window may also close in on one spot: { width, tx, ty, h, yaw } (h = the height to keep in frame)
    let fty = null, fh = null, fyaw = null;
    if (ext && ext.follow) { const f = ext.follow.call(this, info, Lmax); if (f) { width = f.width; sprintTx = f.tx; fty = f.ty ?? null; fh = f.h ?? null; fyaw = f.yaw ?? null; } }
    const depthZ = fh != null ? 0.6 : B.maxZ * 2 + 1;
    const fit = Math.max((width / 2) / Math.tan(halfH) * (vtall ? 0.82 : tall ? 0.86 : 1.12), ((fh ?? B.maxH) * 1.15) / Math.tan(halfV), depthZ * 1.1) + depthZ * 0.5;
    let tz = 0, el = tall ? 0.38 : 0.33, yaw = 0.0, dist = fit, tx = vtall ? lerp(B.cx, 0, 0.8) : B.cx, ty = B.maxH * (tall ? 0.42 : 0.36);
    const test = this.match.test;
    el += { sumo: 0.16, arm: -0.06, lift: 0.04, truck: 0.36, charge: -0.03, tug: 0, sprint: 0.34, seesaw: 0.02 }[test] || (ext && ext.el) || 0;
    if (test === 'arm') dist *= 0.86;
    if (sprintTx !== null) tx = sprintTx;
    if (fty !== null) ty = fty;
    if (test === 'seesaw') ty = Math.max(ty, this.props.h0 * 0.9);
    // sumo or brawl with a crowd: swing round to the smaller side (more on a phone) so the crowd doesn't wall it off
    let bias = 0;
    if (test === 'sumo' || test === 'brawl') { const a = this.sides.A.avs.length, b = this.sides.B.avs.length, m = !tall ? 0.22 : info.ph === 'idle' ? 0.95 : 0.4; bias = a > b * 2 ? m : b > a * 2 ? -m : 0; if (bias && tall && info.ph === 'idle') el += 0.12; }
    if (test === 'truck') { const fr = this.res && info.ph !== 'idle' ? frameAt(this.res.frames, info.ph === 'action' ? info.simT : this.res.time) : null; const lead = fr ? Math.max(fr.dA, fr.dB) : 0; tx = lerp(B.cx - this.props.course * 0.1, this.props.course * (lead - 0.5) + 0.5, info.ph === 'idle' ? 0 : 0.55); dist *= 0.92; }
    if (info.ph === 'idle') {
      yaw = Math.sin(wall * 0.18) * 0.16;
      dist *= 1.0;
    } else if (info.ph === 'intro') {
      // face-off: head-on and close on the two front fighters, then swing round to the side view
      const k = ease(clamp((info.k - FACE) / (1 - FACE), 0, 1));
      const fo = this.faceOff(halfH, halfV), b = this.reduced ? 1 : ease(clamp((info.k - FACE + 0.08) / 0.3, 0, 1));
      yaw = lerp(fo.yaw + (fo.yaw ? 0 : 0.12 - info.k * 0.24), lerp(-0.55, -0.06, k), b); el = lerp(fo.el, lerp(el + 0.25, el, k), b);
      dist = lerp(fo.dist, dist * lerp(1.35, 0.96, k), b); tx = lerp(fo.tx, tx, b); ty = lerp(fo.ty, ty, b);
    } else if (info.ph === 'action') {
      yaw = fyaw ?? lerp(-0.06, 0.08, info.k); dist *= lerp(0.96, 0.86, info.k);
      if (test === 'charge' && this.impactWall != null) { const it = info.t - this.impactWall; dist *= lerp(0.8, 1, clamp(it / 0.8, 0, 1)); }
    } else {
      const k = ease(clamp((info.ft ?? 4) / 1.6, 0, 1));
      const w = this.res.winner;
      const s = w === 'A' || w === 'B' ? this.sides[w] : null;
      if (s) {
        const wx = s.avs.reduce((a, av) => a + av.root.p[0], 0) / s.avs.length;
        const o = this.sides[w === 'A' ? 'B' : 'A'];
        const ox = o.avs.reduce((a, av) => a + av.root.p[0], 0) / o.avs.length;
        if (test !== 'sprint') tx = lerp(tx, lerp((wx + ox) / 2, wx, 0.4), k);
        yaw = lerp(0.08, s.sign * 0.3, k) + Math.sin(wall * 0.25) * 0.05;
        dist *= lerp(0.86, s.avs.length > 6 ? 0.92 : 0.8, k);
        // then a close-up of the winners, who turn to the camera (straight away for a tiny winner, who'd be lost in the wide shot)
        const c = this.reduced ? 0 : s.H < 0.6 && s.avs.length < 3 ? 1 : ease(clamp(((info.ft ?? 9) - 1.2) / 1.4, 0, 1));
        if (c > 0 && !NOFACE[test]) {
          let x0 = 1e9, x1 = -1e9, y = 0, z = 0;
          for (const av of s.avs) { x0 = Math.min(x0, av.root.p[0]); x1 = Math.max(x1, av.root.p[0]); y += av.root.p[1]; z += av.root.p[2]; }
          y /= s.avs.length; z /= s.avs.length;
          const gw = x1 - x0 + s.L * 1.4 + 0.6;
          const cd = Math.max(gw / 2 / Math.tan(halfH), (s.H * 0.8) / Math.tan(halfV)) * 1.1;
          tx = lerp(tx, (x0 + x1) / 2, c); ty = lerp(ty, y + s.H * 0.55, c); tz = lerp(0, z, c); dist = lerp(dist, Math.min(dist, cd), c);
          el = lerp(el, 0.12, c); yaw = lerp(yaw, s.sign * 0.2 + Math.sin(wall * 0.25) * 0.05, c);
        }
      } else { yaw = Math.sin(wall * 0.2) * 0.1; dist *= 0.86; }
    }
    if (this.state === 'over') { /* keep orbiting slowly */ }
    yaw += bias;
    const shake = this.shake || 0;
    const target = [tx + Math.sin(wall * 61) * shake, ty + Math.cos(wall * 53) * shake, tz];
    const eye = [target[0] + Math.sin(yaw) * Math.cos(el) * dist, target[1] + Math.sin(el) * dist, tz + Math.cos(yaw) * Math.cos(el) * dist];
    // the wall run's intro swings round from in front of the start line: keep the eye out of the walls
    // (a limit that grows with the distance from their sides, so the path bends instead of jumping)
    if (test === 'wall' && info.ph === 'intro') eye[0] = Math.min(eye[0], -0.6 + 3 * Math.max(0, Math.abs(eye[2]) - this.props.laneW * 2 - 0.4));
    const want = { eye, target, fov };
    if (!this.camSmooth || this.manual) { this.camSmooth = { eye: [...eye], target: [...target], fov }; return; }
    const c = this.camSmooth;
    const kk = ease60(info.ph === 'idle' ? 0.06 : 0.14);
    for (let i = 0; i < 3; i++) { c.eye[i] = lerp(c.eye[i], want.eye[i], kk); c.target[i] = lerp(c.target[i], want.target[i], kk); }
    c.fov = lerp(c.fov, fov, ease60(0.1));
  }

  renderAt(t) { this.time = this.t0 + t; this.frame(t); }
  dispose() { this.disposed = true; cancelAnimationFrame(this.raf); this.eng.dispose(); }
}

/** Projectile with a few bounces: horizontal distance and height after time t. */
function bounce(t, v0, vy) {
  const g = 9.8;
  let x = 0, tt = t, v = vy, h = v0;
  for (let i = 0; i < 4; i++) {
    const T = (2 * v) / g;
    if (tt < T) return { dx: x + h * tt, dy: v * tt - 0.5 * g * tt * tt };
    x += h * T; tt -= T; v *= 0.38; h *= 0.6;
  }
  const slide = Math.min(tt, h / 4);
  return { dx: x + h * slide - 2 * slide * slide, dy: 0 };
}

/*
 * The brawl set for the arena: a boxing ring, punches, kicks, pounces and throws, knock-downs. stage.js imports
 * this module the first time the brawl is picked, so the first visit stays small. Same rules as stage.js:
 * everything is a pure function of timeline time (no Math.random), so replays and exported videos match.
 */
import { extendStage, kit, INTRO } from './stage.js';

const { C, P, BOX, CYL, clamp, lerp, ease, MAT, lin } = kit();
const CANVAS = lin('#3a4290'), APRON = lin('#262a5c'), ROPE = lin('#f4f4f8');
const HALF_PI = Math.PI / 2;
const isOver = (st, ctx) => ctx.ph === 'outro' || st.state === 'over';
/** Static decoration: composed once. */
function add(set, ...nodes) { for (const n of nodes) set.add(n.still()); }
const flips = (av) => av.kind === 'quad' || av.kind === 'rex' || av.kind === 'ant'; // fall onto their side

/** When each visible fighter goes down (sim time), front rows first, from the physics' alive counts. */
function downTimes(res, s) {
  const out = s.avs.map(() => Infinity);
  if (!res || res.dq || !res.frames) return out;
  const n = res.sides[s.key].n, vis = s.avs.length, nk = s.key === 'A' ? 'nA' : 'nB';
  for (const f of res.frames) {
    if (f[nk] == null) continue;
    const gone = f[nk] === 0 ? vis : Math.min(vis - 1, Math.round(((n - f[nk]) / n) * vis));
    for (let j = 0; j < gone; j++) if (out[s.ko[j]] === Infinity) out[s.ko[j]] = f.t;
  }
  return out;
}

/** The strike cycle of one fighter at timeline time t: which move, how far into it (u), and the swing (k). */
function cycle(st, s, av, t) {
  const m = st.res && st.res[s.key];
  const per = clamp(1.7 / ((m && m.swings) || 1.5), 0.5, 1.15);
  const x = (t - INTRO) / per + (av.idx || 0) * 0.37 + (s.key === 'B' ? 0.5 : 0);
  const c = Math.floor(x), u = x - c;
  const combo = (m && m.combo) || [{ id: 'kick' }];
  let mv = combo[(c + (av.idx || 0)) % combo.length].id;
  if (mv === 'throw' && av.idx !== s.ko[0]) mv = combo.find((q) => q.id !== 'throw') ? combo.find((q) => q.id !== 'throw').id : 'kick';
  // wind up, snap out (contact at u = 0.5), recover
  const k = u < 0.35 ? -0.3 * ease(u / 0.35) : u < 0.5 ? lerp(-0.3, 1, ease((u - 0.35) / 0.15)) : lerp(1, 0, ease((u - 0.5) / 0.5));
  return { c, u, k, mv, per };
}

/** Lay a body down (or stand it up): v = 0 standing, 1 flat. Pivot is at the feet, so move the root to keep the body's middle in place. */
function lying(av, s, x, z, v, back) {
  const H = av.H * 0.5, rest = Math.max(av.W * 0.32, 0.02);
  if (flips(av)) {
    // onto its side: roll about the long axis
    const r = HALF_PI * v, h = Math.min(H, av.W * 0.9), cy = lerp(h, rest, v);
    return { x, y: cy - Math.cos(r) * h, z: z + Math.sin(r) * h * s.sign, roll: r * s.sign, pitch: 0 };
  }
  const th = -HALF_PI * v * back, face = -s.sign; // facing direction along x
  const cy = lerp(H, rest, v);
  return { x: x - Math.sin(th) * H * face, y: cy - Math.cos(th) * H, z, pitch: th, roll: 0 };
}

const brawl = {
  el: 0.05,
  build(SA, SB) {
    const p = this.props;
    const f = 0.1 + 0.2 * Math.min(SA.H, SB.H) + Math.min(SA.L, SB.L) * 0.05; // half the gap between the front lines
    const cols = (s) => clamp(Math.round(Math.sqrt(s.avs.length * 0.9)), 1, 9);
    this.placeGrid(SA, -f, { opts: { cols: cols(SA) } });
    this.placeGrid(SB, f, { opts: { cols: cols(SB) } });
    for (const s of [SA, SB]) {
      // knock-down order: front row first, middle of the row first
      s.ko = s.avs.map((av, i) => i).sort((a, b) => (s.avs[a].slot.row - s.avs[b].slot.row) || (Math.abs(s.avs[a].slot.z) - Math.abs(s.avs[b].slot.z)));
    }
    const R = Math.max(f + Math.max(SA.g.depth, SB.g.depth) + Math.max(SA.L, SB.L) * 0.6, Math.max(SA.g.width, SB.g.width) / 2 + Math.max(SA.W, SB.W)) + 0.5;
    const hr = clamp(Math.max(SA.H, SB.H) * 0.5, 0.3, 1.6), post = Math.max(0.045, hr * 0.05);
    Object.assign(p, { R, f, hr });
    add(this.set, P(BOX, APRON, MAT.vinyl, 0, -0.015, 0, R + 0.45, 0.025, R + 0.45).noShadow(), P(BOX, CANVAS, MAT.ground, 0, -0.005, 0, R, 0.03, R).noShadow());
    // a gold centre mark and a red and a blue corner pad on the canvas
    add(this.set, P(BOX, C.gold, MAT.unlit, 0, 0.029, 0, 0.03, 0.004, R * 0.6).noShadow());
    for (const [x, col] of [[-R, C.red], [R, C.blue]]) {
      for (const z of [-R, R]) add(this.set, P(CYL, col, MAT.vinyl, x, (hr + 0.12) / 2, z, post, hr + 0.12, post));
      // the side ropes in the corner colours; the back rope is white; no front rope, so nothing hides the fight
      for (const y of [0.45, 0.72, 1]) add(this.set, P(CYL, col, MAT.vinyl, x, hr * y, 0, 0.02, R * 2, 0.02, HALF_PI, 0, 0).noShadow());
    }
    for (const y of [0.45, 0.72, 1]) add(this.set, P(CYL, ROPE, MAT.vinyl, 0, hr * y, -R, 0.02, R * 2, 0.02, 0, 0, HALF_PI).noShadow());
    this.spotAt(-R * 0.35, R * 0.35, R * 0.85);
    // the corner glows sit just above the canvas (the default spots are under it)
    this.spotA.at(-R * 0.35, 0.031, 0); this.spotB.at(R * 0.35, 0.031, 0);
  },
  // the whole ring on wide screens; on a phone (a frame taller than wide) the fighters fill it and the ring's edges crop
  bounds(addB) {
    const p = this.props, h = Math.max(this.sides.A.H, this.sides.B.H);
    if (this.cssH > this.cssW * 1.05) return;
    addB(-p.R - 0.5, p.R * 0.9, Math.max(p.hr, h)); addB(p.R + 0.5, p.R * 0.9, Math.max(p.hr, h));
  },
  /** Sounds: a smack on every landed front-row hit, a thud when someone goes down. */
  events(t, fire) {
    const res = this.res;
    if (!res || res.dq || t < INTRO || t > INTRO + this.D) return;
    const simT = ((t - INTRO) / this.D) * res.time;
    for (const s of [this.sides.A, this.sides.B]) {
      const av = s.avs[s.ko[0]], d = this.props.down && this.props.down[s.key];
      if (d) d.forEach((dt, j) => { if (dt <= simT) fire('ko' + s.key + j); });
      if (d && d[s.ko[0]] <= simT) continue; // its striker is down: no more hits from this side
      const cy = cycle(this, s, av, t);
      if (cy.u >= 0.5 && cy.u < 0.75) fire('hit' + s.key + cy.c);
    }
  },
  anim(ctx) {
    const p = this.props, res = ctx.res, over = isOver(this, ctx);
    if (res && p.res !== res) { p.res = res; p.down = { A: downTimes(res, this.sides.A), B: downTimes(res, this.sides.B) }; }
    if (!res) p.down = null;
    const fr = ctx.fr;
    const simT = ctx.ph === 'action' ? ctx.simT : over && res ? res.time + 1 : -1;
    const realPerSim = res ? this.D / Math.max(res.time, 0.1) : 1;
    const fighting = ctx.ph === 'action';
    let flashAt = null;
    // the throw and recoil a front fighter suffers come from the other side's front fighter
    const champ = {};
    for (const s of [this.sides.A, this.sides.B]) {
      const av = s.avs[s.ko[0]], d = p.down && p.down[s.key];
      champ[s.key] = fighting && !(d && d[s.ko[0]] <= simT) ? cycle(this, s, av, ctx.t) : null;
    }
    for (const s of [this.sides.A, this.sides.B]) {
      const o = this.outcome(ctx, s), other = s.key === 'A' ? 'B' : 'A', foe = champ[other];
      const d = p.down && p.down[s.key];
      const toward = -s.sign; // +x for red, −x for blue
      s.avs.forEach((av, i) => {
        let [x, , z] = av.home;
        let y = 0, pitch = 0, roll = 0, pose = { mode: 'idle' };
        const front = av.slot.row === 0 || (d && s.avs.some((b, j) => b.slot.col === av.slot.col && b.slot.row < av.slot.row && d[j] <= simT && b.slot.row === av.slot.row - 1));
        const downAt = d ? d[i] : Infinity;
        if (simT >= downAt) {
          // knocked down: fall back over ~0.45 s of real time and stay down
          const v = clamp(((simT - downAt) * realPerSim) / 0.45, 0, 1);
          const l = lying(av, s, x - toward * av.L * 0.3 * ease(v), z, ease(v), 1);
          this.put(av, s, l.x, l.y, l.z, av.yaw, { mode: 'lose', face: 'dizzy' }, ctx, { pitch: l.pitch, roll: l.roll });
          return;
        }
        if (ctx.ph === 'idle') pose = { mode: front ? 'ready' : 'idle' };
        else if (ctx.ph === 'intro') pose = { mode: 'ready', face: 'grit' };
        else if (over) pose = this.endPose(ctx, s, i);
        else pose = { mode: 'ready', face: 'grit' };
        if (!over && ctx.ph !== 'idle') y = Math.abs(Math.sin(ctx.t * 6 + (av.ph || 0))) * 0.035 * av.H;
        let cy = null;
        if (fighting && front) cy = i === s.ko[0] ? champ[s.key] : cycle(this, s, av, ctx.t);
        // hit back by the other side's front fighter: a recoil, or a full throw for the one in the middle
        if (fighting && foe && av.slot.row === 0) {
          if (foe.mv === 'throw' && i === s.ko[0] && foe.u > 0.38) {
            const v = (foe.u - 0.38) / 0.62;
            const fall = v < 0.4 ? ease(v / 0.4) : v < 0.75 ? 1 : 1 - ease((v - 0.75) / 0.25);
            const l = lying(av, s, x - toward * av.L * 0.5 * Math.min(1, v / 0.4), z, fall, 1);
            const lift = v < 0.4 ? Math.sin((v / 0.4) * Math.PI) * av.H * 0.35 : 0;
            this.put(av, s, l.x, l.y + lift, l.z, av.yaw, { mode: v < 0.75 ? 'scared' : 'ready', face: 'scared' }, ctx, { pitch: l.pitch, roll: l.roll });
            if (v > 0.38 && v < 0.5) flashAt = [l.x, av.W * 0.4, z];
            return;
          }
          if (foe.u > 0.5 && foe.u < 0.75) { const r = 1 - (foe.u - 0.5) / 0.25; x -= toward * av.L * 0.12 * r; pitch = -0.18 * r; cy = null; }
        }
        if (cy) {
          const kp = Math.max(0, cy.k);
          const low = av.sub === 'croc'; // a croc lunges low and snaps; it doesn't rear up
          x += toward * av.L * (cy.mv === 'kick' && av.kind === 'quad' && (s.e.limb === 'paw' || low) ? 0.45 : 0.16) * kp;
          if (av.kind === 'quad') {
            if (s.e.limb === 'paw' && cy.mv === 'kick') { pose = { mode: 'run', speed: 14 }; y += kp * av.H * 0.25; } // pounce
            else if (low) pose = { mode: 'ready', face: 'grit' };
            else pose = { mode: kp > 0.15 ? 'arm' : 'ready' };
          } else if (av.kind === 'bird' || av.kind === 'rex' || av.kind === 'ant') pose = { mode: 'push', face: 'grit' };
          else if (cy.mv === 'kick' && av.kind === 'human') pitch -= 0.22 * kp;
          else if (cy.mv === 'kick' && av.kind === 'roo') pitch -= 0.45 * kp;
          if (cy.u > 0.48 && cy.u < 0.56 && i === s.ko[0]) flashAt = [x + toward * (av.L * 0.5 + p.f * 0.8), av.H * (cy.mv === 'kick' ? 0.45 : 0.62), z];
        }
        this.put(av, s, x, y, z, av.yaw, pose, ctx, { pitch, roll });
        if (cy) { strike(av, s, cy); this.settle(av); }
      });
    }
    // the impact flash
    const fl = this.flash;
    if (flashAt && !this.reduced) {
      const sz = Math.min(this.sides.A.H, this.sides.B.H) * 0.35 + 0.08;
      fl.visible = true; fl.at(flashAt[0], flashAt[1], flashAt[2] + 0.3); fl.scl(sz); fl.alpha = 0.85;
      this.shake = 0.012 * Math.max(this.sides.A.H, this.sides.B.H);
    } else fl.visible = false;
    this.wave.visible = false;
    this.meter = fr && fr.hA != null ? clamp(fr.hA - fr.hB, -1, 1) : over && res ? (res.winner === 'A' ? 1 : res.winner === 'B' ? -1 : 0) : 0;
  }
};

/** Joint work on top of the base pose: punches, kicks, slams, throws (bipeds), a reared-up swipe (quads), a bite (T. rex). */
function strike(av, s, cy) {
  const kp = Math.max(0, cy.k), wind = Math.max(0, -cy.k) / 0.3;
  const A = av.arms, L = av.legs;
  if (av.kind === 'human' || av.kind === 'roo' || av.kind === 'ape') {
    if (cy.mv === 'strike' && A) {
      const a = A[cy.c % 2], b = A[(cy.c + 1) % 2];
      a.sh.r[0] = lerp(-1.0 + wind * 0.25, -1.62, kp); a.sh.r[2] = 0.08 * a.s; a.el.r[0] = lerp(-1.35, -0.05, kp);
      b.sh.r[0] = -1.05; b.sh.r[2] = 0.3 * b.s; b.el.r[0] = -1.5; // the guard hand
    } else if (cy.mv === 'kick' && L) {
      if (av.kind === 'ape') { // a body slam: both arms come down hard
        for (const a of A) { a.sh.r[0] = kp > 0 ? lerp(-2.9, -1.1, kp) : -1.0 - wind * 1.9; a.el.r[0] = -0.2; }
        if (av.spine) av.spine.r[0] = 0.15 + 0.45 * kp;
      } else {
        const both = av.kind === 'roo';
        for (const [j, l] of L.entries()) if (both || j === cy.c % 2) { l.hip.r[0] = -1.55 * kp + wind * 0.3; l.kn.r[0] = lerp(1.0, 0.1, kp) * (kp > 0.05 ? 1 : wind); }
        if (A) for (const a of A) { a.sh.r[0] = -1.0; a.el.r[0] = -1.5; }
      }
    } else if (cy.mv === 'throw' && A) {
      // grab, then heave up and over
      const lift = clamp((cy.u - 0.35) / 0.4, 0, 1);
      for (const a of A) { a.sh.r[0] = lerp(-1.4, -2.7, ease(lift)); a.el.r[0] = lerp(-0.5, -0.2, lift); }
      if (av.spine) av.spine.r[0] = lerp(0.35, -0.2, lift);
    }
  } else if (av.kind === 'quad' && av.sub === 'croc') { av.neck.r[0] -= 0.55 * kp; av.hh.r[0] += 0.3 * kp; // jaws up and snap
  } else if (av.kind === 'quad' && L && cy.mv !== 'kick') {
    for (const l of L) if (l.f > 0 && l.s === (cy.c % 2 ? 1 : -1)) { l.hip.r[0] -= 0.9 * kp; l.kn.r[0] = -0.2; }
  } else if (av.kind === 'rex' && av.jaw) { av.jaw.r[0] = 0.15 + 0.75 * kp; if (av.head) av.head.r[0] += 0.25 * kp; }
}

extendStage({ brawl });

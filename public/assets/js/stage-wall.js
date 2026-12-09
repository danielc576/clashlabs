/*
 * The Wall Run set: two lanes, each an 8 m run-up into a curved wall (a quarter circle, flat to vertical, radius =
 * height) with a platform on top. One champion per side runs, rides up the curve, reaches for the lip and either
 * pulls over or slides back down. stage.js imports this module the first time the test is picked. Same rules as
 * stage.js: a pure function of timeline time (no Math.random), positions straight from physics.wallAt.
 */
import { extendStage, kit } from './stage.js';
import { wallAt, WALL_H, WALL_RUN } from './physics.js';

const { C, P, BOX, CYL, Node, clamp, lerp, ease, easeOut, MAT, lin } = kit();
const R = WALL_H, TOP = (Math.PI / 2) * R, HALF_PI = Math.PI / 2;
const FRAME = lin('#262a5c'), DECK = lin('#3a3f78');
const PANEL = { A: lin('#e2404f'), B: lin('#2b86e0') };
function add(set, ...nodes) { for (const n of nodes) set.add(n.still()); }
// bodies that lie along the surface (four legs, six legs): the rest run upright and lean in
const along = (av) => av.kind === 'quad' || av.kind === 'ant';
/** The wall's surface x at height y (the curve, then the vertical face). */
const faceX = (y) => (y <= 0 ? 0 : y >= R ? R : Math.sqrt(R * R - (R - y) * (R - y)));
/** The floor of the solid wall at x: the curve's height, then the deck on the tower. */
const floorAt = (x) => (x >= R ? R + 0.07 : x <= 0 ? 0 : R - Math.sqrt(R * R - x * x));
// points on a body's side profile (t along its length, h up its height) that must stay out of the wall
const PTS_ALONG = [[-0.5, 0.08], [0, 0.08], [0.5, 0.08], [-0.5, 0.6], [0.5, 0.6], [0, 0.95]];
const PTS_UP = [[0, 0.04], [-0.5, 0.25], [0.5, 0.25], [-0.5, 0.55], [0.5, 0.55], [0.5, 0.85], [0, 1]];
/** Push a body out of the curve, the face and the tower: back off the wall or up onto it, whichever is shorter. */
function clear(q, av, PD) {
  const L = av.L, H = av.H, pts = along(av) ? PTS_ALONG : PTS_UP;
  for (let i = 0; i < 4; i++) {
    const a = -q.pitch, fx = Math.cos(a), fy = Math.sin(a), ux = -Math.sin(a), uy = Math.cos(a);
    let worst = 0, dx = 0, dy = 0;
    for (const [t, h] of pts) {
      const x = q.x + (fx * t * L) + (ux * h * H), y = q.y + (fy * t * L) + (uy * h * H);
      if (x <= 0.02 || x >= R + 0.1 + PD || y >= floorAt(x) - 0.005 || (x < R && x < faceX(y))) continue;
      const back = x - faceX(Math.min(y, R)) + 0.02, up = floorAt(x) - y + 0.01;
      const need = Math.min(back, up);
      if (need > worst) { worst = need; dx = back <= up ? -back : 0; dy = back <= up ? 0 : up; }
    }
    if (worst <= 0) return q;
    q.x += dx; q.y += dy;
  }
  return q;
}
/** A point on the course: s < 0 on the run-up, 0..TOP up the curve. */
function at(s) {
  if (s <= 0) return { x: s, y: 0, th: 0 };
  const th = Math.min(s / R, HALF_PI);
  return { x: R * Math.sin(th), y: R * (1 - Math.cos(th)), th };
}

const wall = {
  el: -0.1,
  wide: true,
  build(SA, SB, res) {
    const p = this.props;
    const laneW = clamp(Math.max(SA.W, SB.W) * 0.6 + 0.75, 1.05, 1.9);
    const L = Math.max(SA.L, SB.L), PD = Math.max(2.4, L + 1.4);
    Object.assign(p, { laneW, PD, pos: {}, posY: {}, live: {} });
    const back = WALL_RUN + L + 3;
    // the run-up: a track with a start line and lane marks
    this.set.add(P(BOX, C.track, MAT.ground, -back / 2, 0.01, 0, back / 2 + 0.6, 0.012, laneW * 2.1).noShadow());
    add(this.set, P(BOX, C.line, MAT.unlit, -back / 2, 0.026, 0, back / 2 + 0.6, 0.004, 0.022).noShadow());
    add(this.set, P(BOX, C.line, MAT.unlit, -WALL_RUN, 0.027, 0, 0.05, 0.004, laneW * 2).noShadow());
    // the smaller climber takes the near lane, so the bigger one never hides it
    const near = SA.H < SB.H * 0.9 ? 'A' : 'B';
    for (const s of [SA, SB]) {
      const z = s.key === near ? laneW : -laneW;
      s.lane = z;
      const av = s.avs[0];
      av.home = [-WALL_RUN - s.L / 2, 0, z]; av.yaw = HALF_PI; av.slot = { x: 0, z: 0, row: 0, col: 0 };
      add(this.set, P(BOX, s.col, MAT.unlit, -WALL_RUN - 0.5, 0.028, z, 0.32, 0.004, laneW * 0.7).noShadow());
      // the curve: planks along a quarter circle in the lane colour, a stepped frame under it
      const n = 18, w = laneW * 0.96;
      for (let i = 0; i < n; i++) {
        const th = ((i + 0.5) / n) * HALF_PI, t = 0.05;
        add(this.set, P(BOX, PANEL[s.key], MAT.vinyl, (R + t) * Math.sin(th), R - (R + t) * Math.cos(th), z, (R * HALF_PI / n) * 0.53, t, w, 0, 0, th));
      }
      for (let i = 0; i < 8; i++) {
        const x0 = R * Math.sin((i / 8) * HALF_PI), x1 = R * Math.sin(((i + 1) / 8) * HALF_PI), h = R * (1 - Math.cos((i / 8) * HALF_PI)) - 0.04;
        if (h > 0.05) add(this.set, P(BOX, FRAME, MAT.ground, (x0 + x1) / 2 + 0.06, h / 2, z, (x1 - x0) / 2 + 0.06, h / 2, w * 0.98));
      }
      // the tower behind the wall and its deck, a gold lip to grab
      add(this.set, P(BOX, FRAME, MAT.ground, R + 0.1 + PD / 2, R / 2, z, PD / 2, R / 2, w));
      add(this.set, P(BOX, DECK, MAT.ground, R + 0.1 + PD / 2, R + 0.02, z, PD / 2 + 0.05, 0.04, w * 1.01).noShadow());
      add(this.set, P(CYL, C.gold, MAT.vinyl, R + 0.06, R + 0.03, z, 0.06, w * 2, 0.06, HALF_PI, 0, 0));
      // posts with the lane colour at the back corners
      add(this.set, P(CYL, s.col, MAT.vinyl, R + PD, R + 0.5, z + (z < 0 ? -w : w), 0.05, 1, 0.05));
      // a high-water mark: where the feet got to, for a climber who doesn't get over (it pops up at the high point).
      // A white stripe across the lane and a flag in the side's colour on the camera's edge; local +y is the curve's normal.
      s.mark = null;
      const m = res && !res.dq && res[s.key];
      if (m && !m.made && m.feet > 0.05) {
        const th = Math.acos(clamp(1 - m.feet / R, -1, 1)), g = new Node();
        g.at(R * Math.sin(th), R - R * Math.cos(th), z).rot(0, 0, th);
        g.add(P(BOX, C.line, MAT.unlit, 0, 0.02, 0, 0.07, 0.03, w * 1.06).noShadow().still(),
          P(CYL, C.line, MAT.vinyl, 0, 0.45, w * 1.04, 0.03, 0.9, 0.03).still(),
          P(BOX, s.col, MAT.unlit, -0.24, 0.76, w * 1.04, 0.24, 0.15, 0.015).still());
        g.visible = false;
        this.set.add(g);
        s.mark = { g, at: m.tRun + m.tUp };
      }
    }
    add(this.set, P(BOX, C.gold, MAT.unlit, R + 0.1 + PD / 2, R + 0.065, 0, PD / 2, 0.006, 0.03).noShadow());
    this.spotAt(-WALL_RUN - 2, -WALL_RUN - 2, 0.01);
  },
  bounds(addB) {
    const p = this.props, h = Math.max(this.sides.A.H, this.sides.B.H);
    addB(-WALL_RUN - Math.max(this.sides.A.L, this.sides.B.L) - 0.4, p.laneW * 2, 1);
    addB(R + p.PD + 0.3, p.laneW * 2, R + h * 0.9);
  },
  // during the run, a window that keeps both climbers and the wall in shot
  // and when only a small climber is still going (an ant), close in on it
  follow(info, Lmax) {
    if (info.ph !== 'action') return null;
    const f = this.props.pos;
    if (f.A == null || f.B == null) return null;
    const live = [this.sides.A, this.sides.B].filter((s) => this.props.live[s.key]);
    if (live.length && live.every((s) => s.H < 0.6) && live.length < 2) {
      const s = live[0], y = this.props.posY[s.key];
      return { width: Math.max(s.L * 6, 2.4), tx: f[s.key] - s.L, ty: y + s.H * 0.6, h: s.H * 4 + 0.6, yaw: -0.25 - 0.45 * clamp(y / R, 0, 1) };
    }
    const lo = Math.min(f.A, f.B, R * 0.2) - Lmax * 0.7 - 1, hi = Math.max(f.A, f.B, R) + 1.6;
    return { width: Math.max(hi - lo, 7), tx: (lo + hi) / 2 };
  },
  /** Sounds: the crowd lifts when a climber gets over, a thud and a cry when one lands at the bottom. */
  events(t, fire) {
    const res = this.res;
    if (!res || res.dq || this.state !== 'play') return;
    const info = this.phaseAt(t);
    if (info.ph !== 'action' && info.ph !== 'outro') return;
    const simT = info.ph === 'action' ? info.simT : res.time + info.ft;
    for (const k of ['A', 'B']) {
      const w = wallAt(res[k], simT);
      if (w.ph === 3) fire('top' + k);
      if (w.ph === 5) fire('ko' + k);
    }
  },
  anim(ctx) {
    const p = this.props, res = ctx.res && !ctx.res.dq ? ctx.res : null;
    const over = ctx.ph === 'outro' || this.state === 'over';
    // the outro keeps the clock running, so a climber who just reached the lip gets onto the deck
    const simT = ctx.ph === 'action' ? ctx.simT : over && res ? res.time + (ctx.ft ?? 4) : -1;
    const prog = {};
    for (const s of [this.sides.A, this.sides.B]) {
      const av = s.avs[0], o = this.outcome(ctx, s), m = res && res[s.key];
      const z = s.lane, L = s.L, H = s.H;
      let x = av.home[0], y = 0, pitch = 0, pose = { mode: 'idle' }, running = false;
      if (!m || simT < 0) {
        if (ctx.ph === 'intro') pose = { mode: ctx.k > 0.35 ? 'ready' : 'idle' };
      } else {
        const w = wallAt(m, simT), u = simT - m.tRun - m.tUp; // u: time since the climb ended
        const lean = along(av) ? 1 : 0.6, run = { mode: 'run', speed: clamp(7 + m.spd * 0.55, 8, 24) };
        // on the curve: feet on the surface, the body leaning with it (long bodies lifted off the chord)
        const onCurve = (sv) => { const q = at(sv), lift = along(av) ? (L * L) / (8 * R) : 0; return { x: q.x - Math.sin(q.th) * lift - L * 0.5 * clamp(-sv / 1.5, 0, 1), y: q.y + Math.cos(q.th) * lift, pitch: -q.th * lean }; };
        // the reach at the top of the run: bipeds stand up and stretch, four-legged bodies rear up the face
        // (four legs: back feet where the run ended, the body pointing at the lip, front paws on it or over it)
        const apex = () => {
          const q = at(m.sUp ?? TOP);
          if (!along(av)) return { x: q.x - Math.min(L * 0.5, 0.4), y: q.y, pitch: 0 };
          const dx = R - q.x, dy = R + 0.05 - q.y, d = Math.hypot(dx, dy), ux = d > 0.3 ? dx / d : 0.2, uy = d > 0.3 ? dy / d : 0.98;
          return { x: q.x + (ux * L) / 2, y: q.y + (uy * L) / 2, pitch: -Math.atan2(uy, ux) };
        };
        const reachPose = along(av) ? { mode: 'run', speed: 22, face: 'grit' } : { mode: 'lift', k: 1, face: 'grit' };
        let q;
        if (w.ph === 0) { q = onCurve(w.s); pose = run; running = true; q.pitch = 0.06; }
        else if (w.ph === 1) {
          q = onCurve(w.s); pose = run; running = !m.cling;
          const f = (simT - m.tRun) / m.tUp;
          if (!m.cling && f > 0.72) { const a = apex(), k = ease((f - 0.72) / 0.28); q = { x: lerp(q.x, a.x, k), y: lerp(q.y, a.y, k), pitch: lerp(q.pitch, a.pitch, k) }; if (k > 0.5) pose = reachPose; }
        } else if (w.ph === 2 && m.made && !m.cling) {
          // jump and grab the lip, walk the feet up the face, mantle over the edge, step onto the deck
          const a = apex(), v = clamp(u / 0.9, 0, 1), mix = (A, B, k) => ({ x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), pitch: lerp(A.pitch, B.pitch, k) });
          const deck = { x: R + 0.35 + L * 0.5, y: R + 0.06, pitch: 0 };
          if (along(av)) {
            // claws hooked on the lip (the reach pose), a scramble over the edge, then onto the deck
            const hang = a;
            const crest = { x: R - 0.1, y: R + 0.04, pitch: -0.4 };
            if (v < 0.35) { q = mix(a, hang, ease(v / 0.35)); pose = reachPose; }
            else if (v < 0.75) { q = mix(hang, crest, ease((v - 0.35) / 0.4)); pose = { mode: 'run', speed: 16, face: 'grit' }; }
            else { q = mix(crest, deck, easeOut((v - 0.75) / 0.25)); pose = { mode: 'run', speed: 10 }; }
          } else {
            // the body hangs on the line from the feet (toes on the face) to the hands on the lip
            const reach = H * (av.kind === 'ape' ? 1.3 : 1.18), toe = L * 0.45;
            const feetAt = (y) => { const x = faceX(y) - toe; return { x, y, pitch: Math.atan2(R - 0.03 - x - toe, R + 0.02 - y) }; };
            const hang = feetAt(Math.max(R - reach * 0.93, Math.min(a.y, R - H * 0.6))), lipUp = feetAt(R - H * 0.45);
            const edge = { x: R - toe, y: R + 0.07, pitch: 0.3 };
            if (v < 0.3) { q = mix(a, hang, ease(v / 0.3)); pose = reachPose; }
            else if (v < 0.62) { const k = ease((v - 0.3) / 0.32); q = feetAt(lerp(hang.y, lipUp.y, k)); pose = { mode: 'lift', k: 1 - k, face: 'grit' }; }
            else if (v < 0.82) { q = mix(lipUp, edge, ease((v - 0.62) / 0.2)); pose = { mode: 'ready', face: 'grit' }; }
            else { q = mix(edge, deck, easeOut((v - 0.82) / 0.18)); pose = { mode: 'run', speed: 9 }; }
          }
        } else if (w.ph === 2 && m.cling) {
          // over the lip: from straight up the face to flat on the deck
          const k = ease(clamp(u / 0.2, 0, 1));
          q = { x: lerp(R, R + 0.1 + L * 0.5, k), y: R + 0.06 * k, pitch: lerp(-HALF_PI, 0, k) }; pose = run;
        } else if (w.ph === 2) { q = apex(); pose = { ...reachPose, face: 'scared' }; }
        else if (w.ph === 3) {
          // on the deck: a step back from the edge, then celebrate (or wait, if the other side got there first)
          const k = easeOut(clamp((u - (m.cling ? 0.2 : 0.9)) / 0.6, 0, 1));
          const x0 = R + (m.cling ? 0.1 : 0.35) + L * 0.5;
          q = { x: lerp(x0, Math.max(x0 + 0.4, R + 0.1 + p.PD * 0.42), k), y: R + 0.06, pitch: 0 };
          pose = over ? this.endPose(ctx, s, 0) : o === 'win' ? { mode: 'win', age: u } : { mode: 'idle', face: 'grit' };
        } else if (w.ph === 4) {
          // sliding back down: from the reach (or the apex) into the curve, scrabbling
          const hang = m.why === 'short' ? 0 : 0.6, k = ease(clamp((u - hang) / 0.25, 0, 1));
          const c = onCurve(w.s), a = apex();
          q = { x: lerp(a.x, c.x, k), y: lerp(a.y, c.y, k), pitch: lerp(a.pitch, c.pitch, k) };
          pose = along(av) ? { mode: 'run', speed: 20, face: 'scared' } : { mode: 'scared' };
        } else {
          // landed at the foot of the wall
          q = { x: -L * 0.5 - 0.15 - L * 0.4 * easeOut(clamp((u - (m.why === 'short' ? 0 : 0.6) - m.tUp * 0.8) / 0.6, 0, 1)), y: 0, pitch: 0 };
          pose = over ? this.endPose(ctx, s, 0) : o === 'lose' ? { mode: 'sad' } : { mode: 'idle', face: 'grit' };
        }
        // nothing passes through the wall: a long body stops lower on the curve, a climber's legs stay on the face
        clear(q, av, p.PD);
        x = q.x; y = q.y; pitch = q.pitch;
        p.live[s.key] = w.ph < 3 || w.ph === 4;
        prog[s.key] = w.ph === 3 || (w.ph === 2 && m.made) ? TOP + 1 : w.s;
      }
      if (s.mark) {
        const k = m && simT >= s.mark.at ? easeOut(clamp((simT - s.mark.at) / 0.3, 0, 1)) : 0;
        s.mark.g.visible = k > 0; s.mark.g.scl(k);
      }
      p.pos[s.key] = x; p.posY[s.key] = y;
      if (!m || simT < 0) p.live[s.key] = false;
      this.put(av, s, x, y, z, av.yaw, pose, ctx, { pitch });
      if (running && ctx.ph === 'action') this.dustAt(s, ctx, 0.4, 0, 1);
    }
    this.meter = res && prog.A != null ? (over ? (res.winner === 'A' ? 1 : res.winner === 'B' ? -1 : 0) : clamp((prog.A - prog.B) / 3, -1, 1)) : 0;
    this.flash.visible = false; this.wave.visible = false;
  }
};

extendStage({ wall });

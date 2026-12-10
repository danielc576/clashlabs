/*
 * ClashLabs physics engine. Pure functions, no DOM: imported by the browser and by scripts/build.mjs.
 *   resolve(testId, A, B) -> result; simulate() adds the timeline; scorecard(A, B); tippingPoint(testId, e, opp, nOpp)
 * The model (grip F ≤ μ·m·g, Ringelmann effort N^(−α), space limits, a = F/m with fatigue): methodology.html.
 */
import { ROSTER, byId } from './data.js';

export const G = 9.81;
const RING_R = 2.275; // m, a regulation sumo ring is 4.55 m across
const RING_HALF = (Math.PI * RING_R * RING_R) / 2;
const TUG_WIN = 2.5; // m the rope has to travel
const SUMO_WIN = 2.0; // m from the centre to the edge of the ring for the losing side
const TRUCK_COURSE = 20; // m
const CHARGE_GAP = 12; // m between the two sides at the start
const SPRINT = 100; // m race
const SEE_ARM = 4; // m from the pivot to each end of the seesaw
const SEE_W = 0.8; // m board width
const SEE_PILE = 2.0; // m: how high a side may pile up on its end
const SEE_MAX = 0.28; // rad: the board's end touches the ground
const WALL_H = 4.2; // m: the curved wall's lip (it curves from flat to vertical, radius = height)
const WALL_RUN = 8; // m of run-up
const WALL_KEEP = 0.55; // share of the run-up energy that becomes height (the rest goes into the legs as the curve turns you up)

const BRAWL_K = 25; // J per kg a man-sized body soaks before it goes down
const BRAWL_T = 120; // s: after two minutes the judges score it
/** Energy a body soaks before it goes down: mass × thickness of tissue a hit has to get through (∝ m^(1/3)). */
export const toughness = (e) => BRAWL_K * e.mass * Math.cbrt(e.mass / 80);

export const TESTS = [
  { id: 'brawl', at: 'in a fight', name: 'Brawl', short: 'Fight', emoji: '🥊', metric: 'Damage rate', law: 'Work', formula: 'E = F·d',
    blurb: 'Punches, kicks and throws until one side is down. Every hit delivers the work its muscles do, and bigger bodies soak more.',
    idea: 'A punch or kick delivers the work its muscles do over the swing: E = F·d. A man-sized body soaks about 25 J per kilogram before it goes down, and bigger bodies soak more per kilogram because a hit has to get through thicker tissue. A throw lets gravity do the work instead (E = m·g·h), and only so many attackers fit around one target.',
    terms: [['E', 'energy a hit delivers, in joules'], ['F', 'force behind the strike'], ['d', 'distance the strike is driven through']] },
  { id: 'tug', at: 'at tug of war', name: 'Tug of War', short: 'Tug', emoji: '🪢', metric: 'Pulling force', law: 'Friction', formula: 'F ≤ μ·m·g',
    blurb: 'Both sides pull a rope. Grip and body weight matter as much as muscle.',
    idea: "You can't pull harder than your feet can grip the ground, and grip grows with weight. Muscle only matters until the feet slip.",
    terms: [['F', 'the most force before your feet slip'], ['μ', 'grip of the feet on the ground (traction)'], ['m', 'body mass'], ['g', 'gravity, 9.81 m/s²']] },
  { id: 'sumo', at: 'at sumo', name: 'Sumo Push', short: 'Sumo', emoji: '⭕', metric: 'Pushing force', law: 'Packing', formula: 'A = π·r²',
    blurb: 'Shove the other side out of a regulation 4.55 m ring. Only so many fit inside.',
    idea: 'The ring has a fixed floor area, so only as many bodies as fit in half of it can push. Each pusher is grip-limited, like in tug of war.',
    terms: [['A', 'floor area of the ring'], ['r', 'ring radius, 2.275 m'], ['π', '3.14159']] },
  { id: 'arm', at: 'at arm wrestling', name: 'Arm Wrestling', short: 'Arm', emoji: '💪', metric: 'Arm force', law: 'Torque', formula: 'τ = F·r',
    blurb: 'One arm against one arm: pin the other hand to the table. A duel, so crowds send one champion.', duel: true,
    solo: "it's one arm against one arm, so numbers don't count",
    idea: "Each arm turns around its elbow. The locked hands push on each other with equal and opposite force (Newton's third law), so the arm that can push harder at the hand wins.",
    terms: [['τ', 'torque: the turning effort around the elbow'], ['F', 'force at the hand'], ['r', 'lever arm, elbow to hand']] },
  { id: 'lift', at: 'at the lift-off', name: 'Lift-Off', short: 'Lift', emoji: '🏋️', metric: 'Lift capacity', law: 'Square-cube', formula: 'F ∝ L², m ∝ L³',
    blurb: 'Can each side lift the other off the ground? Closest to lifting wins.',
    idea: 'Double an animal\'s size and its muscles get 4× stronger (cross-section), but it gets 8× heavier (volume). Small animals lift many times their weight; big ones barely lift their own.',
    terms: [['F', 'muscle force, grows with cross-section'], ['m', 'body mass, grows with volume'], ['L', 'body size (length)'], ['∝', '"grows in proportion to"']] },
  { id: 'truck', at: 'at the truck pull', name: 'Truck Pull', short: 'Truck', emoji: '🚚', metric: 'Pulling power', law: 'Power', formula: 'P = F·v',
    blurb: 'Both sides drag identical vehicles 20 m. Force gets it rolling; power keeps it moving.',
    idea: 'Breaking the vehicle loose takes force. Once it rolls, speed is power ÷ force, so the side that can keep up more watts gets there first.',
    terms: [['P', 'power, in watts'], ['F', 'pulling force'], ['v', 'speed of the vehicle']] },
  { id: 'charge', at: 'in a head-on charge', name: 'Head-On Charge', short: 'Charge', emoji: '💥', metric: 'Momentum', law: 'Momentum', formula: 'p = m·v',
    blurb: 'Both sides run at each other from 12 m apart and collide. Whoever brings more momentum pushes the whole pile back.',
    idea: 'In a collision momentum is conserved: everyone ends up in one pile, and the pile slides the way the bigger momentum was going. Nobody is hurt; losing means being shoved backward.',
    terms: [['p', 'momentum'], ['m', 'total mass of the side'], ['v', 'speed at impact (6 m run-up)']] },
  { id: 'sprint', at: 'over 100 m', name: '100 m Sprint', short: 'Sprint', emoji: '🏁', metric: 'Race time', law: 'Kinematics', formula: 'v = d / t',
    blurb: 'A one-on-one 100 m race. Acceleration and top speed decide it; a crowd is no faster than one runner.', duel: true,
    solo: 'a crowd runs no faster than its fastest member',
    idea: 'Speed builds from a standing start, limited by grip, and levels off at top speed: v(t) = vmax·(1 − e^(−t/τ)). Low-stamina sprinters fade late in the race.',
    terms: [['v', 'speed'], ['d', 'distance, 100 m'], ['t', 'time']] },
  { id: 'seesaw', at: 'on the giant seesaw', name: 'Giant Seesaw', short: 'Seesaw', emoji: '⚖️', metric: 'Torque', law: 'Lever', formula: 'τ = m·g·d',
    blurb: 'Each side climbs on one end of an 8 m seesaw. Weight × distance from the pivot tips it, and teamwork counts for nothing.',
    idea: 'Each side turns the board around the pivot. Sitting further out counts more, and gravity has no teamwork tax: every kilogram counts in full.',
    terms: [['τ', 'torque around the pivot'], ['m', 'mass on that end'], ['g', 'gravity, 9.81 m/s²'], ['d', 'distance from the pivot']] },
  { id: 'wall', at: 'at the wall run', name: 'Wall Run', short: 'Wall', emoji: '🧗', metric: 'Height', law: 'Energy', formula: 'h = v²/2g', duel: true,
    blurb: 'Sprint at a 4.2 m curved wall, run up it and grab the top. Speed becomes height; then hands or claws have to hold on. One-on-one.',
    solo: 'one climber goes up the wall at a time',
    idea: 'A run-up turns speed into height: ½·m·v² = m·g·h, so h = v²/2g and mass cancels out. Feet keep driving up the curve until it gets steeper than their grip allows (tan θ = μ); from there it is momentum alone. At the top, hands, claws or a trunk must catch the lip, and the arms must pull the body over.',
    terms: [['h', 'height the run-up buys'], ['v', 'speed at the foot of the wall (8 m run-up)'], ['g', 'gravity, 9.81 m/s²']] }
];
export const testById = Object.fromEntries(TESTS.map((t) => [t.id, t]));

export const VEHICLES = [
  { id: 'toycar', name: 'toy car', mass: 0.05 },
  { id: 'wagon', name: 'toy wagon', mass: 12 },
  { id: 'barrow', name: 'loaded wheelbarrow', mass: 90 },
  { id: 'golfcart', name: 'golf cart', mass: 450 },
  { id: 'car', name: 'family car', mass: 1400 },
  { id: 'pickup', name: 'pickup truck', mass: 2600 },
  { id: 'van', name: 'delivery truck', mass: 7500 },
  { id: 'bus', name: 'city bus', mass: 13000 },
  { id: 'semi', name: 'semi truck', mass: 36000 },
  { id: 'jet', name: 'jumbo jet', mass: 180000 }
];
const CRR = 0.015; // rolling resistance on asphalt
// a reindeer pulls Santa's sleigh: about 700 kg with Santa and a sack of presents (our estimate), runners sliding on snow
export const SLEIGH = { id: 'sleigh', name: "Santa's sleigh", mass: 700, crr: 0.05, snow: true };
const BREAKAWAY = 2.2; // getting a vehicle rolling takes more than keeping it rolling

// ---------------------------------------------------------------- core helpers
export function teamEff(e, n) {
  if (n <= 1) return 1;
  return Math.pow(n, -0.25 * (1 - e.team));
}
export function fatigue(e, t) {
  return e.stam + (1 - e.stam) * Math.exp(-t / 10);
}
export function footprint(e) {
  return e.len * e.wid * 1.25;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const totalMass = (s) => s.e.mass * s.n;

function gripLimited(e, factor) {
  const muscle = factor * e.mass * G;
  const grip = e.mu * e.mass * G;
  return { per: Math.min(muscle, grip), limiter: muscle <= grip ? 'muscle' : 'grip', muscle, grip };
}

/** Speed after running d metres from a standstill, on the sprint's curve v = vmax·(1 − e^(−t/τ)), τ = vmax / a0. */
export function runUp(e, d) {
  const top = e.spd, tau = top / Math.min(e.mu * G, 10), dist = (t) => top * (t - tau * (1 - Math.exp(-t / tau)));
  let lo = 0, hi = 60;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (dist(m) < d) lo = m; else hi = m; }
  return top * (1 - Math.exp(-lo / tau));
}

/** One attempt at the wall: how high the feet get, whether hands reach the lip, hold on and pull over, and when. */
export function wallClimb(e) {
  const R = WALL_H, top = (Math.PI / 2) * R;
  const tau = e.spd / Math.min(e.mu * G, 10), d = (t) => e.spd * (t - tau * (1 - Math.exp(-t / tau)));
  let lo = 0, hi = 120;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (d(m) < WALL_RUN) lo = m; else hi = m; }
  const tRun = lo, v0 = runUp(e, WALL_RUN);
  const theta = Math.atan(e.mu), drive = R * (1 - Math.cos(theta)); // feet drive up while the curve is shallower than their grip
  const coast = (WALL_KEEP * v0 * v0) / (2 * G);
  const kind = e.look && e.look.type;
  const reach = e.limb === 'trunk' ? e.h + e.armLen : kind === 'human' ? e.h * 1.25 : kind === 'ape' ? e.h * 1.35 : e.legs === 4 ? e.len * 0.9 : e.h * 1.1;
  const grab = e.limb === 'hand' || e.limb === 'trunk' || !!e.hook;
  const strong = 2 * e.armF >= 0.5 * e.mass * G; // hanging from the lip: two arms hold half the weight (the feet push on the wall)
  if (e.cling) {
    const time = (WALL_RUN + top) / e.spd;
    return { v0: e.spd, drive: R, coast: 0, feet: R, reach, hands: R, grab: true, strong: true, cling: true, made: true, tRun: WALL_RUN / e.spd, tUp: top / e.spd, time, end: time, why: null, spd: e.spd, tau: 1e-6 };
  }
  const feet = Math.min(R, drive + coast), hands = Math.min(R, feet + reach);
  const made = hands >= R - 1e-9 && grab && strong;
  const sUp = R * Math.acos(clamp(1 - feet / R, -1, 1)), tUp = sUp / Math.max(0.05, 0.75 * v0);
  const why = made ? null : hands < R - 1e-9 ? 'short' : !grab ? 'nogrip' : 'weak';
  const time = tRun + tUp + (made ? 0.9 : 0);
  const end = made ? time : tRun + tUp + (why === 'short' ? 0 : 0.6) + tUp * 0.8 + 0.5; // slide back down, land
  return { v0, drive, coast, feet, reach, hands, grab, strong, made, tRun, tUp, sUp, time: made ? time : null, end, why, spd: e.spd, tau };
}
/** Where a climber is at time t: s = metres along the course (negative on the run-up, 0 at the foot of the wall), ph = phase. */
export function wallAt(m, t) {
  const R = WALL_H;
  if (t < m.tRun) return { s: m.spd * (t - m.tau * (1 - Math.exp(-t / m.tau))) - WALL_RUN, ph: 0 };
  const u = t - m.tRun;
  const sTop = m.cling ? (Math.PI / 2) * R : m.sUp;
  if (u < m.tUp) { const f = u / m.tUp; return { s: sTop * (m.cling ? f : 1 - (1 - f) * (1 - f)), ph: 1 }; }
  const w = u - m.tUp;
  if (m.made) return { s: sTop, ph: w < (m.cling ? 0.2 : 0.9) ? 2 : 3 };
  const hang = m.why === 'short' ? 0 : 0.6, slide = m.tUp * 0.8;
  if (w < hang) return { s: m.sUp, ph: 2 };
  if (w < hang + slide) { const f = (w - hang) / slide; return { s: m.sUp * (1 - f * f), ph: 4 }; }
  return { s: 0, ph: 5 };
}

function decide(mA, mB, tol = 0.002) {
  if (!(mA > 0) && !(mB > 0)) return { winner: 'draw', margin: 1 };
  const hi = Math.max(mA, mB), lo = Math.min(mA, mB);
  if (Math.abs(mA - mB) / hi < tol) return { winner: 'draw', margin: 1 };
  return { winner: mA > mB ? 'A' : 'B', margin: lo > 0 ? hi / lo : Infinity };
}

// ---------------------------------------------------------------- tests
const SOLVERS = {
  tug(A, B, opts) {
    const side = (s) => {
      const g = gripLimited(s.e, s.e.pull);
      const eff = teamEff(s.e, s.n);
      return { ...g, eff, engaged: s.n, force: g.per * s.n * eff, mass: totalMass(s) };
    };
    const a = side(A), b = side(B);
    const M = a.mass + b.mass;
    const dt = opts.dt;
    let x = 0, v = 0, t = 0;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let i = 0;
    while (t < 40 && Math.abs(x) < TUG_WIN) {
      let fA = a.force * fatigue(A.e, t), fB = b.force * fatigue(B.e, t);
      if (v > 0.03) fB *= 0.82; // losing side's feet slide: kinetic friction < static
      if (v < -0.03) fA *= 0.82;
      const acc = (fA - fB) / M - 0.6 * v;
      v += acc * dt;
      const vMax = Math.max(0.04, 0.35 * (v > 0 ? A.e.spd : B.e.spd));
      v = clamp(v, -vMax, vMax);
      x += v * dt;
      t += dt;
      if (frames && i++ % every === 0) frames.push({ t, x: x / TUG_WIN, fA, fB });
    }
    let { winner, margin } = decide(a.force, b.force);
    if (Math.abs(x) >= TUG_WIN) winner = x > 0 ? 'A' : 'B';
    else if (winner !== 'draw' && Math.abs(x) > 0.01) winner = x > 0 ? 'A' : 'B';
    if (frames) frames.push({ t, x: clamp(x / TUG_WIN, -1, 1), fA: a.force * fatigue(A.e, t), fB: b.force * fatigue(B.e, t) });
    return { A: a, B: b, winner, margin, time: t, frames, metricA: a.force, metricB: b.force };
  },

  sumo(A, B, opts) {
    const side = (s) => {
      const fp = footprint(s.e);
      const cap = Math.max(1, Math.floor(RING_HALF / fp));
      const engaged = Math.min(s.n, cap);
      const g = gripLimited(s.e, s.e.push);
      const eff = teamEff(s.e, engaged);
      const v = Math.min(s.e.spd, Math.sqrt(2 * Math.min(s.e.mu * G, 8) * 1.5));
      return { ...g, eff, engaged, cap, fp, oversize: fp > RING_HALF, force: g.per * engaged * eff,
        mass: engaged * s.e.mass, speed: v, momentum: engaged * s.e.mass * v * eff };
    };
    const a = side(A), b = side(B);
    const M = a.mass + b.mass;
    const dt = opts.dt;
    let v = (a.momentum - b.momentum) / M * 0.5, x = 0, t = 0;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let i = 0;
    while (t < 40 && Math.abs(x) < SUMO_WIN) {
      let fA = a.force * fatigue(A.e, t), fB = b.force * fatigue(B.e, t);
      if (v > 0.1) fB *= 0.85; // a clear shove: the feet slide (kinetic friction); a nudge at the charge, they re-plant
      if (v < -0.1) fA *= 0.85;
      v += ((fA - fB) / M - 1.2 * v) * dt;
      v = clamp(v, -3, 3);
      x += v * dt;
      t += dt;
      if (frames && i++ % every === 0) frames.push({ t, x: x / SUMO_WIN, fA, fB });
    }
    let { winner, margin } = decide(a.force + a.momentum * 0.5, b.force + b.momentum * 0.5);
    if (Math.abs(x) >= SUMO_WIN) winner = x > 0 ? 'A' : 'B';
    else if (winner !== 'draw' && Math.abs(x) > 0.01) winner = x > 0 ? 'A' : 'B';
    if (frames) frames.push({ t, x: clamp(x / SUMO_WIN, -1, 1), fA: a.force, fB: b.force });
    return { A: a, B: b, winner, margin, time: t, frames, metricA: a.force, metricB: b.force };
  },

  arm(A, B, opts) {
    const side = (s) => {
      const grip = LIMB_GRIP[s.e.limb] || 1;
      return { dq: null, engaged: 1, cap: 1, eff: 1, grip, per: s.e.armF * grip, force: s.e.armF * grip };
    };
    const a = side(A), b = side(B);
    const dt = opts.dt;
    let th = 0, w = 0, t = 0;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let i = 0;
    while (t < 25 && Math.abs(th) < 1) {
      const fA = a.force * fatigue(A.e, t), fB = b.force * fatigue(B.e, t);
      const r = (fA - fB) / (fA + fB);
      w += (2.2 * r - 3 * w) * dt * 3;
      th += w * dt;
      t += dt;
      if (frames && i++ % every === 0) frames.push({ t, x: clamp(th, -1, 1), fA, fB });
    }
    let { winner, margin } = decide(a.force, b.force, 0.001);
    if (Math.abs(th) >= 1) winner = th > 0 ? 'A' : 'B';
    if (frames) frames.push({ t, x: clamp(th, -1, 1), fA: a.force, fB: b.force });
    return { A: a, B: b, winner, margin, time: t, frames, metricA: a.force, metricB: b.force };
  },

  lift(A, B) {
    const side = (s, load) => {
      const area = Math.max(0.2, load.n * footprint(load.e));
      const around = Math.floor((4 * Math.sqrt(area)) / Math.max(s.e.wid, 0.003));
      const under = s.e.h <= 0.35 ? Math.floor(area / footprint(s.e)) : 0;
      const cap = Math.max(1, around + under);
      const engaged = Math.min(s.n, cap);
      const eff = teamEff(s.e, engaged);
      const capacity = s.e.lift * s.e.mass * engaged * eff; // kg it can raise
      const loadMass = totalMass(load);
      return { engaged, cap, eff, capacity, loadMass, score: capacity / loadMass, under: under > 0 };
    };
    const a = side(A, B), b = side(B, A);
    const { winner, margin } = decide(a.score, b.score);
    return { A: a, B: b, winner, margin, time: 4, frames: null, metricA: a.score, metricB: b.score };
  },

  truck(A, B, opts) {
    const side = (s) => {
      const g = gripLimited(s.e, s.e.pull);
      const eff = teamEff(s.e, s.n);
      return { ...g, eff, engaged: s.n, force: g.per * s.n * eff, power: s.e.pw * s.e.mass * s.n * eff,
        vMax: Math.max(0.03, 0.45 * s.e.spd) };
    };
    const a = side(A), b = side(B);
    const strong = Math.max(a.force, b.force);
    let veh = VEHICLES[0];
    for (const v of VEHICLES) if (BREAKAWAY * CRR * v.mass * G <= 0.6 * strong) veh = v;
    if (A.e.sleigh || B.e.sleigh) veh = SLEIGH;
    const M = veh.mass, roll = (veh.crr || CRR) * M * G, stuck = BREAKAWAY * roll;
    const dt = opts.dt;
    const st = [{ d: 0, v: 0, done: null }, { d: 0, v: 0, done: null }];
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let t = 0, i = 0;
    const sides = [[a, A], [b, B]];
    while (t < 45) {
      sides.forEach(([s, S], k) => {
        const z = st[k];
        if (z.done !== null) return;
        const F = Math.min(s.force * fatigue(S.e, t), s.power / Math.max(z.v, 0.05));
        if (z.v <= 0 && F < stuck) return;
        z.v += ((F - roll) / M) * dt;
        z.v = clamp(z.v, 0, s.vMax);
        z.d += z.v * dt;
        if (z.d >= TRUCK_COURSE) { z.d = TRUCK_COURSE; z.done = t; }
      });
      t += dt;
      if (frames && i++ % every === 0) frames.push({ t, dA: st[0].d / TRUCK_COURSE, dB: st[1].d / TRUCK_COURSE });
      const finished = st.filter((z) => z.done !== null).length;
      if (finished === 2) break;
      if (finished === 1 && opts.quick) break;
      if (finished === 1 && t > Math.min(st[0].done ?? 99, st[1].done ?? 99) + 1.2) break;
      if (t > 3 && st[0].v === 0 && st[1].v === 0 && finished === 0) break; // nobody can move it
    }
    a.dist = st[0].d; a.time = st[0].done; b.dist = st[1].d; b.time = st[1].done;
    a.moved = a.force >= stuck; b.moved = b.force >= stuck;
    let winner, margin;
    if (a.time !== null && b.time !== null) ({ winner, margin } = decide(1 / a.time, 1 / b.time));
    else if (a.time !== null) { winner = 'A'; margin = b.dist > 0 ? TRUCK_COURSE / b.dist : Infinity; }
    else if (b.time !== null) { winner = 'B'; margin = a.dist > 0 ? TRUCK_COURSE / a.dist : Infinity; }
    else ({ winner, margin } = decide(a.dist, b.dist, 0.01));
    if (frames) frames.push({ t, dA: st[0].d / TRUCK_COURSE, dB: st[1].d / TRUCK_COURSE });
    return { A: a, B: b, winner, margin, time: t, frames, vehicle: veh, stuck, roll, metricA: a.force, metricB: b.force };
  },

  sprint(A, B, opts) {
    // v(t) = vmax·(1 − e^(−t/τ)), τ = vmax / a0; speed fades after ~8 s for low-stamina sprinters
    const side = (s) => {
      const acc = Math.min(s.e.mu * G, 10);
      return { acc, top: s.e.spd, tau: s.e.spd / acc, engaged: s.n, d: 0, v: 0, time: null, endV: 0 };
    };
    const a = side(A), b = side(B);
    const dt = opts.dt;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let t = 0, i = 0;
    const fade = (e, tt) => e.stam + (1 - e.stam) * Math.exp(-Math.max(0, tt - (e.burst || 8)) / (e.burst ? 3 * e.burst : 25));
    while (t < 60) {
      t += dt;
      for (const [m, S] of [[a, A], [b, B]]) {
        if (m.time !== null) continue;
        m.v = m.top * (1 - Math.exp(-t / m.tau)) * fade(S.e, t);
        m.d += m.v * dt;
        if (m.d >= SPRINT) { m.time = t - (m.d - SPRINT) / Math.max(m.v, 1e-6); m.d = SPRINT; m.endV = m.v; }
      }
      if (frames && i++ % every === 0) frames.push({ t, dA: a.d / SPRINT, dB: b.d / SPRINT });
      const done = (a.time !== null) + (b.time !== null);
      if (done === 2) break;
      if (done === 1 && (opts.quick || t > Math.min(a.time ?? 99, b.time ?? 99) + 1.5)) break;
    }
    if (a.time === null) a.endV = a.v;
    if (b.time === null) b.endV = b.v;
    let winner, margin;
    if (a.time !== null && b.time !== null) ({ winner, margin } = decide(1 / a.time, 1 / b.time, 0.001));
    else if (a.time !== null || b.time !== null) {
      winner = a.time !== null ? 'A' : 'B';
      const w = winner === 'A' ? a : b, l = winner === 'A' ? b : a;
      // estimated finish of the slower side at its current pace
      margin = (w.time + (SPRINT - l.d) / Math.max(l.v, 1e-3)) / w.time;
    } else ({ winner, margin } = decide(a.d, b.d, 0.001));
    if (frames) frames.push({ t, dA: a.d / SPRINT, dB: b.d / SPRINT });
    return { A: a, B: b, winner, margin, time: t, frames, metricA: a.time, metricB: b.time };
  },

  wall(A, B, opts) {
    const R = WALL_H, side = (s) => wallClimb(s.e);
    const a = side(A), b = side(B);
    let winner, margin;
    if (a.made && b.made) ({ winner, margin } = decide(1 / a.time, 1 / b.time, 0.001));
    else if (a.made || b.made) { winner = a.made ? 'A' : 'B'; margin = R / Math.max(0.05, (a.made ? b : a).feet); }
    else ({ winner, margin } = decide(a.feet, b.feet, 0.002));
    const time = Math.max(a.end, b.end);
    let frames = null;
    if (opts.frames) {
      frames = [];
      for (let t = 0; t <= time + 1e-9; t += 1 / 30) { const x = wallAt(a, t), y = wallAt(b, t); frames.push({ t, sA: x.s, sB: y.s, phA: x.ph, phB: y.ph }); }
    }
    return { A: a, B: b, winner, margin, time, frames, metricA: a.made ? R : a.feet, metricB: b.made ? R : b.feet };
  },

  seesaw(A, B, opts) {
    // Every unit on the board adds m·g·d of torque. Crowds fill their end from the tip inward and may pile up,
    // so each extra rider sits closer to the pivot. Gravity has no teamwork tax.
    const side = (s) => {
      const e = s.e;
      const along = Math.max(e.len, e.h * 0.25); // board length one rider takes up
      const across = Math.max(1, Math.floor(SEE_W / Math.max(e.wid, 0.001)));
      const layers = clamp(Math.floor(SEE_PILE / (e.h * 0.55)), 1, 500);
      const rows = Math.max(1, Math.floor(SEE_ARM / along));
      const cap = rows * across * layers;
      const engaged = Math.min(s.n, cap);
      const perRow = across * layers;
      const used = Math.ceil(engaged / perRow);
      // centre of the filled rows, measured from the pivot; long bodies can't sit right at the tip
      const tip = Math.max(SEE_ARM * 0.5, SEE_ARM - along / 2);
      const d = used <= 1 ? tip : Math.max(along / 2, tip - ((used - 1) * along) / 2);
      const mass = engaged * e.mass;
      return { engaged, cap, rows, across, layers, along, d, mass, torque: mass * G * d, long: along / 2 > SEE_ARM * 0.5 };
    };
    const a = side(A), b = side(B);
    const I = a.mass * a.d * a.d + b.mass * b.d * b.d + 1e-9;
    const dt = opts.dt;
    let th = 0, w = 0, t = 0;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    let i = 0;
    const net = a.torque - b.torque;
    const { winner: w0, margin } = decide(a.torque, b.torque, 0.002);
    if (w0 !== 'draw') {
      while (t < 12 && Math.abs(th) < SEE_MAX) {
        w += (net / I - 1.5 * w) * dt;
        th += w * dt;
        t += dt;
        if (frames && i++ % every === 0) frames.push({ t, x: clamp(th / SEE_MAX, -1, 1) });
      }
    } else t = 3;
    const winner = w0;
    const hitV = Math.abs(w) * SEE_ARM; // how fast the end meets the ground, m/s
    if (frames) frames.push({ t, x: winner === 'A' ? 1 : winner === 'B' ? -1 : 0 });
    return { A: a, B: b, winner, margin, time: t, frames, hitV, metricA: a.torque, metricB: b.torque };
  },

  brawl(A, B, opts) {
    // Each fighter swings at r per second, lands a share p, and every landed hit does its best move's work
    // (E = F·d, or m·g·h for a throw), capped at what the target can take. Only `ring` attackers fit around one
    // target; the rest wait. Lanchester-style: damage pools down, fighters drop when their share is used up.
    const a = brawlSide(A, B), b = brawlSide(B, A);
    const dt = opts.dt;
    const frames = opts.frames ? [] : null;
    const every = Math.max(1, Math.round(1 / 30 / dt));
    const hp0A = A.n * a.hp, hp0B = B.n * b.hp;
    let hA = hp0A, hB = hp0B, t = 0, i = 0;
    const alive = (h, hp) => Math.max(0, Math.ceil(h / hp - 1e-9));
    const rate = (m, S, nMe, nOpp, tt) => { const c = Math.min(nMe, nOpp * m.ring); return c * teamEff(S.e, c) * m.dps * fatigue(S.e, tt); };
    const r0A = rate(a, A, A.n, B.n, 0), r0B = rate(b, B, B.n, A.n, 0);
    a.engaged = Math.min(A.n, B.n * a.ring); b.engaged = Math.min(B.n, A.n * b.ring);
    a.eff = teamEff(A.e, a.engaged); b.eff = teamEff(B.e, b.engaged);
    a.cap = B.n * a.ring; b.cap = A.n * b.ring;
    a.rate = r0A; b.rate = r0B;
    while (t < BRAWL_T && hA > 0 && hB > 0) {
      const nA = alive(hA, a.hp), nB = alive(hB, b.hp);
      const dA = rate(a, A, nA, nB, t), dB = rate(b, B, nB, nA, t);
      hB -= dA * dt; hA -= dB * dt; t += dt;
      if (frames && i++ % every === 0) frames.push({ t, hA: Math.max(0, hA) / hp0A, hB: Math.max(0, hB) / hp0B, nA: alive(Math.max(0, hA), a.hp), nB: alive(Math.max(0, hB), b.hp) });
    }
    a.left = alive(Math.max(0, hA), a.hp); b.left = alive(Math.max(0, hB), b.hp);
    a.health = Math.max(0, hA) / hp0A; b.health = Math.max(0, hB) / hp0B;
    let winner;
    if (hA <= 0 && hB <= 0) winner = 'draw';
    else if (hB <= 0) winner = 'A';
    else if (hA <= 0) winner = 'B';
    else winner = decide(1 - b.health, 1 - a.health, 0.002).winner; // time: the judges score who did more damage
    a.timeout = b.timeout = hA > 0 && hB > 0;
    // margin: how much longer the loser would need to finish the winner, at the opening rates
    const tA = hp0B / Math.max(r0A, 1e-12), tB = hp0A / Math.max(r0B, 1e-12);
    let margin = winner === 'A' ? tB / tA : winner === 'B' ? tA / tB : 1;
    if (winner !== 'draw' && !(margin > 1.001)) margin = 1 + (winner === 'A' ? a.health : b.health);
    if (frames) frames.push({ t, hA: a.health, hB: b.health, nA: a.left, nB: b.left });
    return { A: a, B: b, winner, margin, time: Math.max(t, 1.2), frames, metricA: r0A, metricB: r0B };
  },

  charge(A, B, opts) {
    const side = (s) => {
      const acc = Math.min(s.e.mu * G, 8);
      const speed = runUp(s.e, CHARGE_GAP * 0.5);
      const eff = teamEff(s.e, s.n);
      return { speed, acc, eff, engaged: s.n, mass: totalMass(s), momentum: totalMass(s) * speed * eff };
    };
    const a = side(A), b = side(B);
    const M = a.mass + b.mass;
    const vAfter = (a.momentum - b.momentum) / M;
    const slide = (vAfter * vAfter) / (2 * 0.6 * G);
    const { winner, margin } = decide(a.momentum, b.momentum);
    let frames = null, time = 0;
    if (opts.frames) {
      frames = [];
      let xA = -CHARGE_GAP / 2, xB = CHARGE_GAP / 2, vA = 0, vB = 0, t = 0, hit = null, v = 0, x = 0;
      const dt = 1 / 120;
      let i = 0;
      while (t < 12) {
        if (hit === null) {
          vA = Math.min(a.speed, vA + a.acc * dt); vB = Math.min(b.speed, vB + b.acc * dt);
          xA += vA * dt; xB -= vB * dt;
          if (xA >= xB) { hit = t; x = (xA + xB) / 2; v = vAfter; xA = xB = x; }
        } else {
          const dec = 0.6 * G * dt;
          v = Math.abs(v) <= dec ? 0 : v - Math.sign(v) * dec;
          x += v * dt; xA = xB = x;
          if (v === 0 && t > hit + 0.4) break;
        }
        t += dt;
        if (i++ % 4 === 0) frames.push({ t, xA: xA / (CHARGE_GAP / 2), xB: xB / (CHARGE_GAP / 2), hit: hit !== null });
      }
      frames.push({ t, xA: xA / (CHARGE_GAP / 2), xB: xB / (CHARGE_GAP / 2), hit: true });
      time = t;
      return { A: a, B: b, winner, margin, time, frames, vAfter, slide, impactAt: hit, metricA: a.momentum, metricB: b.momentum };
    }
    return { A: a, B: b, winner, margin, time, frames, vAfter, slide, metricA: a.momentum, metricB: b.momentum };
  }
};

const LIMB_GRIP = { hand: 1, paw: 0.6, trunk: 0.8 };
/** Why a contestant can't enter a test at all (null if it can). Shown instead of a forfeit win. */
export function dqReason(t, e) {
  return t === 'arm' ? armDQ(e) : null;
}

// ---------------------------------------------------------------- brawl moves
const STRIKE = { hand: 'punch', paw: 'paw swipe', trunk: 'trunk swat' };
function kickName(e) {
  if (e.move) return e.move;
  const k = e.look && e.look.type;
  if (k === 'insect' || k === 'rex') return 'bite';
  if (k === 'ape') return 'body slam';
  if (e.legs === 4) return e.limb === 'paw' ? 'pounce' : e.limb === 'hoof' ? 'kick' : 'stomp';
  return 'kick';
}
// pressure, P = F/A: claws, teeth, horns and tusks put the force on a tiny area (more damage); plate armour and thick hide spread it out
export const sharpness = (e) => e.sharp || (e.limb === 'paw' || ['ape', 'rex', 'roo'].includes(e.look && e.look.type) ? 1.5 : 1);
export const armour = (e) => e.hide || (e.look && e.look.gear && e.look.gear.includes('plate') ? 0.5 : 1);
/** The best move one body has against another: strike (arms), kick (legs) or throw (grab + gravity). */
export function brawlMoves(e, o) {
  const hpO = toughness(o);
  // a big body's stomp or swipe can catch several small ones at once
  const splash = clamp(Math.floor(e.wid / Math.max(o.wid, 1e-4)), 1, 12);
  const ring = Math.max(1, Math.floor((2 * (o.len + o.wid) + Math.PI * e.wid) / Math.max(e.wid, 1e-4)));
  const moves = [];
  if (STRIKE[e.limb]) moves.push({ id: 'strike', name: STRIKE[e.limb], F: e.armF, d: e.armLen * 0.6 });
  moves.push({ id: 'kick', name: kickName(e), F: e.push * e.mass * G, d: e.h * 0.3 });
  if (STRIKE[e.limb]) {
    // to throw, the grabbers together must out-push the target's grip on the ground (F ≥ μ·m·g)
    const F = gripLimited(e, e.push).per, hold = o.mu * o.mass * G, k = Math.max(1, Math.ceil(hold / F));
    if (k <= Math.min(ring, 50)) moves.push({ id: 'throw', name: 'throw', F, d: o.h * 0.5, k, hold, fall: o.mass * G * o.h * 0.5 });
  }
  // a throw takes about two swings' time; per swing it is worth half its energy
  for (const m of moves) { m.E = m.id === 'throw' ? m.fall / m.k : m.F * m.d; m.hit = Math.min(m.E * (m.id === 'throw' ? 1 : sharpness(e)) * armour(o), hpO * splash); m.per = m.id === 'throw' ? m.hit / 2 : m.hit; }
  moves.sort((x, y) => y.per - x.per);
  // fighters mix in every move worth at least half their best
  const combo = moves.filter((m) => m.per >= moves[0].per * 0.5);
  return { moves, best: moves[0], combo, perSwing: combo.reduce((t, m) => t + m.per, 0) / combo.length, ring, splash, hpO };
}
function brawlSide(S, O) {
  const e = S.e, o = O.e, mv = brawlMoves(e, o);
  const swings = clamp(1.5 * Math.sqrt(1.75 / Math.max(e.h, 0.05)), 0.5, 6);
  // the quicker, better-trained side lands more and dodges more
  const land = clamp((0.3 * e.spd * (e.skill || 1)) / (o.spd * (o.skill || 1)), 0.1, 0.7);
  return { ...mv, hp: toughness(e), mass: totalMass(S), swings, land, dps: swings * land * mv.perSwing };
}
export function armDQ(e) {
  switch (e.limb) {
    case 'hand': case 'paw': case 'trunk': return null;
    case 'wing': return "Wings aren't arms.";
    case 'hoof': return "Hooves can't grip a hand.";
    case 'stump': return "Its legs can't reach the table, let alone grip.";
    case 'flipper': return 'Flippers are great for swimming and useless for gripping.';
    case 'tiny': return `Its arms could curl about ${Math.round(e.armF / G)} kg, but they're far too short to reach the table.`;
    default: return 'No arms, no hands.';
  }
}

// ---------------------------------------------------------------- public API
function run(testId, A, B, opts) {
  const solver = SOLVERS[testId];
  if (!solver) throw new Error('Unknown test ' + testId);
  if (testById[testId].duel) { A = { ...A, n: 1 }; B = { ...B, n: 1 }; } // duels: each side sends one champion
  const da = dqReason(testId, A.e), db = dqReason(testId, B.e);
  if (da || db) {
    const winner = da && db ? 'none' : da ? 'B' : 'A';
    const z = (dq) => ({ dq, engaged: 0, force: 0, mass: 0, cap: 0 });
    const frames = opts.frames ? [{ t: 0, x: 0 }, { t: 1.5, x: winner === 'A' ? 1 : winner === 'B' ? -1 : 0 }] : null;
    return { test: testId, sides: { A, B }, A: z(da), B: z(db), winner, margin: Infinity, time: 1.5, frames, dq: true, metricA: 0, metricB: 0 };
  }
  const r = solver(A, B, opts);
  return { test: testId, sides: { A, B }, ...r };
}

export function resolve(testId, A, B) {
  return run(testId, A, B, { dt: 1 / 30, frames: false, quick: true });
}

export function simulate(testId, A, B) {
  return run(testId, A, B, { dt: 1 / 120, frames: true });
}

export function scorecard(A, B) {
  return TESTS.map((t) => resolve(t.id, A, B));
}

const MAX_N = 1e9;
/** Smallest count of `e` that beats nOpp × opp in the test. Returns { n } or { n: null, reason }. */
export function tippingPoint(testId, e, opp, nOpp) {
  const wins = (n) => resolve(testId, { e, n }, { e: opp, n: nOpp }).winner === 'A';
  const dq = dqReason(testId, e) || dqReason(testId, opp);
  if (dq) return { n: null, reason: 'dq', note: dq };
  if (wins(1)) return { n: 1 };
  if (testById[testId].duel) return { n: null, reason: 'solo' };
  if (!wins(MAX_N)) {
    const r = resolve(testId, { e, n: MAX_N }, { e: opp, n: nOpp });
    const cap = r.A.cap;
    return { n: null, reason: cap && cap < MAX_N ? 'space' : 'never', cap };
  }
  let lo = 1, hi = MAX_N;
  while (hi - lo > 1) {
    const mid = hi / lo > 4 ? Math.round(Math.sqrt(lo * hi)) : Math.floor((lo + hi) / 2);
    if (wins(mid)) hi = mid; else lo = mid;
  }
  return { n: hi };
}

// ---------------------------------------------------------------- formatting
export function fmtInt(n) {
  if (n >= 1e9) return +(n / 1e9).toFixed(n % 1e9 ? 1 : 0) + ' billion';
  if (n >= 1e6) return +(n / 1e6).toFixed(n % 1e6 ? 1 : 0) + ' million';
  return Math.round(n).toLocaleString('en-US');
}
export function fmtCount(n) {
  if (n >= 1e9) return +(n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return +(n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return +(n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
  return Math.round(n).toLocaleString('en-US');
}
/** Lower-case a name inside a sentence ("Gorilla" -> "gorilla"), keeping acronyms and "T. rex". */
const PROPER = new Set(['African', 'Bengal', 'Roman', 'Tyrannosaurus']);
export const low = (t) => t.replace(/\b[A-Z][a-z]+\b/g, (w) => (PROPER.has(w) ? w : w.toLowerCase()));
export function sideTitle(s) {
  return s.n === 1 ? `1 ${s.e.short}` : `${fmtInt(s.n)} ${s.e.plural}`;
}

// for explain.js (loaded lazily: the words behind a result are not needed on first paint)
export { byId, ROSTER, RING_R, RING_HALF, CHARGE_GAP, SPRINT, SEE_ARM, BRAWL_K, BRAWL_T, WALL_H, WALL_RUN, WALL_KEEP, gripLimited, SOLVERS, LIMB_GRIP };

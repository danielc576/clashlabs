/*
 * The words behind a result: explain() (verdict, reasons and stats, every sentence with a number from the
 * model), commentary, tipping-point sentences and worked formulas. Split from physics.js so the first visit
 * stays small: the app imports it when the first fight starts. scripts/build.mjs uses it for the static pages.
 */
import { G, RING_R, RING_HALF, CHARGE_GAP, SPRINT, SEE_ARM, BRAWL_T, testById, footprint, gripLimited, LIMB_GRIP, dqReason, armDQ, resolve, fmtInt, low, brawlMoves, toughness, sharpness, armour, runUp, wallClimb, WALL_H, WALL_RUN, WALL_KEEP } from './physics.js';

function sig(v, d = 2) {
  if (v === 0) return '0';
  const p = Math.max(0, d - 1 - Math.floor(Math.log10(Math.abs(v))));
  return (+v.toFixed(Math.min(p, 6))).toLocaleString('en-US', { maximumFractionDigits: 6 });
}
export function fmtForce(N) {
  if (N >= 1e6) return sig(N / 1e6, 3) + ' MN';
  if (N >= 1e4) return sig(N / 1e3, 3) + ' kN';
  if (N >= 100) return Math.round(N).toLocaleString('en-US') + ' N';
  return sig(N, 2) + ' N';
}
export function fmtMass(kg) {
  if (kg >= 1000) return sig(kg / 1000, 3) + ' t';
  if (kg >= 10) return Math.round(kg).toLocaleString('en-US') + ' kg';
  if (kg >= 1) return sig(kg, 2) + ' kg';
  if (kg >= 0.001) return sig(kg * 1000, 2) + ' g';
  return sig(kg * 1e6, 2) + ' mg';
}
export function fmtLb(kg) {
  const lb = kg * 2.20462;
  if (lb >= 2000) return sig(lb / 2000, 3) + ' tons';
  if (lb >= 10) return Math.round(lb).toLocaleString('en-US') + ' lb';
  if (lb >= 0.1) return sig(lb, 2) + ' lb';
  return sig(lb * 16, 2) + ' oz';
}
const fmtMom = (p) => (p >= 1e4 ? sig(p / 1000, 3) + 'k' : sig(p, 2)) + ' kg·m/s';
const fmtPct = (f) => Math.round(f * 100) + '%';
const kmh = (ms) => Math.round(ms * 3.6) + ' km/h';
function fmtRatio(r) {
  if (!isFinite(r)) return 'all the way';
  if (r >= 100) return Math.round(r).toLocaleString('en-US') + '×';
  return sig(r, r >= 10 ? 2 : 2) + '×';
}
const fmtTorque = (Nm) => (Nm >= 1e6 ? sig(Nm / 1e6, 3) + ' MN·m' : Nm >= 1e4 ? sig(Nm / 1e3, 3) + ' kN·m' : Nm >= 10 ? Math.round(Nm).toLocaleString('en-US') + ' N·m' : sig(Nm, 2) + ' N·m');
const fmtSec = (s) => (s >= 100 ? Math.round(s) + ' s' : s.toFixed(s >= 10 ? 1 : 2) + ' s');
const fmtM = (m) => (m >= 10 ? Math.round(m) : sig(m, 2)) + ' m';
// tiny numbers (an ant's bite) get SI prefixes instead of a row of zeros
const unit = (v, u) => (v >= 1e4 ? sig(v / 1000, 3) + ' k' + u : v >= 0.1 || v === 0 ? sig(v, 2) + ' ' + u : v >= 1e-4 ? sig(v * 1000, 2) + ' m' + u : sig(v * 1e6, 2) + ' µ' + u);
const fmtW = (w) => unit(w, 'W');
const fmtJ = (j) => unit(j, 'J');

/** The test's formula worked through with one body's numbers, e.g. "F ≤ 0.7 × 80 kg × 9.81 m/s² = 549 N". */
export function worked(testId, e) {
  const m = e.mass, k = fmtMass(m);
  switch (testId) {
    case 'tug': { const g = gripLimited(e, e.pull); return `F ≤ ${sig(e.mu, 2)} × ${k} × 9.81 m/s² = ${fmtForce(g.grip)}${g.limiter === 'muscle' ? `, but its muscles give out first, at ${fmtForce(g.muscle)}` : ''}`; }
    case 'sumo': { const cap = Math.max(1, Math.floor(RING_HALF / footprint(e))); return `A = π × (${RING_R} m)² = ${sig(RING_HALF * 2, 3)} m², so half the ring holds ${fmtInt(cap)} ${low(cap === 1 ? e.short : e.plural)}`; }
    case 'arm': { if (armDQ(e)) return armDQ(e); const F = e.armF * (LIMB_GRIP[e.limb] || 1), r = e.armLen * 0.5; return `τ = ${fmtForce(F)} × ${sig(r, 2)} m = ${fmtTorque(F * r)} at the ${e.limb === 'trunk' ? 'trunk' : 'elbow'}`; }
    case 'lift': return `it can raise ${fmtRatio(e.lift)} its weight: ${sig(e.lift, 2)} × ${k} = ${fmtMass(e.lift * m)}`;
    case 'truck': return `P = ${sig(e.pw, 2)} W/kg × ${k} = ${fmtW(e.pw * m)} it can keep up`;
    case 'charge': { const v = runUp(e, CHARGE_GAP * 0.5); return `p = ${k} × ${sig(v, 2)} m/s = ${fmtMom(m * v)}`; }
    case 'sprint': { const t = resolve('sprint', { e, n: 1 }, { e, n: 1 }).A.time; return `top speed ${sig(e.spd, 3)} m/s (${kmh(e.spd)}), so 100 m takes ${fmtSec(t || SPRINT / e.spd)}`; }
    case 'seesaw': { const d = Math.max(SEE_ARM * 0.5, SEE_ARM - Math.max(e.len, e.h * 0.25) / 2); return `τ = ${k} × 9.81 m/s² × ${sig(d, 2)} m = ${fmtTorque(m * G * d)}`; }
    case 'wall': { const m = wallClimb(e); return m.cling ? `sticky feet: it walks straight up the ${WALL_H} m wall at ${sig(e.spd, 2)} m/s` : `${sig(m.v0, 2)} m/s after ${WALL_RUN} m: ${Math.round(WALL_KEEP * 100)}% × v²/2g = ${fmtM(m.coast)}, plus ${fmtM(m.drive)} driven up the curve, puts its feet at ${fmtM(m.feet)}`; }
    case 'brawl': { const b = brawlMoves(e, e).moves.find((x) => x.id !== 'throw'); return `its ${b.name}: E = ${fmtForce(b.F)} × ${sig(b.d, 2)} m = ${fmtJ(b.F * b.d)}, and it goes down after about ${fmtJ(toughness(e))} of hits`; }
  }
  return '';
}

// ---------------------------------------------------------------- language
export function who(s, cap = false) {
  const t = s.n === 1 ? `the ${low(s.e.short)}` : `${fmtInt(s.n)} ${low(s.e.plural)}`;
  return cap ? t[0].toUpperCase() + t.slice(1) : t;
}
const each = (s, cap = true) => {
  const t = s.n === 1 ? `the ${low(s.e.short)}` : `each ${low(s.e.short).replace(/^(Average|Pro|Olympic|average|pro|olympic) /, '')}`;
  return cap ? t[0].toUpperCase() + t.slice(1) : t;
};
const verb = (s, base) => (s.n === 1 ? (/(sh|ch|s|x)$/.test(base) ? base + 'es' : base + 's') : base);

const QUIPS = {
  chicken: 'The chickens have no plan. None.',
  toddler: 'Several toddlers have sat down for a snack.',
  cat: 'Three cats have wandered off to sit in a box.',
  gymbro: 'One gym bro is filming this for his story.',
  penguin: 'The penguins move in perfect sync.',
  ant: 'The ants form an orderly line. Of course they do.',
  trex: 'The T. rex is thinking hard about its arms.',
  goose: 'The geese are honking at the referee.',
  capybara: 'The capybara seems completely at peace.',
  ostrich: 'The ostriches are already running. Somewhere.',
  kid: 'One kid is yelling "THIS IS SO COOL".',
  sumo: 'The sumo wrestlers are grounded and focused.',
  wolf: 'The wolves work like a pack. Because they are one.',
  gorilla: 'The gorilla looks unimpressed.',
  elephant: 'The elephant hardly seems to notice.',
  cheetah: 'The cheetah is checking its watch.',
  panda: 'The panda brought a snack.',
  lineman: 'The linemen fire off the line in perfect sync.',
  strongman: 'The strongman is roaring. Of course he is.',
  grandma: 'The grandmas have done this before. Many times.',
  viking: 'The vikings are singing. Loudly.',
  knight: 'The knights are clanking in perfect rhythm.',
  ninja: 'Nobody saw the ninja move. Classic.',
  gladiator: 'The gladiators salute the crowd mid-effort.',
  firefighter: 'The firefighters train for exactly this.',
  dog: 'The dogs think this is a game. They love games.',
  kangaroo: 'The kangaroo has its boxing face on.',
  horse: 'The horse is calm. Suspiciously calm.',
  bull: 'The bull lowers its head. Here it comes.',
  rhino: 'The rhino did not ask to be here.',
  hippo: 'The hippo yawns. That is a threat.'
};

/** Lines for the animation's caption track, keyed by phase. */
export function commentary(res) {
  const { A, B } = res.sides;
  const w = res.winner === 'A' ? A : res.winner === 'B' ? B : null;
  const l = res.winner === 'A' ? B : res.winner === 'B' ? A : null;
  const quip = QUIPS[A.e.id] && A.n > 1 ? QUIPS[A.e.id] : QUIPS[B.e.id] && B.n > 1 ? QUIPS[B.e.id] : QUIPS[A.e.id] || QUIPS[B.e.id] || '';
  const start = { tug: 'Grab the rope... PULL!', sumo: 'Hakkeyoi! Charge!', arm: 'Ready... GO!', lift: 'Both sides, lift!', truck: 'Harnesses on... HAUL!', charge: 'Ready... CHARGE!', sprint: 'On your marks... GO!', seesaw: 'Everybody on... let go!', brawl: 'Gloves up... FIGHT!', wall: 'On your marks... RUN!' }[res.test];
  let mid;
  if (res.dq) mid = 'The referee is checking the rulebook...';
  else if (res.winner === 'draw') mid = 'Neither side gives an inch!';
  else if (res.margin > 5) mid = quip || 'This is not close.';
  else if (res.margin > 1.3) mid = quip || `${who(w, true)} ${w.n === 1 ? 'is' : 'are'} taking control.`;
  else mid = 'It is SO close!';
  // the last third of the action: the finish is coming
  let late;
  if (res.dq) late = 'The referee is making the call...';
  else if (res.winner === 'draw') late = 'Still dead level...';
  else if (res.margin > 5) late = 'Somebody stop this!';
  else if (res.margin > 1.3) late = 'Can they hold on?';
  else late = 'Down to the wire!';
  let end;
  if (res.winner === 'none') end = 'Double disqualification. Nobody wins.';
  else if (res.winner === 'draw') end = "It's a dead heat!";
  else if (res.dq) end = `${who(l, true)}: disqualified! ${who(w, true)} ${verb(w, 'win')} by forfeit.`;
  else end = `${who(w, true)} ${verb(w, 'win')}!`;
  return { start, mid, late, end };
}

/** Plain-language lab report. Every sentence carries a number from the model. */
export function explain(res) {
  const { A, B } = res.sides;
  const r = res;
  const W = r.winner === 'A' ? A : r.winner === 'B' ? B : null;
  const L = r.winner === 'A' ? B : r.winner === 'B' ? A : null;
  const wM = r.winner === 'A' ? r.A : r.B;
  const lM = r.winner === 'A' ? r.B : r.A;
  const why = [];
  const stats = [];
  let headline, verdict;

  if (r.winner === 'draw') headline = 'DEAD HEAT';
  else if (r.winner === 'none') headline = 'NO CONTEST';
  else headline = `${W.n === 1 ? W.e.short : W.e.plural} ${W.n === 1 ? 'WINS' : 'WIN'}`.toUpperCase();

  const teamLine = (s, m) => {
    if (m.engaged <= 1) return;
    const tone = s.e.team >= 0.85 ? ', which is elite teamwork' : s.e.team <= 0.15 ? '. They barely coordinate' : '';
    why.push(`Teamwork tax: ${fmtInt(m.engaged)} ${low(s.e.plural)} each give only ${fmtPct(m.eff)} of their solo effort${tone} (the Ringelmann effect).`);
  };
  const gripLine = (s, m, factorName) => {
    if (m.limiter === 'grip') {
      why.push(`${each(s)} is limited by grip, not muscle: ${fmtMass(s.e.mass)} × ${s.e.mu} traction = ${fmtForce(m.per)} at most, even with ${fmtForce(m.muscle)} of muscle available.`);
    } else {
      why.push(`${each(s)} runs out of muscle before grip: about ${fmtForce(m.per)} of ${factorName} (${sig(s.e[factorName === 'pull' ? 'pull' : 'push'], 2)}× body weight).`);
    }
  };

  if (r.dq) {
    const name = testById[r.test].name.toLowerCase();
    if (r.winner === 'none') verdict = `Neither side can enter the ${name}.`;
    else verdict = `${who(L, true)} can't enter the ${name}, so ${who(W)} ${verb(W, 'win')} by forfeit.`;
    for (const [s, m] of [[A, r.A], [B, r.B]]) if (m.dq) why.push(`${s.e.short}: ${m.dq} Disqualified.`);
    return { headline, verdict, why, stats, marginText: 'DQ' };
  }
  switch (r.test) {
    case 'brawl': {
      const one = (s) => { const w = low(s.e.short); return (/^(MMA|[aeiou])/i.test(w) ? 'an ' : 'a ') + w; };
      const down = (s, m) => s.n - m.left;
      if (W && !wM.timeout) {
        const lost = down(W, wM);
        verdict = `${who(W, true)} ${verb(W, 'win')} the fight in ${fmtSec(r.time)}: ${who(L)} ${L.n === 1 ? 'is' : 'are'} down${lost > 0 ? `, and ${fmtInt(lost)} of the ${fmtInt(W.n)} winners went down too` : ''}.`;
      } else if (W) {
        const pct = (f) => (f >= 0.01 ? fmtPct(f) : sig(f * 100, 1) + '%'), ko = down(L, lM);
        verdict = `Nobody wins by knockout in ${BRAWL_T / 60} minutes, so the judges score it for ${who(W)}: ${pct(1 - lM.health)} of the way to winning${ko > 0 ? ` with ${fmtInt(ko)} ${low(ko === 1 ? L.e.short : L.e.plural)} knocked down` : ''}, while ${who(L)} ${1 - wM.health < 1e-4 ? `barely ${verb(L, 'scratch')} ${W.n === 1 ? 'it' : 'them'}` : `only ${verb(L, 'get')} ${pct(1 - wM.health)} of the way`}.`;
      }
      else verdict = r.A.timeout ? `After ${BRAWL_T / 60} minutes both sides have done the same damage. A draw.` : `Both sides go down together after ${fmtSec(r.time)}. A double knockout.`;
      [[A, r.A, B], [B, r.B, A]].forEach(([s, m, o]) => {
        const mv = m.combo.map((x) => `${x.name} (${fmtJ(x.E)}${x.hit < x.E * 0.95 && x.hit >= m.hpO * 0.99 ? m.splash > 1 ? `, enough for ${fmtInt(m.splash)} ${low(o.e.plural)}` : `, more than ${one(o)} can take` : ''}${x.id === 'throw' ? ', every other swing' : ''})`).join(' and a ');
        why.push(`${each(s)} fights with a ${mv}: ${sig(m.swings, 2)} swings a second and ${fmtPct(m.land)} of them land, so ${fmtW(m.dps)} of damage.`);
        const th = m.combo.find((x) => x.id === 'throw');
        if (th) why.push(`A throw lets gravity do the work: ${fmtMass(o.e.mass)} falling ${sig(th.d, 2)} m is ${fmtJ(th.fall)} (E = m·g·h)${th.k > 1 ? `, but it takes ${fmtInt(th.k)} ${low(s.e.plural)} together to beat its ${fmtForce(th.hold)} grip on the ground` : ''}.`);
        if (m.engaged < s.n) why.push(`Only ${fmtInt(m.ring)} ${low(s.e.plural)} fit around ${o.n === 1 ? `the ${low(o.e.short)}` : `each ${low(o.e.short)}`} at once, so the other ${fmtInt(s.n - m.engaged)} wait their turn.`);
        if (sharpness(s.e) > 1) why.push(`${s.e.weapon || 'Claws and teeth'}: ${who(s)} ${s.n === 1 ? 'puts' : 'put'} the force on a tiny area, so the pressure (P = F/A) is far higher and every hit counts ${fmtRatio(sharpness(s.e))} (an estimate).`);
        if (s.e.skill > 1) why.push(`${s.e.cat === 'fighters' || s.e.id === 'kangaroo' ? 'Training' : 'Ferocity'}: ${who(s)} ${s.n === 1 ? 'lands' : 'land'} and ${s.n === 1 ? 'dodges' : 'dodge'} ${fmtRatio(s.e.skill)} as well as an untrained fighter of the same speed (an estimate).`);
        if (armour(s.e) < 1) why.push(`${s.e.hide ? `${s.n === 1 ? 'Its' : 'Their'} ${s.e.hideName || 'thick hide'}` : 'Plate armour'} spreads every hit over a bigger area, so ${who(s)} ${s.n === 1 ? 'takes' : 'take'} only ${fmtPct(armour(s.e))} of the damage.`);
      });
      why.push(`Toughness: ${one(A)} goes down after about ${fmtJ(r.A.hp)} of hits${A.e === B.e ? '' : `, ${one(B)} after ${fmtJ(r.B.hp)}`}. That's about 25 J per kg for a man, more for thicker bodies.`);
      teamLine(A, r.A); teamLine(B, r.B);
      stats.push(['Best hit', fmtJ(r.A.best.hit), fmtJ(r.B.best.hit)], ['Damage rate', fmtW(r.A.rate), fmtW(r.B.rate)], ['Takes to go down', fmtJ(r.A.hp), fmtJ(r.B.hp)], ['Still standing', fmtInt(r.A.left), fmtInt(r.B.left)]);
      break;
    }
    case 'tug': {
      if (W) verdict = `${who(W, true)} ${verb(W, 'out-pull')} ${who(L)}: ${fmtForce(wM.force)} vs ${fmtForce(lM.force)}.`;
      else verdict = `Both sides pull ${fmtForce(r.A.force)}. The rope doesn't move.`;
      gripLine(A, r.A, 'pull'); gripLine(B, r.B, 'pull');
      teamLine(A, r.A); teamLine(B, r.B);
      const mA = r.A.mass, mB = r.B.mass;
      if (W) {
        const heavier = (W === A ? mA : mB) >= (W === A ? mB : mA);
        why.push(heavier
          ? `Tug of war is mostly a weight contest: ${fmtMass(W === A ? mA : mB)} of ${W === A ? 'red' : 'blue'} corner vs ${fmtMass(W === A ? mB : mA)}. More weight means more grip on the ground.`
          : `The lighter side won (${fmtMass(W === A ? mA : mB)} vs ${fmtMass(W === A ? mB : mA)}): better grip and muscle beat raw weight.`);
      }
      if (r.time > 8 && W && wM.force >= lM.force) why.push(`It went long (${r.time.toFixed(0)} s). Stamina decided it: ${who(W)} ${W.n === 1 ? 'keeps' : 'keep'} ${fmtPct(W.e.stam)} of peak strength, ${who(L)} ${fmtPct(L.e.stam)}.`);
      stats.push(['Pulling force', fmtForce(r.A.force), fmtForce(r.B.force)], ['Total weight', fmtMass(r.A.mass), fmtMass(r.B.mass)], ['Limited by', r.A.limiter, r.B.limiter]);
      break;
    }
    case 'sumo': {
      if (W) verdict = `${who(W, true)} ${verb(W, 'shove')} ${who(L)} out of the ring: ${fmtForce(wM.force)} of push vs ${fmtForce(lM.force)}.`;
      else verdict = 'Nobody moves. The ring holds.';
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        if (m.engaged < s.n) why.push(`Only ${fmtInt(m.engaged)} ${low(s.e.plural)} fit in their half of the 4.55 m ring. The other ${fmtInt(s.n - m.engaged)} watch from outside.`);
        if (m.oversize) why.push(`The ${s.e.short} is bigger than half the ring all by itself (${sig(m.fp, 2)} m² vs ${sig(RING_HALF, 2)} m²), so it starts with its feet almost on the edge.`);
      });
      gripLine(A, r.A, 'push'); gripLine(B, r.B, 'push');
      const pW = W ? wM.momentum : 0, pL = W ? lM.momentum : 0;
      if (W && pW > pL * 1.2) why.push(`At the opening charge, ${who(W)} ${W.n === 1 ? 'hits' : 'hit'} with ${fmtMom(pW)} of momentum against ${fmtMom(pL)}.`);
      teamLine(A, r.A); teamLine(B, r.B);
      stats.push(['In the ring', fmtInt(r.A.engaged), fmtInt(r.B.engaged)], ['Pushing force', fmtForce(r.A.force), fmtForce(r.B.force)], ['Charge momentum', fmtMom(r.A.momentum), fmtMom(r.B.momentum)]);
      break;
    }
    case 'arm': {
      if (r.winner === 'none') verdict = 'Neither side can arm-wrestle. The referee goes home.';
      else if (r.dq) verdict = `${who(L, true)} ${L.n === 1 ? 'is' : 'are'} disqualified, so ${who(W)} ${verb(W, 'win')} by forfeit.`;
      else if (W) verdict = `${who(W, true)} ${verb(W, 'pin')} ${who(L)}: ${fmtForce(wM.force)} of arm force vs ${fmtForce(lM.force)}.`;
      else verdict = 'Locked in place. Neither arm moves.';
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        if (m.dq) { why.push(`${s.e.short}: ${m.dq} Disqualified.`); return; }
        if (s.e.limb === 'paw') why.push(`Paws can't grip a hand, so ${who(s)} lose${s.n === 1 ? 's' : ''} about 40% of ${s.n === 1 ? 'its' : 'their'} arm force.`);
        if (s.e.limb === 'trunk') why.push(`The ${s.e.short} wrestles with its trunk: very strong, but not built for this angle (−20%).`);
      });
      stats.push(['Arm force', r.A.dq ? '—' : fmtForce(r.A.force), r.B.dq ? '—' : fmtForce(r.B.force)]);
      break;
    }
    case 'lift': {
      const can = (m) => m.score >= 1;
      if (W) {
        verdict = can(wM)
          ? `${who(W, true)} can lift ${who(L)}: ${fmtMass(wM.capacity)} of lifting power for a ${fmtMass(wM.loadMass)} load${can(lM) ? `, and with more to spare (${fmtRatio(wM.score)} vs ${fmtRatio(lM.score)})` : ''}.`
          : `Neither side can lift the other, but ${who(W)} ${W.n === 1 ? 'gets' : 'get'} closer: ${fmtPct(wM.score)} of the way vs ${fmtPct(lM.score)}.`;
      } else verdict = 'Perfectly matched. Both sides lift the same share of the other.';
      [[A, r.A, B], [B, r.B, A]].forEach(([s, m, o]) => {
        why.push(`${who(s, true)} can lift about ${fmtMass(m.capacity)}. ${who(o, true)} ${o.n === 1 ? 'weighs' : 'weigh'} ${fmtMass(m.loadMass)}, so that's ${m.score >= 1 ? fmtRatio(m.score) + ' the load' : fmtPct(m.score) + ' of it'}.`);
        if (m.engaged < s.n) why.push(`Only ${fmtInt(m.engaged)} ${low(s.e.plural)} can reach the platform${m.under ? ' (around it and underneath)' : ' around its edge'}.`);
      });
      const small = [A, B].find((s) => s.e.lift >= 5);
      if (small) why.push(`Square-cube law: small animals lift huge multiples of their weight (${small.e.short}: ${small.e.lift}×), but multiples of a tiny weight are still tiny.`);
      teamLine(A, r.A); teamLine(B, r.B);
      stats.push(['Can lift', fmtMass(r.A.capacity), fmtMass(r.B.capacity)], ['Lifts the other', fmtPct(Math.min(r.A.score, 9.99)) , fmtPct(Math.min(r.B.score, 9.99))], ['Lifters engaged', fmtInt(r.A.engaged), fmtInt(r.B.engaged)]);
      break;
    }
    case 'truck': {
      const v = r.vehicle;
      const res1 = (s, m) => (m.time !== null ? `20 m in ${m.time.toFixed(1)} s` : m.dist > 0.05 ? `${m.dist.toFixed(1)} m` : "can't budge it");
      if (W) verdict = `${who(W, true)} ${verb(W, 'drag')} ${v.snow ? v.name : `a ${v.name}`} (${fmtMass(v.mass)}) ${wM.time !== null ? `20 m in ${wM.time.toFixed(1)} s` : `${wM.dist.toFixed(1)} m`}, and ${who(L)} ${lM.time !== null ? `${L.n === 1 ? 'takes' : 'take'} ${lM.time.toFixed(1)} s` : lM.dist > 0.05 ? `${L.n === 1 ? 'manages' : 'manage'} ${lM.dist.toFixed(1)} m` : `${L.n === 1 ? "can't" : "can't"} even get it rolling`}.`;
      else verdict = v.snow ? `Neither side can get ${v.name} moving. The sleigh wins.` : `Neither side can get the ${v.name} moving. The ${v.name} wins.`;
      if (v.snow) why.push(`A reindeer was pulling, so both sides were hitched to ${v.name}: about ${fmtMass(v.mass)} with Santa and a sack of presents (our estimate), sliding on snow with friction ${v.crr}. Just getting it moving takes ${fmtForce(r.stuck)}.`);
      else why.push(`Both sides were hitched to a ${v.name} (${fmtMass(v.mass)}), the biggest vehicle the stronger side could move. Just getting it rolling takes ${fmtForce(r.stuck)}.`);
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        why.push(`${who(s, true)}: ${fmtForce(m.force)} of pull and ${fmtW(m.power)} of power → ${res1(s, m)}.`);
      });
      why.push('Force gets a vehicle rolling, but power (force × speed) decides how fast it moves after that.');
      teamLine(A, r.A); teamLine(B, r.B);
      stats.push(['Pulling force', fmtForce(r.A.force), fmtForce(r.B.force)], ['Power', fmtW(r.A.power), fmtW(r.B.power)], ['Result', res1(A, r.A), res1(B, r.B)]);
      break;
    }
    case 'sprint': {
      const res1 = (m) => (m.time !== null ? `100 m in ${fmtSec(m.time)}` : `${fmtM(m.d)} when the race ended`);
      if (W) verdict = `${who(W, true)} ${verb(W, 'win')} the 100 m: ${res1(wM)}, while ${who(L)} ${lM.time !== null ? `${L.n === 1 ? 'needs' : 'need'} ${fmtSec(lM.time)}` : `${L.n === 1 ? 'is' : 'are'} only ${fmtM(lM.d)} down the track`}.`;
      else verdict = `A photo finish: both sides cross in ${fmtSec(r.A.time ?? r.time)}.`;
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        why.push(`${who(s, true)}: top speed ${kmh(m.top)} and a launch of ${sig(m.acc, 2)} m/s², which gets to half of top speed in ${fmtSec(m.tau * Math.LN2)}.`);
        if (m.endV < m.top * 0.9 && (m.time === null || m.time > 10)) why.push(`${who(s, true)} ${s.n === 1 ? 'tires' : 'tire'} on a long run (stamina ${fmtPct(s.e.stam)}): down to ${kmh(m.endV)} by the end.`);
      });
      if (W && W.e.spd < L.e.spd) why.push(`The faster runner lost: ${who(L)} ${L.n === 1 ? 'tops' : 'top'} out at ${kmh(L.e.spd)} but ${L.n === 1 ? 'launches' : 'launch'} at only ${sig(lM.acc, 2)} m/s² vs ${sig(wM.acc, 2)} m/s². Over 100 m, acceleration matters.`);
      stats.push(['Top speed', kmh(r.A.top), kmh(r.B.top)], ['Acceleration', sig(r.A.acc, 2) + ' m/s²', sig(r.B.acc, 2) + ' m/s²'], ['100 m time', r.A.time !== null ? fmtSec(r.A.time) : 'DNF', r.B.time !== null ? fmtSec(r.B.time) : 'DNF']);
      break;
    }
    case 'seesaw': {
      const side1 = (s) => (s.n === 1 ? `the ${low(s.e.short)}'s end` : `the ${low(s.e.plural)}${/s$/.test(s.e.plural) ? "'" : "'s"} end`);
      if (W) verdict = `${who(W, true)} ${verb(W, 'tip')} the seesaw: ${fmtTorque(wM.torque)} of torque vs ${fmtTorque(lM.torque)}${r.hitV > 2.5 ? `, and ${side1(L)} flies up at ${kmh(r.hitV)}` : ''}.`;
      else verdict = `Perfect balance: both sides make ${fmtTorque(r.A.torque)} of torque, and the board stays level.`;
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        why.push(`${who(s, true)}: ${fmtMass(m.mass)} × g × ${sig(m.d, 2)} m from the pivot = ${fmtTorque(m.torque)}.`);
        if (m.engaged < s.n) why.push(`Only ${fmtInt(m.engaged)} ${low(s.e.plural)} fit on one end (${fmtInt(m.rows)} rows × ${fmtInt(m.across * m.layers)}${m.layers > 1 ? ', piled up' : ''}). The other ${fmtInt(s.n - m.engaged)} watch.`);
        if (m.long) why.push(`The ${low(s.e.short)} is ${sig(s.e.len, 2)} m long, so its centre of mass sits only ${sig(m.d, 2)} m from the pivot, not at the tip.`);
        else if (m.engaged > 1 && m.d < SEE_ARM * 0.75) why.push(`A crowd fills its end from the tip inward, so ${who(s)} sit on average ${sig(m.d, 2)} m from the pivot: riders near the middle add weight but little leverage.`);
      });
      if (W && wM.mass < lM.mass) why.push(`The lighter side won (${fmtMass(wM.mass)} vs ${fmtMass(lM.mass)}) by sitting further out: ${sig(wM.d, 2)} m vs ${sig(lM.d, 2)} m. That's leverage.`);
      if ([A, B].some((s) => s.n > 1)) why.push("Gravity doesn't care about teamwork: every kilogram counts at 100%, with no Ringelmann tax.");
      stats.push(['Torque', fmtTorque(r.A.torque), fmtTorque(r.B.torque)], ['Weight on board', fmtMass(r.A.mass), fmtMass(r.B.mass)], ['Lever arm', sig(r.A.d, 2) + ' m', sig(r.B.d, 2) + ' m']);
      break;
    }
    case 'wall': {
      const NO = { hoof: "hooves can't hook an edge", wing: "wings can't hold on", stump: "its feet can't grip anything", tiny: 'its arms are far too short to reach', flipper: "flippers can't grip", paw: "its claws don't hook an edge the way a cat's do", none: 'it has nothing to hold on with' };
      const fail = (s, m) => m.why === 'short' ? `${who(s)}${s.n === 1 ? "'s" : "'"} reach tops out at ${fmtM(m.hands)}, ${fmtM(WALL_H - m.hands)} short of the lip`
        : m.why === 'nogrip' ? `${who(s)} ${s.n === 1 ? 'gets' : 'get'} within reach of the lip, but ${NO[s.e.limb] || NO.none}`
        : `hanging from the lip takes ${fmtForce(0.25 * s.e.mass * G)} per ${s.e.limb === 'trunk' ? 'grip' : 'arm'}, and ${who(s)} ${s.n === 1 ? 'has' : 'have'} ${fmtForce(s.e.armF)}`;
      if (W && wM.made && lM.made) verdict = `Both get over the ${WALL_H} m wall, and ${who(W)} ${W.n === 1 ? 'is' : 'are'} quicker: ${fmtSec(wM.time)} vs ${fmtSec(lM.time)}.`;
      else if (W && wM.made) verdict = `${who(W, true)} ${verb(W, 'get')} over the ${WALL_H} m wall${wM.cling ? ' on sticky feet' : ''} and ${who(L)} ${L.n === 1 ? "doesn't" : "don't"}: ${fail(L, lM)}.`;
      else if (W) verdict = `Nobody gets over the ${WALL_H} m wall, but ${who(W)} ${verb(W, 'run')} higher: feet at ${fmtM(wM.feet)} vs ${fmtM(lM.feet)}.`;
      else verdict = r.A.made ? `A dead heat: both over the wall in ${fmtSec(r.A.time)}.` : `Both get their feet to ${fmtM(r.A.feet)} and slide back down.`;
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        if (m.cling) { why.push(`${who(s, true)}: sticky pads hold on at any angle, so ${s.n === 1 ? 'it walks' : 'they walk'} straight up at ${sig(s.e.spd, 2)} m/s and ${s.n === 1 ? 'is' : 'are'} over in ${fmtSec(m.time)}.`); return; }
        why.push(`${who(s, true)}: ${kmh(m.v0)} after the ${WALL_RUN} m run-up. v²/2g turns that into ${fmtM(m.coast)} of height (keeping ${Math.round(WALL_KEEP * 100)}% of the energy), plus ${fmtM(m.drive)} driven up the curve while it's shallower than ${s.n === 1 ? 'its' : 'their'} grip allows (tan θ = ${sig(s.e.mu, 2)}): feet at ${fmtM(m.feet)}.`);
        if (m.made) why.push(`${s.e.limb === 'trunk' ? 'The trunk' : s.e.limb === 'hand' ? 'Hands' : 'Claws'} reach ${fmtM(m.feet + m.reach)} and catch the lip; over in ${fmtSec(m.time)}.`);
        else why.push(fail(s, m)[0].toUpperCase() + fail(s, m).slice(1) + '.');
      });
      if (A.e !== B.e && Math.max(A.e.mass, B.e.mass) / Math.min(A.e.mass, B.e.mass) > 2.5 && Math.abs(r.A.v0 - r.B.v0) < 1.5) why.push(`Mass cancels out: h = v²/2g, so at similar speeds the ${fmtMass(Math.max(A.e.mass, B.e.mass))} body and the ${fmtMass(Math.min(A.e.mass, B.e.mass))} one get the same height from their run-up.`);
      const over = (m) => (m.made ? fmtSec(m.time) : 'No');
      stats.push(['Run-up speed', kmh(r.A.v0), kmh(r.B.v0)], ['Feet reach', fmtM(r.A.feet), fmtM(r.B.feet)], ['Over the wall', over(r.A), over(r.B)]);
      break;
    }
    case 'charge': {
      if (W) verdict = `${who(W, true)} ${verb(W, 'flatten')} ${who(L)}'s charge: ${fmtMom(wM.momentum)} of momentum vs ${fmtMom(lM.momentum)}.`;
      else verdict = 'Equal momentum. Both sides bounce off and sit down.';
      [[A, r.A], [B, r.B]].forEach(([s, m]) => {
        why.push(`${who(s, true)}: ${fmtMass(m.mass)} at ${kmh(m.speed)}${m.speed < s.e.spd - 0.1 ? ` (can't reach top speed in a 6 m run-up)` : ''} = ${fmtMom(m.momentum)}.`);
      });
      if (W && r.slide > 0.05) why.push(`After the impact the whole pile slides ${r.slide >= 10 ? Math.round(r.slide) : sig(r.slide, 2)} m toward ${who(L)}'s side.`);
      teamLine(A, r.A); teamLine(B, r.B);
      stats.push(['Charge speed', kmh(r.A.speed), kmh(r.B.speed)], ['Mass', fmtMass(r.A.mass), fmtMass(r.B.mass)], ['Momentum', fmtMom(r.A.momentum), fmtMom(r.B.momentum)]);
      break;
    }
  }
  if (W && !r.dq && ['tug', 'sumo', 'arm'].includes(r.test) && wM.force < lM.force) {
    const s3 = (s) => (s.n === 1 ? 's' : '');
    verdict = `${who(W, true)} ${verb(W, 'outlast')} ${who(L)}. ${who(L, true)} start${s3(L)} stronger (${fmtForce(lM.force)} vs ${fmtForce(wM.force)}) but tire${s3(L)} first.`;
    why.push(`Stamina decided it: ${who(W)} ${W.n === 1 ? 'keeps' : 'keep'} ${fmtPct(W.e.stam)} of peak strength over a long effort, ${who(L)} only ${fmtPct(L.e.stam)}.`);
  }
  if (A.e === B.e && A.n === B.n) why.unshift('Same fighters, same numbers: the physics has nothing to separate them.');
  return { headline, verdict, why: [...new Set(why)], stats, marginText: W && !r.dq && isFinite(r.margin) ? fmtRatio(r.margin) : r.dq ? 'DQ' : '' };
}

/** "It takes 61 chickens to beat 1 wolf" style sentence. */
export function tippingSentence(testId, e, opp, nOpp, tp) {
  const test = testById[testId];
  const target = nOpp === 1 ? `1 ${low(opp.short)}` : `${fmtInt(nOpp)} ${low(opp.plural)}`;
  if (tp.n === 1) return `Just 1 ${low(e.short)} beats ${target} ${test.at}.`;
  if (tp.n) return `It takes ${fmtInt(tp.n)} ${low(e.plural)} to beat ${target} ${test.at}.`;
  if (tp.reason === 'dq') { const x = dqReason(testId, e) ? e : opp; return `${x.plural} can't enter the ${test.name.toLowerCase()}: ${low(dqReason(testId, x))}`; }
  if (tp.reason === 'solo') return `No number of ${low(e.plural)} can beat 1 ${low(opp.short)} ${test.at}: ${test.solo}.`;
  if (tp.reason === 'space') {
    const where = { sumo: 'in the ring', lift: 'around the platform', seesaw: 'on their 4 m end of the seesaw', brawl: nOpp === 1 ? `around the ${low(opp.short)}` : 'around them' }[testId] || '';
    return `No number of ${low(e.plural)} can win: only ${fmtInt(tp.cap)} fit ${where}, and that's not enough.`;
  }
  return `Not even a billion ${low(e.plural)} could beat ${target} ${test.at}.`;
}

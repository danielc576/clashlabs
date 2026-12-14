/*
 * The script of an arcade fight: who wins, the plot twist, the health curves and the commentary. No DOM, no Math.random:
 * makeFight(A, B, seed) always returns the same nine seconds, so a replay, a shared link and an exported clip match.
 *
 * Physics decides the winner (the brawl solver in physics.js, run on the modified bodies), so a matchup always ends the
 * same way and agrees with the /vs/ pages. The seed only changes the show: the jokes, the health curves and, in 45% of
 * fights, a plot twist that nearly costs the winner the fight. flipPoint() says how many it would have taken.
 *
 * The contest is one of GAMES, a test id from physics.js: the fight, the tug of war, the seesaw, the race or the wall run
 * (both one a side). Plot twists belong to the fight; the others have their own curve (leadAt).
 *
 * A side is { e, n, mod }: e is the fighter from memes.js, mod a modifier id.
 */
import { resolve, tippingPoint, fmtInt, fmtCount, low, wallAt, WALL_H, WALL_RUN } from './physics.js';
import { withMod, modById } from './memes.js';

/** The beats, in seconds. Every fight is exactly END long. */
export const FACE = 1.5, TWIST = 5, CLIMAX = 6.5, KO = 7.9, END = 9;
export const TWIST_CHANCE = 0.45;
/** The contests. verb: "it takes 8 men to <verb> the gorilla". */
export const GAMES = [
  { id: 'brawl', name: 'Fight', short: 'Fight', emoji: '⚔️', ask: 'Who wins the fight?', verb: 'beat', room: 'fit around' },
  { id: 'tug', name: 'Tug of war', short: 'Tug', emoji: '🪢', ask: 'Who wins the tug of war?', verb: 'out-pull', room: 'can pull against' },
  { id: 'seesaw', name: 'Seesaw', short: 'Seesaw', emoji: '⚖️', ask: 'Which side goes down?', verb: 'outweigh', room: 'fit on the seesaw against' },
  { id: 'sprint', name: 'Race', short: 'Race', emoji: '🏁', ask: 'Who is faster over 100 m?', verb: 'outrun', duel: true },
  { id: 'wall', name: 'Wall run', short: 'Wall', emoji: '🧗', ask: 'Who wins the wall run?', verb: 'outclimb', duel: true }
];
export const gameById = Object.fromEntries(GAMES.map((g) => [g.id, g]));

export function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
export const sideKey = (s) => `${s.e.id}.${s.mod || 'normal'}.${s.n}`;
/** One key per combination, whichever corner each side is in. */
export const comboKey = (A, B, test = 'brawl') => [sideKey(A), sideKey(B)].sort().join('|') + (test === 'brawl' ? '' : `|${test}`);

// ------------------------------------------------------------------ names
const adj = (s) => { const m = modById[s.mod]; return m && m.adj ? m.adj + ' ' : ''; };
/** "100 Giant Toddlers", "1 Angry Goose" */
export const titleOf = (s) => `${s.n === 1 ? '1' : fmtCount(s.n)} ${adj(s)}${s.n === 1 ? s.e.short : s.e.plural}`;
/** "Giant Toddlers", "Angry Goose" */
export const nameOf = (s) => `${adj(s)}${s.n === 1 ? s.e.short : s.e.plural}`;
/** In a sentence: "the angry goose", "the 100 giant toddlers" (long) */
export function inText(s, long = false) {
  const base = s.n === 1 ? (s.e.proper ? s.e.short : low(s.e.short)) : (s.e.proper ? s.e.plural : low(s.e.plural));
  if (s.n === 1 && s.e.proper && !adj(s)) return base;
  return `the ${long && s.n > 1 ? fmtInt(s.n) + ' ' : ''}${adj(s).toLowerCase()}${base}`;
}
const cap = (s) => s.replace(/^\W*\w/, (c) => c.toUpperCase());
/** {fav} a side, {Fav} capitalised, {fav|is|are} a word that agrees with it, {one} a single fighter of the underdog. */
function fill(text, sides) {
  return text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, k, one, many) => {
    if (k === 'one') return low(sides.und.e.short);
    const s = sides[k.charAt(0).toLowerCase() + k.slice(1)] || sides[k];
    if (!s) return m;
    if (one !== undefined) return s.n === 1 ? one : many;
    return k !== 'A' && k !== 'B' && k.charAt(0) !== k.charAt(0).toLowerCase() ? cap(inText(s)) : inText(s);
  });
}

// ------------------------------------------------------------------ plot twists
/*
 * tag + text: the banner. fx: what the arena shows (arena2d.js). hits: the side it happens to ('fav', 'und' or 'both').
 * when: some jokes need a crowd on one side.
 */
export const TWISTS = [
  { id: 'union', tag: 'PLOT TWIST', text: 'The underdogs formed a union and unlocked Tactical Phalanx!', fx: 'phalanx', hits: 'und', when: (f, u) => u.n > 1 },
  { id: 'intruder', tag: 'INTRUDER ALERT', text: 'A rogue robot vacuum entered the arena at 40 mph!', fx: 'intruder', hits: 'fav' },
  { id: 'anime', tag: 'ANIME MOMENT', text: 'The last surviving {one} just remembered the power of friendship (+500% rage)!', fx: 'aura', hits: 'und', when: (f, u) => u.n > 1 },
  { id: 'backstory', tag: 'ANIME MOMENT', text: '{Und} {und|has|have} a tragic backstory. The music changed. Run.', fx: 'aura', hits: 'und' },
  { id: 'moon', tag: 'GRAVITY GLITCH', text: 'Everyone is suddenly fighting on the moon!', fx: 'moon', hits: 'both' },
  { id: 'shiny', tag: 'COFFEE BREAK', text: 'Half the big team got distracted by a shiny object!', fx: 'shiny', hits: 'fav', when: (f) => f.n > 1 },
  { id: 'banana', tag: 'SLIP HAZARD', text: 'Somebody emptied a crate of banana peels under {fav}!', fx: 'rain:banana', hits: 'fav' },
  { id: 'anvil', tag: 'WEATHER WARNING', text: 'Cloudy, with a 100% chance of anvils!', fx: 'rain:anvil', hits: 'fav' },
  { id: 'duck', tag: 'DIVINE INTERVENTION', text: 'A giant rubber duck has chosen a side!', fx: 'duck', hits: 'fav' },
  { id: 'nap', tag: 'BEDTIME', text: '{Fav} missed {fav|its|their} nap and it shows!', fx: 'nap', hits: 'fav' },
  { id: 'lag', tag: 'LAG SPIKE', text: '{Fav} {fav|is|are} fighting on hotel Wi-Fi!', fx: 'lag', hits: 'fav' },
  { id: 'mom', tag: 'INCOMING CALL', text: "It's {fav|the favorite's|everybody's} mom. {fav|It has|They have} to take this.", fx: 'phone', hits: 'fav' },
  { id: 'grow', tag: 'SIZE GLITCH', text: '{Und} leaned on the GIANT button!', fx: 'grow', hits: 'und' },
  { id: 'shrink', tag: 'LAUNDRY ERROR', text: '{Fav} got washed on hot and shrank!', fx: 'shrink', hits: 'fav' },
  { id: 'disco', tag: 'SUDDEN DISCO', text: 'The floor is a dance floor now. Nobody voted for this!', fx: 'disco', hits: 'both' },
  { id: 'tax', tag: 'TAX AUDIT', text: '{Fav} {fav|has|have} seven years of unpaid parking tickets!', fx: 'rain:paper', hits: 'fav' }
];
const FAKES = [
  ['PLOT TWIST?', 'No. Just violence. Please continue.'],
  ['DRAMATIC PAUSE', 'Everybody stopped to check if anyone was filming.'],
  ['SLOW MOTION', 'Because the budget covers exactly one of these.'],
  ['BREAKING NEWS', 'Both sides still think this was a great idea.'],
  ['FUN FACT', 'Nobody remembers how this started.'],
  ['REFEREE UPDATE', 'The referee has left the building.']
];

// ------------------------------------------------------------------ commentary
const OPEN = [
  'AND THEY’RE OFF! Nobody read the waiver!', '{A} {A|goes|go} in with zero plan and full confidence!', 'OH, WE ARE SCRAPPING!', 'THIS IS WHY WE CAN’T HAVE NICE THINGS!',
  'Straight to the shins! Bold opening!', '{B} {B|has|have} chosen chaos!', 'Somebody’s mom is NOT going to like this!', 'I have trained my whole life to narrate this!'
];
const MID = [
  'Is that legal? There are no rules! IT’S LEGAL!', '{A} {A|is|are} cooking!', '{B} {B|is|are} cooking!', 'That’s going in the group chat!', 'My grandmother hits harder! She’s also available!',
  'SOMEBODY CALL SOMEBODY!', 'Emotional damage! And also regular damage!', 'The judges are hiding under the table!', 'I’ve seen a lot of fights. This is certainly one of them!', 'The technique is bad, but the commitment? BEAUTIFUL!'
];
const LATE = [
  '{Lead} {lead|is|are} RUNNING AWAY WITH IT!', 'It’s looking grim for {trail}!', '{Trail} {trail|is|are} held together by spite!', 'You could mop this up right now!', '{Lead} {lead|is|are} already practicing the victory dance!'
];
const LAST = [
  'THIS IS IT! CALL YOUR FRIENDS!', 'EVERYTHING HAPPENS NOW!', 'NOBODY BLINK!', 'ONE MORE HIT! ONE MORE HIT!', 'THE CROWD HAS STOOD UP! THE CROWD HAS SAT BACK DOWN! THE CROWD HAS STOOD UP!'
];
/** The commentary of the contests without punches. */
const SAY = {
  tug: {
    open: ['HEAVE! Wait, who is holding the end?', '{A} {A|digs|dig} in! {B} {B|digs|dig} in! The rope regrets everything!', 'Somebody tied this knot five minutes ago!'],
    mid: ['Those shoes were NOT made for this!', 'The rope has asked for a lawyer!', 'Nobody told {B} to use their legs!', '{A} {A|is|are} pulling a face and a rope!'],
    late: ['{Lead} {lead|is|are} reeling them in!', '{Trail} {trail|is|are} water-skiing on sand!', 'It’s moving! IT’S MOVING!'],
    last: ['EVERYBODY PULL!', 'THE ROPE IS SMOKING!', 'SOMEBODY’S SHOES ARE STILL BACK THERE!'],
    ko: ['YOINK!', 'REELED IN!', 'ROPE BURN!', 'DRAGGED ACROSS THE LINE!']
  },
  seesaw: {
    open: ['Everyone on! Keep your arms inside the seesaw!', 'This plank was rated for children!', 'Nobody jump. NOBODY JUMP.'],
    mid: ['The plank is making a noise!', 'Somebody had a big lunch!', '{A} {A|is|are} holding on with everything!', 'Physics teachers are standing on their desks!'],
    late: ['{Lead} {lead|is|are} sinking, and that is GOOD!', '{Trail} {trail|is|are} starting to see the parking lot!', 'It’s tipping! IT’S TIPPING!'],
    last: ['CHECK THE LANDING ZONE!', 'GRAVITY HAS MADE A DECISION!', 'HERE COMES THE BIG ONE!'],
    ko: ['LIFT-OFF!', 'LAUNCHED!', 'ENJOY THE VIEW!', 'NEXT STOP: THE MOON!']
  },
  sprint: {
    open: ['AND THEY’RE OFF!', 'A clean start! By their standards!', '{A} {A|has|have} left a shoe at the start line!'],
    mid: ['Those knees have never been this high!', 'Somebody check for rockets!', '{B} {B|is|are} running like dinner depends on it!', 'This is faster than my career!'],
    late: ['{Lead} {lead|is|are} flying!', '{Trail} {trail|is|are} asking for directions!', 'Is {trail} even trying? YES! That’s the sad part!'],
    last: ['THE LINE IS RIGHT THERE!', 'LEAN! LEAN!', 'THE TAPE IS NERVOUS!'],
    ko: ['FINISH LINE!', 'TAPE: DESTROYED!', 'TOO FAST TO PHOTOGRAPH!']
  },
  wall: {
    open: ['AND THEY’RE OFF! Straight at a wall!', 'Whose idea was a curved wall?', '{A} {A|has|have} clearly never met a wall!'],
    mid: ['UP, UP, UP!', 'Gravity would like a word!', 'Those feet have nothing to stand on!', '{B} {B|is|are} running out of wall manners!'],
    late: ['{Lead} {lead|is|are} flying up there!', '{Trail} {trail|is|are} looking down! NEVER LOOK DOWN!', 'That wall has beaten better than this!'],
    last: ['GRAB IT! GRAB SOMETHING!', 'REACH! REACH!', 'FINGERS, PAWS, ANYTHING!'],
    ko: ['WHEEEEE!', 'ALL THE WAY DOWN!', 'SEE YOU AT THE BOTTOM!', 'GRAVITY: UNDEFEATED!'],
    over: ['FLAG: GRABBED!', 'OVER THE TOP!', 'KING OF THE WALL!'] // both get over, nobody falls
  }
};
const KOS = ['GOODNIGHT!', 'BONKED INTO NEXT WEEK!', 'SENT TO THE SHADOW LOBBY!', 'RETURN TO SENDER!', 'AND STAY DOWN!', 'ABSOLUTELY LAUNCHED!', 'CLEAN UP ON AISLE ALL OF THEM!'];

// ------------------------------------------------------------------ who wins
/** What the physics says: { winner: 'A' | 'B' | 'draw', margin }, plus run (the race: how far each side got, in metres) or climb (the wall). */
export function baseOf(A, B, test = 'brawl') {
  const r = resolve(test, { e: withMod(A.e, A.mod), n: A.n }, { e: withMod(B.e, B.mod), n: B.n });
  return { winner: r.winner === 'A' || r.winner === 'B' ? r.winner : 'draw', margin: Number.isFinite(r.margin) ? r.margin : 1e6, ...(test === 'sprint' ? { run: { A: r.A.d, B: r.B.d }, time: Math.min(r.A.time || 1e9, r.B.time || 1e9) } : test === 'wall' ? { climb: climbs(r) } : {}) };
}
/**
 * The wall: what each climber managed. feet and hands in metres, why it failed ('short', 'nogrip', 'weak' or null), time
 * over the edge. late: it gets over too, but the other one is first; run and p say how far it is at that moment.
 */
function climbs(r) {
  const one = (m, o) => {
    const c = { made: m.made, feet: m.feet, hands: m.hands, why: m.why, time: m.time, tRun: m.tRun };
    if (!m.made || !o.made || m.time <= o.time) return c;
    const { s, ph } = wallAt(m, o.time), top = m.cling ? Math.PI / 2 * WALL_H : m.sUp;
    return { ...c, late: true, run: s < 0 ? 1 + s / WALL_RUN : 1, p: ph > 1 ? 1 : Math.max(0, s / top) };
  };
  return { A: one(r.A, r.B), B: one(r.B, r.A) };
}
/** How many of `s` it takes to beat `foe`: { n }, or { n: null, reason: 'space' | 'never' | 'solo' }. */
export const flipPoint = (s, foe, test = 'brawl') => tippingPoint(test, withMod(s.e, s.mod), withMod(foe.e, foe.mod), foe.n);

/** The show's dice: which plot twist, if any. Luck never touches the result. */
function roll(base, A, B, R) {
  const coin = R() < 0.5 ? 'A' : 'B';
  const fav = base.winner === 'draw' ? coin : base.winner, und = fav === 'A' ? 'B' : 'A'; // in a draw, whose jokes are whose
  const S = { A, B }, isTwist = R() < TWIST_CHANCE, pick = R();
  const ok = TWISTS.filter((t) => !t.when || t.when(S[fav], S[und]));
  return { fav, und, twist: isTwist ? ok[Math.floor(pick * ok.length)] : null };
}
const diceFor = (A, B, seed) => rng(hash(`${sideKey(A)}/${sideKey(B)}`) ^ Math.imul(seed + 1, 2654435761));

export function makeFight(A, B, seed = 0, test = 'brawl') {
  const base = baseOf(A, B, test), play = test === 'brawl';
  const R = diceFor(A, B, seed);
  const o = roll(base, A, B, R), scare = !!o.twist;
  if (!play) o.twist = null;
  const draw = base.winner === 'draw', W = base.winner, L = draw ? null : o.und;
  const wob = (v, k = 0.05) => v + (R() - 0.5) * 2 * k, j = (v, k) => Math.max(0.04, Math.min(1, wob(v, k)));
  // health at each beat: [start, twist, climax, knockout]. The winner is never obvious before the end.
  const even = base.margin < 3;
  const w = o.twist ? [1, j(0.8), j(0.25, 0.04), j(0.17, 0.03)] : even ? [1, j(0.5), j(0.36), j(0.2)] : [1, j(0.78), j(0.66), j(0.55)];
  const l = o.twist ? [1, j(0.46), j(0.4, 0.03), 0] : even ? [1, j(0.56), j(0.3), 0] : [1, j(0.4), j(0.24), 0];
  if (draw) w[3] = 0; // both go down at once
  const hp = { [o.fav]: w, [o.und]: l };
  // the other contests: how far ahead the winner is at the twist and at the climax (-1 … 1); it may be behind for a while
  const lead = scare && base.margin < 40 ? [wob(-0.5, 0.12), wob(-0.22, 0.08)] : even ? [wob(0.12, 0.2), wob(0.2, 0.1)] : [wob(0.32), wob(0.42)];
  const sides = { A, B, fav: { A, B }[o.fav], und: { A, B }[o.und], lead: A, trail: B };
  const ahead = test === 'wall' ? (barAt({ base, lead, winner: W, test }, 'A', 4.4) >= barAt({ base, lead, winner: W, test }, 'B', 4.4) ? 'A' : 'B') : play ? (hp.A[1] >= hp.B[1] ? 'A' : 'B') : test !== 'sprint' && lead[0] < 0 ? o.und : o.fav;
  sides.lead = sides[ahead]; sides.trail = sides[ahead === 'A' ? 'B' : 'A'];
  const one = (list) => fill(list[Math.floor(R() * list.length)], sides);
  const say = play ? { open: OPEN, mid: MID, late: LATE, last: LAST, ko: KOS } : SAY[test];
  const mid = one(say.mid), open = one(say.open);
  const lines = [{ t: FACE + 0.05, text: open }, { t: 2.75, text: mid }, { t: 3.9, text: one(say.late) }, { t: CLIMAX + 0.1, text: one(say.last) }];
  const fake = FAKES[Math.floor(R() * FAKES.length)];
  const banner = o.twist ? { tag: o.twist.tag, text: fill(o.twist.text, sides) } : { tag: fake[0], text: fake[1] };
  return { A, B, seed, test, base, ...o, winner: W, loser: L, hp, lead, lines, banner, ko: one(base.climb && base.climb.A.made && base.climb.B.made ? say.over : say.ko) };
}

/** A side's share of health left at time t. */
export function hpAt(f, k, t) {
  const h = f.hp[k], T = [FACE, TWIST, CLIMAX, KO];
  if (t <= T[0]) return 1;
  for (let i = 1; i < 4; i++) if (t < T[i]) { const x = (t - T[i - 1]) / (T[i] - T[i - 1]); return h[i - 1] + (h[i] - h[i - 1]) * x; }
  return h[3];
}

/** The contests without punches: how far side k is ahead at time t, -1 … 1. The loser is hauled off at the knockout. */
export function leadAt(f, t) {
  if (f.winner === 'draw') return 0;
  const T = [FACE, TWIST, CLIMAX, KO - 0.15, KO + 0.12], v = [0, f.lead[0], f.lead[1], f.lead[1] * 0.5 + 0.3, 1];
  let x = v[4];
  for (let i = 1; i < 5; i++) if (t < T[i]) { const k = Math.max(0, (t - T[i - 1]) / (T[i] - T[i - 1])); x = v[i - 1] + (v[i] - v[i - 1]) * k * k * (3 - 2 * k); break; }
  return f.winner === 'A' ? x : -x;
}
/** The race: the share of the 100 m side k has run at time t. The winner breaks the tape at the knockout, and the other one is
 *  exactly as far behind as the physics says. */
export function runAt(f, k, t) {
  const p = t <= FACE ? 0 : t < TWIST ? 0.56 * ((t - FACE) / (TWIST - FACE)) ** 1.35 : t < CLIMAX ? 0.56 + 0.1 * (t - TWIST) / (CLIMAX - TWIST) : Math.min(1.05, 0.66 + 0.34 * (t - CLIMAX) / (KO - CLIMAX));
  return p * Math.min(1, f.base.run[k] / Math.max(f.base.run.A, f.base.run.B));
}
/** The wall run: run, the share of the run-up side k has done at time t, then p, its share of the climb (1: as high as it gets). */
export function climbAt(f, k, t) {
  const c = f.base.climb[k], o = f.base.climb[k === 'A' ? 'B' : 'A'];
  if (c.late) { const s = Math.max(0, (t - FACE) / (KO - FACE)) * (c.run + c.p); return { run: Math.min(1, s), p: Math.max(0, Math.min(1, s - 1)) }; }
  const foot = FACE + 1 + 0.9 * c.tRun / Math.max(c.tRun, o.late ? 0 : o.tRun); // the faster one is at the wall first
  if (t < foot) return { run: Math.max(0, (t - FACE) / (foot - FACE)) ** 1.3, p: 0 };
  // the one that slides back down tends to be ahead for a while
  const won = f.winner === k, T = [foot, TWIST, CLIMAX, KO - 0.8], v = [0, won ? 0.46 + f.lead[0] * 0.2 : 0.6, won ? 0.72 + f.lead[1] * 0.2 : 0.85, 1];
  for (let i = 1; i < 4; i++) if (t < T[i]) { const x = (t - T[i - 1]) / (T[i] - T[i - 1]); return { run: 1, p: v[i - 1] + (v[i] - v[i - 1]) * x }; }
  return { run: 1, p: 1 };
}
/** Somebody gets over, and side k at least gets its hands on the edge. When nobody does, the higher feet win. */
export const hangs = (f, k) => (f.base.climb.A.made || f.base.climb.B.made) && f.base.climb[k].why !== 'short';
/** What the bar above side k shows: health, its share of the pull, the distance run or the height. */
export function barAt(f, k, t) {
  if (f.test === 'brawl') return hpAt(f, k, t);
  if (f.test === 'sprint') return runAt(f, k, Math.min(t, KO)); // frozen at the tape: a photo finish still shows who was ahead
  if (f.test === 'wall') {
    const c = f.base.climb[k], feet = 0.95 * c.feet / WALL_H; // a full bar is for whoever gets over first
    if (t >= KO && !c.late) return c.made && f.winner === k ? 1 : c.made ? 0.93 : feet;
    return climbAt(f, k, Math.min(t, KO)).p * (hangs(f, k) ? 0.93 : feet);
  }
  return Math.max(0, Math.min(1, 0.5 + 0.5 * (k === 'A' ? 1 : -1) * leadAt(f, t)));
}

/** The victory card's words. */
export function verdict(f) {
  if (!f.loser) return { title: "It's a draw!", line: 'Two identical sides, one very confused referee. Change something.' };
  const W = f[f.winner], Lo = f[f.loser], m = f.base.margin, them = inText(W, true);
  const title = `${nameOf(W)} ${W.n === 1 ? 'wins' : 'win'}!`;
  if (f.test === 'sprint') {
    const gap = 100 - f.base.run[f.loser], s = f.base.time;
    return { title, line: `100 m in ${s >= 600 ? `${fmtInt(s / 60)} minutes` : `${s.toFixed(1)} seconds`}. ${cap(inText(Lo))} ${Lo.n === 1 ? 'was' : 'were'} ${gap < 1 ? 'less than a meter' : `${fmtInt(gap)} m`} behind.` };
  }
  if (f.test === 'wall') {
    const w = f.base.climb[f.winner], l = f.base.climb[f.loser], s = (x) => (x >= 100 ? `${fmtInt(x)} seconds` : `${x.toFixed(1)} seconds`), gap = WALL_H - l.hands;
    if (!w.made) { const d = w.feet.toFixed(1) === l.feet.toFixed(1) ? 2 : 1; return { title, line: `Nobody got over the ${WALL_H} m wall, but ${inText(W)} got higher: ${w.feet.toFixed(d)} m against ${l.feet.toFixed(d)} m.` }; }
    return { title, line: `Over the ${WALL_H} m wall in ${s(w.time)}. ${cap(inText(Lo))} ${l.made ? `got over too, but needed ${s(l.time)}` : l.why === 'short' ? `came ${gap < 1 ? `${Math.max(1, Math.round(gap * 100))} cm` : `${gap.toFixed(1)} m`} short of the edge` : l.why === 'nogrip' ? 'reached the edge with nothing to grab it with' : 'grabbed the edge, but couldn’t pull all that weight up'}.` };
  }
  const line = f.twist ? `Not even a plot twist could save ${inText(Lo, true)}.`
    : m < 1.5 ? `That was close! Physics gave ${them} the edge, just barely.`
      : m < 3 ? `Not bad, but physics sided with ${them}.` : 'Physics saw this coming from the parking lot.';
  return { title, line };
}
/** What would have changed the result: { text, n }, n being the size of the losing side that wins (or null). */
export function rescue(f) {
  const g = gameById[f.test];
  if (!f.loser || g.duel) return null;
  const W = f[f.winner], Lo = f[f.loser], { n, reason } = flipPoint(Lo, W, f.test);
  const names = inText({ ...Lo, n: n || 2 }).replace(/^the /, '');
  // a crowd that won by a mile: the smaller number that would have done it settles more arguments than the score
  const few = f.base.margin >= 3 && W.n > 1 ? flipPoint(W, Lo, f.test).n : null;
  const enough = few && few < W.n ? `Just ${fmtInt(few)} ${inText({ ...W, n: few }).replace(/^the /, '')} would have been enough. ` : '';
  if (n === null) return { n, text: enough + (reason === 'space' ? `No number of ${names} can win this one: only so many ${g.room} ${inText(W, true)}.` : `No number of ${names} can win this one.`) };
  return n > Lo.n ? { n, text: `${enough}It takes ${fmtInt(n)} ${names} to ${g.verb} ${inText(W, true)}.` } : null;
}

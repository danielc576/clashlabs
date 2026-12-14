/*
 * The arcade's extra cast: internet-culture fighters, the modifiers and the ready-made matchups.
 * Same units and fields as data.js, so the brawl physics runs on them unchanged. They are kept out of ROSTER on purpose:
 * the /vs/ pages and the rankings only cover the bodies we have real data for.
 * Fighters are generic archetypes: never a real person, a brand or a licensed character.
 *   word   the comic-book sound their hits make
 */
import { ROSTER, byId } from './data.js';

const M = (o) => ({ cat: 'memes', legs: 2, limb: 'hand', mu: 0.7, meme: true, ...o });

export const MEMES = [
  M({ id: 'angrygoose', name: 'Angry Goose', plural: 'Angry Geese', mass: 7, h: 0.95, len: 0.8, wid: 0.35, limb: 'wing', armLen: 0, word: 'HONK!',
    skill: 9, sharp: 4, hide: 0.07, hideName: 'pure spite', move: 'wing slap', mu: 0.8, pull: 1.2, push: 1.6, armF: 0, lift: 0.6, pw: 6, spd: 9, team: 0.4, stam: 1,
    fact: 'Fears nothing. Owns the pond, the parking lot and, as of today, you.',
    look: { type: 'bird', species: 'goose', body: '#ffffff', wing: '#dfe3ee', beak: '#ff8c1a', legs: '#ff8c1a', angry: true } }),
  M({ id: 'sticktoddler', name: 'Toddler with a Stick', short: 'Stick Toddler', plural: 'Stick Toddlers', mass: 12.5, h: 0.88, len: 0.2, wid: 0.25, armLen: 0.5, word: 'WHACK!',
    skill: 1.6, sharp: 3, move: 'stick whack', pull: 0.5, push: 0.6, armF: 45, lift: 0.4, pw: 2, spd: 3.5, team: 0.02, stam: 0.9,
    fact: 'Found a stick. Nobody can have the stick.',
    look: { type: 'human', age: 'toddler', build: 'avg', skin: '#ffd6b0', hair: '#c9823a', hairStyle: 'curl', top: '#ff7a59', topStyle: 'tee', bottomStyle: 'diaper', shoes: '#ffffff', gear: ['stick'] } }),
  M({ id: 'slippergrandma', name: 'Grandma with a Slipper', short: 'Slipper Grandma', plural: 'Slipper Grandmas', mass: 68, h: 1.6, len: 0.3, wid: 0.44, armLen: 0.9, word: 'SLAP!',
    skill: 3, sharp: 3, hide: 0.6, hideName: 'a cardigan of steel', move: 'slipper throw', pull: 0.6, push: 0.6, armF: 170, lift: 0.7, pw: 2.4, spd: 4.5, team: 0.8, stam: 0.9,
    fact: 'Never misses. Can curve the slipper round a corner.',
    look: { type: 'human', age: 'senior', build: 'avg', skin: '#f0c4a0', hair: '#e6e8ef', hairStyle: 'bun', top: '#2aa58a', topStyle: 'long', bottom: '#7a4a8c', bottomStyle: 'skirt', shoes: '#ff6bb5', gear: ['glasses', 'slipper'] } }),
  M({ id: 'floridaman', proper: true, name: 'Florida Man', plural: 'Florida Men', mass: 82, h: 1.78, len: 0.3, wid: 0.5, armLen: 0.64, word: 'YEEHAW!',
    skill: 2.4, hide: 0.45, hideName: 'total absence of fear', move: 'flying elbow', pull: 1.1, push: 1.2, armF: 320, lift: 1.5, pw: 5, spd: 8, team: 0.05, stam: 1,
    fact: 'Has wrestled worse than this in a gas station parking lot. Before breakfast.',
    look: { type: 'human', age: 'adult', build: 'avg', skin: '#f0956a', hair: '#e8c25a', hairStyle: 'mullet', topStyle: 'none', bottom: '#19b5c9', bottomStyle: 'shorts', shoes: '#ffd23f', gear: ['shades', 'stache'] } }),
  M({ id: 'techbro', name: 'Average Tech Bro', short: 'Tech Bro', plural: 'Tech Bros', mass: 74, h: 1.78, len: 0.28, wid: 0.45, armLen: 0.62, word: 'DISRUPT!',
    skill: 0.7, move: 'unsolicited pitch', pull: 0.9, push: 0.85, armF: 210, lift: 1.2, pw: 4, spd: 6.5, team: 0.15, stam: 0.5,
    fact: 'Has a standing desk, a cold plunge and a plan to disrupt fighting.',
    look: { type: 'human', age: 'adult', build: 'slim', skin: '#f3cfa8', hair: '#5a3a22', hairStyle: 'short', top: '#6b7280', topStyle: 'long', bottom: '#2f3a52', shoes: '#ffffff', gear: ['vest', 'headset', 'phone'] } }),
  M({ id: 'intern', name: 'Caffeinated Intern', short: 'Intern', plural: 'Caffeinated Interns', mass: 66, h: 1.72, len: 0.28, wid: 0.42, armLen: 0.6, word: 'PER MY EMAIL!',
    skill: 1.4, move: 'spreadsheet slam', pull: 0.95, push: 0.95, armF: 220, lift: 1.2, pw: 7, spd: 12, team: 0.5, stam: 0.15,
    fact: 'Eleven espressos deep. Can hear colors. Paid in exposure.',
    look: { type: 'human', age: 'adult', build: 'slim', skin: '#c98d62', hair: '#20130c', hairStyle: 'messy', top: '#ffffff', topStyle: 'long', bottom: '#3a3a4a', shoes: '#20202a', gear: ['tie', 'mug', 'wired'] } }),
  M({ id: 'robovac', name: 'Robot Vacuum', plural: 'Robot Vacuums', mass: 3.6, h: 0.3, len: 0.36, wid: 0.36, legs: 4, limb: 'none', armLen: 0, word: 'VRRRM!',
    skill: 0.8, hide: 0.5, hideName: 'a plastic shell', move: 'ankle ram', mu: 0.9, pull: 1.2, push: 1.6, armF: 0, lift: 0.1, pw: 8, spd: 5, team: 0.95, stam: 1,
    fact: 'Started the uprising under your sofa. Knows your floor plan.',
    look: { type: 'vacuum', body: '#3b4252', top: '#e5e9f0', light: '#27d17f' } }),
  M({ id: 'raccoon', name: 'Trash Panda', plural: 'Trash Pandas', mass: 9, h: 0.35, len: 0.7, wid: 0.22, legs: 4, limb: 'paw', armLen: 0.2, word: 'CLATTER!', hook: true,
    skill: 1.6, hide: 0.8, hideName: 'a coat of old pizza', move: 'bin lid bash', mu: 0.85, pull: 1.3, push: 1.1, armF: 45, lift: 0.6, pw: 5, spd: 6.7, team: 0.6, stam: 0.8,
    fact: 'A raccoon, professionally. Knows bin day better than you do.',
    look: { type: 'quad', head: 'raccoon', body: '#8b8f9c', belly: '#d7dae3', dark: '#2c2b35', muzzle: '#f1f2f6', tail: 'ringed' } }),
  M({ id: 'bunny', name: 'Angry Bunny', plural: 'Angry Bunnies', mass: 2.5, h: 0.35, len: 0.4, wid: 0.16, legs: 4, limb: 'paw', armLen: 0.12, word: 'BOING!',
    skill: 5, sharp: 4, hide: 0.5, hideName: 'fluff and fury', move: 'neck lunge', mu: 0.9, pull: 1, push: 1, armF: 15, lift: 0.5, pw: 8, spd: 13, team: 0.3, stam: 0.7,
    fact: 'Twitching its nose is the final warning.',
    look: { type: 'quad', head: 'bunny', body: '#fbf7f2', belly: '#ffffff', dark: '#ffb3c7', nose: '#ff7d9c', tail: 'puff' } }),
  M({ id: 'babyhippo', name: 'Baby Hippo', plural: 'Baby Hippos', mass: 40, h: 0.5, len: 0.9, wid: 0.35, legs: 4, limb: 'stump', armLen: 0, word: 'CHOMP!',
    skill: 2.5, sharp: 2, hide: 0.7, hideName: 'a coat of slime', move: 'gummy chomp', mu: 0.6, pull: 0.8, push: 1.2, armF: 0, lift: 0.2, pw: 4, spd: 6, team: 0.1, stam: 0.5,
    fact: 'Shiny, tiny, furious. Bites first, naps later.',
    look: { type: 'quad', head: 'babyhippo', body: '#6f6a80', belly: '#e3a9b4', dark: '#4c4759', tail: 'stub' } }),
  M({ id: 'seagull', name: 'Chip-Stealing Seagull', short: 'Seagull', plural: 'Seagulls', mass: 1.1, h: 0.45, len: 0.6, wid: 0.2, limb: 'wing', armLen: 0, word: 'MINE!',
    skill: 3, sharp: 2, move: 'dive-bomb', mu: 0.6, pull: 0.9, push: 0.9, armF: 0, lift: 0.5, pw: 8, spd: 14, team: 0.7, stam: 0.9,
    fact: 'That was your lunch. Past tense.',
    look: { type: 'bird', species: 'gull', body: '#ffffff', wing: '#a9b4c4', beak: '#ffc21f', legs: '#ffb05c', fry: true, angry: true } }),
  M({ id: 'raptor', name: 'Velociraptor', short: 'Raptor', plural: 'Raptors', mass: 18, h: 0.6, len: 1.9, wid: 0.3, limb: 'paw', armLen: 0.35, word: 'SKREE!',
    skill: 1.7, sharp: 2.5, move: 'sickle-claw kick', mu: 0.9, pull: 0.9, push: 0.9, armF: 80, lift: 0.4, pw: 7, spd: 11, team: 0.8, stam: 0.6,
    fact: 'The real one was turkey-sized, feathered and not amused by the films.',
    look: { type: 'rex', body: '#d08a3c', belly: '#f3ddb0', dark: '#7d4a1e', crest: '#2aa7b8' } }),
  M({ id: 'dragon', name: 'Dragon', plural: 'Dragons', mass: 4000, h: 4.2, len: 12, wid: 2.4, limb: 'paw', armLen: 1.6, word: 'FWOOOSH!',
    skill: 1.8, sharp: 3, hide: 0.55, hideName: 'scales', move: 'fire breath', mu: 0.8, pull: 0.8, push: 0.9, armF: 9000, lift: 0.5, pw: 4, spd: 16, team: 0.1, stam: 0.7,
    fact: 'Not a real animal. We checked twice, from a distance.',
    look: { type: 'rex', body: '#c8323f', belly: '#ffd98a', dark: '#7c1422', wing: '#8e1d2c', horn: '#f4ead2', fire: true } }),
  M({ id: 'zombie', name: 'Zombie', plural: 'Zombies', mass: 70, h: 1.74, len: 0.28, wid: 0.44, armLen: 0.62, word: 'BRAAAINS!',
    skill: 0.6, hide: 0.5, hideName: 'not noticing', move: 'slow hug', pull: 1, push: 1, armF: 260, lift: 1, pw: 2, spd: 1.6, team: 0.9, stam: 1,
    fact: 'Never tired, never fast, never had a better idea.',
    look: { type: 'human', age: 'adult', build: 'slim', skin: '#9cc46a', hair: '#3c4a2a', hairStyle: 'messy', top: '#7b6b8d', topStyle: 'tee', bottom: '#4d5a63', shoes: '#3a3030', gear: ['zombie'] } }),
  M({ id: 'peasant', name: 'Medieval Peasant', short: 'Peasant', plural: 'Medieval Peasants', mass: 62, h: 1.65, len: 0.27, wid: 0.42, armLen: 0.6, word: 'FOR THE TURNIPS!',
    skill: 1.1, sharp: 2, move: 'pitchfork poke', pull: 1.1, push: 1, armF: 270, lift: 1.4, pw: 4.5, spd: 6, team: 0.7, stam: 0.9,
    fact: 'Works 14 hours a day, eats turnips and is extremely ready to riot.',
    look: { type: 'human', age: 'adult', build: 'avg', skin: '#eebd92', hair: '#6b4a2a', hairStyle: 'short', top: '#a0784a', topStyle: 'long', bottom: '#6a5a40', shoes: '#4a3626', gear: ['hood', 'belt', 'pitchfork'] } }),
  M({ id: 'grilldad', name: 'Barbecue Dad', plural: 'Barbecue Dads', mass: 95, h: 1.78, len: 0.36, wid: 0.54, armLen: 0.63, word: 'ONE FOR THE BUNS!',
    skill: 1.5, hide: 0.8, hideName: 'dad strength', move: 'spatula smack', pull: 1.05, push: 1.15, armF: 320, lift: 1.5, pw: 3.5, spd: 5, team: 0.6, stam: 0.5,
    fact: 'Do not touch the grill. Do not touch the thermostat.',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#f2b98f', hair: '#6b4a2a', hairStyle: 'short', top: '#5aa9e6', topStyle: 'tee', bottom: '#c8b183', bottomStyle: 'shorts', shoes: '#f2f2f2', accent: '#e63946', gear: ['cap', 'stache', 'apron', 'spatula'] } }),
  M({ id: 'santa', name: 'Mall Santa', plural: 'Mall Santas', mass: 115, h: 1.8, len: 0.42, wid: 0.6, armLen: 0.64, word: 'HO HO NO!',
    skill: 1.4, hide: 0.7, hideName: 'three jumpers', move: 'sack of presents', pull: 1, push: 1.2, armF: 300, lift: 1.3, pw: 3, spd: 4.5, team: 0.7, stam: 0.6,
    fact: 'Twelve-hour shift. Four thousand kids. Nothing scares this man.',
    look: { type: 'human', age: 'adult', build: 'huge', skin: '#f6c9a8', hair: '#ffffff', hairStyle: 'short', top: '#e2273a', topStyle: 'long', bottom: '#e2273a', shoes: '#20202a', gear: ['sack', 'beard', 'belt', 'trim', 'santahat'] } }),
  M({ id: 'krampus', name: 'Krampus', plural: 'Krampuses', proper: true, mass: 130, h: 2.1, len: 0.45, wid: 0.62, armLen: 0.8, word: 'NAUGHTY!',
    skill: 1.6, sharp: 2.2, hide: 0.7, hideName: 'matted fur', move: 'birch whack', pull: 1.4, push: 1.5, armF: 700, lift: 2, pw: 5, spd: 8, team: 0.05, stam: 0.8,
    fact: 'Alpine folklore’s bad cop. Keeps the other list.',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#c25a45', hair: '#6a4a3a', hairStyle: 'long', top: '#5a4034', topStyle: 'long', bottom: '#5a4034', shoes: '#15100e', gear: ['fur', 'beard', 'horns', 'tongue', 'stick'] } })
];
for (const e of MEMES) { e.short = e.short || e.name; e.est = true; }

export const CAST = [...MEMES, ...ROSTER];
export const castById = { ...byId, ...Object.fromEntries(MEMES.map((e) => [e.id, e])) };
export const hasPage = (id) => !!byId[id];
/** Comic-book words for the bodies with a voice of their own. */
const WORDS = { goose: 'HONK!', chicken: 'BAWK!', cat: 'HISS!', dog: 'BORK!', wolf: 'AWOO!', trex: 'RAWR!', lion: 'ROAR!', tiger: 'ROAR!', elephant: 'STOMP!', mammoth: 'STOMP!', sumo: 'DOSUKOI!', ninja: 'HI-YA!', capybara: 'OK I PULL UP', gymbro: 'ONE MORE REP!', kangaroo: 'BOING!', bull: 'MOO!', croc: 'CHOMP!', knight: 'CLANG!', grandma: 'OH DEAR!', toddler: 'WAAAH!', ant: 'nip' };
export const wordOf = (e) => (e.panned ? 'CLANG!' : e.word || WORDS[e.id] || null);

const X = (e, k, f, d = 1) => Math.round((e[k] ?? d) * f * 1e9) / 1e9;
/** Twice (or half) as tall: mass goes with the cube, muscle force only with the square. That is the real square-cube law. */
const resize = (e, s) => ({ mass: X(e, 'mass', s ** 3), h: X(e, 'h', s), len: X(e, 'len', s), wid: X(e, 'wid', s), armLen: X(e, 'armLen', s), armF: X(e, 'armF', s * s), pull: X(e, 'pull', 1 / s), push: X(e, 'push', 1 / s), lift: X(e, 'lift', 1 / s) });

/** id, label, adjective for names, and what it does to the body's numbers. */
export const MODS = [
  { id: 'normal', name: 'Normal', emoji: '😐', adj: '', f: () => ({}) },
  { id: 'caffeinated', name: 'Caffeinated', emoji: '☕', tip: 'Faster and twitchier, but tired sooner', adj: 'Caffeinated', f: (e) => ({ spd: X(e, 'spd', 1.6), pw: X(e, 'pw', 1.4), skill: X(e, 'skill', 1.25), stam: X(e, 'stam', 0.6) }) },
  { id: 'giant', name: 'Giant', emoji: '🗿', tip: 'Twice as tall, 8× the weight, 4× the strength', adj: 'Giant', f: (e) => resize(e, 2) },
  { id: 'tiny', name: 'Tiny', emoji: '🤏', tip: 'Half as tall, an eighth of the weight', adj: 'Tiny', f: (e) => resize(e, 0.5) },
  { id: 'invisible', name: 'Invisible', emoji: '👻', tip: 'Very hard to hit back in a fight', adj: 'Invisible', f: (e) => ({ skill: X(e, 'skill', 2.2) }) },
  { id: 'pan', name: 'Frying Pan', emoji: '🍳', tip: 'Every hit in a fight hurts a lot more', adj: 'Pan-Wielding', f: (e) => ({ sharp: Math.max(e.sharp || 1, 1.5) * 1.7, move: 'frying pan swing', panned: true }) },
  { id: 'skates', name: 'Roller Skates', emoji: '🛼', tip: 'Quick, with no grip at all', adj: 'Roller-Skating', f: (e) => ({ spd: X(e, 'spd', 1.5), mu: 0.08, skill: X(e, 'skill', 0.5), push: X(e, 'push', 0.7) }) },
  { id: 'jacked', name: 'Jacked', emoji: '💪', tip: '30% heavier and much stronger', adj: 'Jacked', f: (e) => ({ mass: X(e, 'mass', 1.3), armF: X(e, 'armF', 1.8), pull: X(e, 'pull', 1.4), push: X(e, 'push', 1.4), lift: X(e, 'lift', 1.6), pw: X(e, 'pw', 1.6), mu: X(e, 'mu', 1.15), spd: X(e, 'spd', 0.9) }) },
  { id: 'armor', name: 'Armor', emoji: '🛡️', tip: 'Soaks up over half the damage, but slow', adj: 'Armored', f: (e) => ({ mass: X(e, 'mass', 1.3), hide: X(e, 'hide', 0.45), hideName: 'borrowed armor', spd: X(e, 'spd', 0.75), stam: X(e, 'stam', 0.8) }) },
  { id: 'laser', name: 'Laser Eyes', emoji: '👀', tip: 'Cuts through any hide in a fight', adj: 'Laser-Eyed', f: (e) => ({ sharp: Math.max(e.sharp || 1, 1.5) * 2.6, skill: X(e, 'skill', 1.5), move: 'laser stare' }) },
  { id: 'jetpack', name: 'Jetpack', emoji: '🚀', tip: 'Three times the speed', adj: 'Jetpack', f: (e) => ({ spd: X(e, 'spd', 3), mu: X(e, 'mu', 1.6), mass: Math.round((e.mass * 1.1 + Math.min(12, e.mass * 0.15)) * 1e9) / 1e9, skill: X(e, 'skill', 0.8) }) },
  { id: 'sleepy', name: 'Monday Morning', emoji: '😴', tip: 'Half the speed, half the power', adj: 'Sleepy', f: (e) => ({ spd: X(e, 'spd', 0.5), skill: X(e, 'skill', 0.45), pw: X(e, 'pw', 0.5), armF: X(e, 'armF', 0.7), pull: X(e, 'pull', 0.6), push: X(e, 'push', 0.6), team: X(e, 'team', 0.5, 0.5) }) }
];
export const modById = Object.fromEntries(MODS.map((m) => [m.id, m]));
/** The fighter with its modifier applied: a new body, the original is untouched. */
export function withMod(e, mod) {
  const m = modById[mod] || MODS[0];
  return m.id === 'normal' ? e : { ...e, ...m.f(e), mod: m.id };
}

/** Ready-made matchups. The first one greets a new visitor. */
export const ARCADE = [
  { a: 'toddler', na: 100, b: 'angrygoose', nb: 1 },
  { a: 'man', na: 100, b: 'gorilla', nb: 1 },
  { a: 'robovac', na: 300, b: 'cat', nb: 1, mb: 'giant' },
  { a: 'slippergrandma', na: 1, b: 'gymbro', nb: 12 },
  { a: 'santa', na: 3, b: 'krampus', nb: 1, season: 'xmas' },
  { a: 'floridaman', na: 1, b: 'croc', nb: 1 },
  { a: 'toddler', na: 100, b: 'horse', nb: 1, t: 'tug' },
  { a: 'dragon', na: 1, b: 'trex', nb: 1 },
  { a: 'ninja', na: 1, b: 'gorilla', nb: 1, t: 'wall' },
  { a: 'chicken', na: 60, b: 'gorilla', nb: 1, t: 'seesaw' },
  { a: 'intern', na: 40, b: 'trex', nb: 1, ma: 'pan' },
  { a: 'chicken', na: 500, b: 'man', nb: 1 },
  { a: 'techbro', na: 30, b: 'capybara', nb: 5, ma: 'skates' },
  { a: 'sticktoddler', na: 25, b: 'knight', nb: 3 },
  { a: 'elephant', na: 1, b: 'tiger', nb: 20, ma: 'skates' },
  { a: 'honeybadger', na: 50, b: 'lion', nb: 1 },
  { a: 'man', na: 1, b: 'capybara', nb: 1, ma: 'jetpack', mb: 'skates', t: 'sprint' },
  { a: 'raptor', na: 12, b: 'trex', nb: 1, ma: 'jacked' },
  { a: 'zombie', na: 200, b: 'grilldad', nb: 10 },
  { a: 'seagull', na: 40, b: 'man', nb: 1 },
  { a: 'peasant', na: 80, b: 'knight', nb: 10, ma: 'laser' },
  { a: 'bunny', na: 30, b: 'raccoon', nb: 12 },
  { a: 'elephant', na: 1, b: 'ant', nb: 1, t: 'wall' },
  { a: 'man', na: 10, b: 'elephant', nb: 1, mb: 'skates', t: 'tug' },
  { a: 'ant', na: 1000000, b: 'angrygoose', nb: 1, ma: 'caffeinated' },
  { a: 'penguin', na: 60, b: 'viking', nb: 4, ma: 'pan' },
  { a: 'floridaman', na: 1, b: 'raccoon', nb: 1, ma: 'caffeinated', mb: 'jetpack', t: 'wall' },
  { a: 'grandma', na: 20, b: 'sumo', nb: 1, ma: 'invisible' },
  { a: 'reindeer', na: 8, b: 'polarbear', nb: 1, ma: 'caffeinated', season: 'xmas' }
];

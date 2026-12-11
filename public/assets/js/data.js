/*
 * The ClashLabs roster: every fighter's body data, strength estimates and 3D look.
 * Shared by the browser (app) and Node (scripts/build.mjs), so published pages and
 * live results never drift apart.
 *
 * Units: mass kg · h (standing height to top of head) m · len/wid (footprint) m · armLen m
 *        mu      ground traction coefficient (how hard it can push/pull before its feet slip, × body weight)
 *        pull    peak horizontal pull from muscle, × body weight (rope / harness)
 *        push    peak horizontal push from muscle, × body weight
 *        armF    force at the hand/paw in an arm-wrestling position, N
 *        lift    heaviest load it can raise off the ground, × body weight
 *        pw      mechanical power it can hold for ~30 s while pulling, W per kg of body mass
 *        spd     top running speed, m/s
 *        team    coordination 0..1 (drives the group-effort loss; 1 = perfect teamwork)
 *        stam    share of peak force still available after ~20 s of max effort, 0..1
 *        limb    what it would arm-wrestle with: hand | paw | trunk | tiny | wing | hoof | stump | flipper | none
 *        skill   fighting technique for the brawl, × how often hits land and miss (default 1; trained fighters, and the ferocity of the honey badger and the leopard (it out-fights the faster cheetah); an estimate)
 *        sleigh  pulls Santa's sleigh at the truck pull, on snow, instead of the usual vehicle (the reindeer)
 *        hook    claws that catch an edge (the wall run's lip): cats and bears; hands and trunks always can
 *        cling   sticky feet: walks straight up the wall (the ant)
 *        burst   seconds a sprinter holds top speed before it starts to tire (default 8; ambush hunters less)
 *        sharp   brawl damage × for a weapon that puts the force on a small area (P = F/A): default 1.5 for claws and teeth;
 *                set for horns and tusks, with `weapon` (its name in the explanation) and `move` (the name of its attack)
 *        hide    share of brawl damage that gets through thick skin or bony plates (default 1; plate armour 0.5), with `hideName`
 * Masses for armoured fighters include their kit. Strength multipliers are estimates calibrated against
 * published measurements where they exist (see methodology.html); `est: true` marks especially uncertain ones.
 */

export const CATEGORIES = [
  { id: 'people', name: 'People', emoji: '🧑' },
  { id: 'fighters', name: 'Fighters', emoji: '🥊' },
  { id: 'critters', name: 'Critters', emoji: '🐔' },
  { id: 'wild', name: 'Wild', emoji: '🐺' },
  { id: 'giants', name: 'Giants', emoji: '🐘' }
];

const H = (o) => ({ cat: 'people', legs: 2, limb: 'hand', mu: 0.7, ...o });
const F = (o) => ({ cat: 'fighters', legs: 2, limb: 'hand', mu: 0.75, ...o });

export const ROSTER = [
  // ---------- People ----------
  H({ id: 'toddler', name: 'Toddler', plural: 'Toddlers', mass: 12.5, h: 0.88, len: 0.2, wid: 0.25, armLen: 0.3,
    pull: 0.5, push: 0.5, armF: 25, lift: 0.4, pw: 1.6, spd: 2.5, team: 0.05, stam: 0.45,
    fact: 'A 2-year-old: 12.5 kg of pure chaos. The lowest team coordination of anyone in the lab.',
    look: { type: 'human', age: 'toddler', build: 'avg', skin: '#ffd6b0', hair: '#e0a84a', hairStyle: 'curl', top: '#7fd0ff', topStyle: 'tee', bottomStyle: 'diaper', shoes: '#ffffff' } }),
  H({ id: 'kid', name: 'Kid (8 yrs)', short: 'Kid', plural: 'Kids', mass: 26, h: 1.28, len: 0.22, wid: 0.32, armLen: 0.45,
    pull: 0.85, push: 0.8, armF: 75, lift: 0.8, pw: 3.2, spd: 5.5, team: 0.35, stam: 0.7,
    fact: "An 8-year-old weighs about 26 kg, and their grip is roughly a third of an adult's.",
    look: { type: 'human', age: 'kid', build: 'avg', skin: '#f3c9a0', hair: '#2b1a10', hairStyle: 'short', top: '#ffd23f', topStyle: 'tee', bottom: '#3a6ddc', bottomStyle: 'shorts', shoes: '#ff5a3c', gear: ['cap'], accent: '#ff5a3c' } }),
  H({ id: 'grandma', name: 'Grandma', plural: 'Grandmas', mass: 68, h: 1.6, len: 0.3, wid: 0.44, armLen: 0.58,
    pull: 0.5, push: 0.45, armF: 110, lift: 0.6, pw: 1.8, spd: 3, team: 0.8, stam: 0.6,
    fact: 'Grip strength drops by about a third between age 30 and 75 (Dodds et al., 2014). Teamwork and determination, apparently, do not.',
    look: { type: 'human', age: 'senior', build: 'avg', skin: '#f0c4a0', hair: '#e6e8ef', hairStyle: 'bun', top: '#a05cc8', topStyle: 'long', bottom: '#5e4a86', bottomStyle: 'skirt', shoes: '#5a3a2a', gear: ['glasses', 'cardigan'] } }),
  H({ id: 'man', name: 'Average Man', short: 'Man', plural: 'Men', mass: 80, h: 1.75, len: 0.3, wid: 0.48, armLen: 0.62,
    pull: 1.0, push: 0.9, armF: 250, lift: 1.3, pw: 4, spd: 7.5, team: 0.55, stam: 0.75,
    fact: 'Our average man: 80 kg, 1.75 m, no special training. Most of the internet thinks 100 of him can do anything.',
    look: { type: 'human', age: 'adult', build: 'avg', skin: '#e8b48a', hair: '#4a2f1d', hairStyle: 'short', top: '#4f7cff', topStyle: 'tee', bottom: '#2d3a5c', shoes: '#f2f2f2' } }),
  H({ id: 'woman', name: 'Average Woman', short: 'Woman', plural: 'Women', mass: 66, h: 1.63, len: 0.28, wid: 0.42, armLen: 0.57,
    pull: 0.95, push: 0.85, armF: 150, lift: 1.1, pw: 3.4, spd: 6.5, team: 0.62, stam: 0.8,
    fact: 'Our average woman: 66 kg, 1.63 m. Women typically keep more of their strength over long efforts than men do.',
    look: { type: 'human', age: 'adult', build: 'slim', skin: '#c98d62', hair: '#20130c', hairStyle: 'ponytail', top: '#ff6b9a', topStyle: 'tee', bottom: '#33335a', shoes: '#ffffff' } }),
  H({ id: 'gymbro', name: 'Gym Bro', plural: 'Gym Bros', mass: 88, h: 1.8, len: 0.32, wid: 0.54, armLen: 0.66,
    pull: 1.1, push: 1.0, armF: 380, lift: 2.0, pw: 5.2, spd: 7.5, team: 0.25, stam: 0.6, mu: 0.75,
    fact: 'Strong, very hydrated, and focused on his own set. Gym bros score low on teamwork.',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#f1c29c', hair: '#3a2614', hairStyle: 'short', top: '#9b5cff', topStyle: 'tank', bottom: '#2a2a3c', bottomStyle: 'shorts', shoes: '#ffffff', gear: ['cap'], capBack: true, accent: '#1f1f2b' } }),

  // ---------- Fighters ----------
  F({ id: 'mma', skill: 1.5, name: 'MMA Heavyweight', short: 'MMA Fighter', plural: 'MMA Heavyweights', mass: 110, h: 1.9, len: 0.34, wid: 0.56, armLen: 0.7,
    pull: 1.2, push: 1.2, armF: 450, lift: 2.2, pw: 7, spd: 8.5, team: 0.5, stam: 0.8,
    fact: 'The MMA heavyweight division tops out at 120 kg (265 lb). Strength, cardio and grappling, but not built for pulling trucks.',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#d9a07a', hair: '#1c1c1c', hairStyle: 'buzz', topStyle: 'none', bottom: '#d6333f', bottomStyle: 'shorts', shoes: '#d9a07a', gear: ['gloves', 'beard'], accent: '#24242c' } }),
  F({ id: 'lineman', name: 'Football Lineman', short: 'Lineman', plural: 'Football Linemen', mass: 145, h: 1.93, len: 0.38, wid: 0.62, armLen: 0.72,
    pull: 1.2, push: 1.45, armF: 520, lift: 2.4, pw: 7.2, spd: 8, mu: 0.9, team: 0.85, stam: 0.6,
    fact: 'Pro offensive linemen average about 140 kg, wear cleats for grip, and train by driving weighted sleds. Five of them block as one unit on every play.',
    look: { type: 'human', age: 'adult', build: 'huge', skin: '#a86b4a', top: '#d62f3a', topStyle: 'tee', bottom: '#f2f2f2', shoes: '#1f1f2b', gear: ['footballhelm', 'pads'], helm: '#d62f3a', accent: '#ffd23f' } }),
  F({ id: 'sumo', skill: 1.2, name: 'Sumo Wrestler', plural: 'Sumo Wrestlers', mass: 160, h: 1.84, len: 0.42, wid: 0.62, armLen: 0.7,
    pull: 1.0, push: 1.4, armF: 430, lift: 1.8, pw: 5.6, spd: 6.5, mu: 1.0, team: 0.6, stam: 0.6,
    fact: 'Top-division sumo wrestlers average about 160 kg. The ring they fight in is only 4.55 m across.',
    look: { type: 'human', age: 'adult', build: 'huge', skin: '#f0c19a', hair: '#141414', hairStyle: 'topknot', topStyle: 'none', bottom: '#2b2b6e', bottomStyle: 'mawashi', shoes: '#f0c19a' } }),
  F({ id: 'strongman', name: 'Strongman', plural: 'Strongmen', mass: 165, h: 1.95, len: 0.4, wid: 0.62, armLen: 0.74,
    pull: 1.4, push: 1.25, armF: 650, lift: 2.8, pw: 8.4, spd: 7, mu: 0.85, team: 0.6, stam: 0.75,
    fact: 'Elite strongmen deadlift over 450 kg and pull trucks and airplanes in competition.',
    look: { type: 'human', age: 'adult', build: 'huge', skin: '#f2c6a0', hair: '#7a3b12', hairStyle: 'short', top: '#1f1f2b', topStyle: 'tank', bottom: '#30304a', shoes: '#1f1f2b', gear: ['beard', 'belt'] } }),
  F({ id: 'viking', skill: 1.3, name: 'Viking Warrior', short: 'Viking', plural: 'Vikings', mass: 95, h: 1.78, len: 0.34, wid: 0.56, armLen: 0.66,
    pull: 1.1, push: 1.1, armF: 330, lift: 1.9, pw: 5.2, spd: 7, team: 0.75, stam: 0.8,
    fact: 'Vikings fought in tight shield walls, so teamwork was a survival skill. Shield, mail and axe added about 15 kg (included here).',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#f2c6a0', hair: '#d89a3a', hairStyle: 'long', top: '#4f6a3a', topStyle: 'long', bottom: '#4a3a2a', shoes: '#5a3a22', gear: ['vikinghelm', 'beard', 'braids', 'fur', 'shield', 'axe'], accent: '#b43a2a' } }),
  F({ id: 'knight', skill: 1.3, name: 'Armoured Knight', short: 'Knight', plural: 'Knights', mass: 108, h: 1.78, len: 0.34, wid: 0.56, armLen: 0.66,
    pull: 0.85, push: 0.9, armF: 300, lift: 1.3, pw: 3.2, spd: 6, team: 0.6, stam: 0.55, mu: 0.75,
    fact: 'A 15th-century suit of plate weighed 25 to 30 kg, and moving in it takes about twice the energy (Askew et al., 2011).',
    look: { type: 'human', age: 'adult', build: 'athletic', skin: '#f0c19a', top: '#8f9aab', topStyle: 'long', bottom: '#8f9aab', gear: ['plate', 'knighthelm', 'shield', 'sword'], shieldShape: 'rect', accent: '#d62f3a' } }),
  F({ id: 'ninja', skill: 1.5, name: 'Ninja', plural: 'Ninjas', mass: 65, h: 1.65, len: 0.3, wid: 0.44, armLen: 0.6,
    pull: 1.05, push: 1.0, armF: 220, lift: 1.6, pw: 6.4, spd: 8.5, team: 0.7, stam: 0.85, mu: 0.8,
    fact: 'Light, fast and silent. In a pure strength test, though, weighing 65 kg is a real problem.',
    look: { type: 'human', age: 'adult', build: 'slim', skin: '#e8b48a', top: '#1c1d26', topStyle: 'long', bottom: '#1c1d26', shoes: '#1c1d26', gear: ['ninjamask'], accent: '#e63946' } }),
  F({ id: 'gladiator', skill: 1.4, name: 'Roman Gladiator', short: 'Gladiator', plural: 'Gladiators', mass: 100, h: 1.68, len: 0.34, wid: 0.56, armLen: 0.64,
    pull: 1.1, push: 1.15, armF: 380, lift: 1.9, pw: 5.6, spd: 7, team: 0.45, stam: 0.8,
    fact: 'Bones from a gladiator cemetery in Ephesus point to a barley-and-beans diet: a layer of fat protected them in the arena (Lösch et al., 2014).',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#c98d62', hair: '#2b1a10', hairStyle: 'buzz', topStyle: 'none', bottom: '#8a3b2a', bottomStyle: 'shorts', shoes: '#6b3f22', gear: ['gladhelm', 'straps', 'tunic', 'shield', 'sword'], shieldShape: 'rect', accent: '#c0392b' } }),
  F({ id: 'firefighter', name: 'Firefighter', plural: 'Firefighters', mass: 105, h: 1.82, len: 0.34, wid: 0.56, armLen: 0.66,
    pull: 1.0, push: 0.95, armF: 300, lift: 1.6, pw: 4.8, spd: 5.5, team: 0.85, stam: 0.75,
    fact: 'Turnout gear and a breathing tank add about 20 kg (included here). Fire crews train to drag hoses and people as a team.',
    look: { type: 'human', age: 'adult', build: 'big', skin: '#d9a07a', top: '#c9a15a', topStyle: 'coat', bottom: '#c9a15a', shoes: '#1a1a1a', gear: ['firehelm', 'stripes', 'tank', 'mitts'] } }),

  // ---------- Critters ----------
  { id: 'ant', cling: true, name: 'Ant', plural: 'Ants', cat: 'critters', mass: 0.000003, h: 0.004, len: 0.01, wid: 0.003, legs: 6, limb: 'none', armLen: 0,
    mu: 5, pull: 8, push: 4, armF: 0, lift: 20, pw: 6, spd: 0.3, team: 0.92, stam: 0.95, est: true,
    fact: 'Ants carry loads many times their weight, and groups steer heavy loads together with real coordination (Gelblum et al., 2015).',
    look: { type: 'insect', body: '#7a2a1a', leg: '#3a140c' } },
  { id: 'chicken', name: 'Chicken', plural: 'Chickens', cat: 'critters', mass: 2.5, h: 0.45, len: 0.38, wid: 0.2, legs: 2, limb: 'wing', armLen: 0,
    mu: 0.6, pull: 0.9, push: 0.8, armF: 0, lift: 0.5, pw: 3, spd: 4, team: 0.1, stam: 0.6,
    fact: "Chickens are among the closest living relatives of T. rex, and they still can't agree on anything.",
    look: { type: 'bird', species: 'chicken', body: '#fff6e6', wing: '#f3e3c6', beak: '#ffb627', legs: '#ff9f1c', comb: '#ff3b3b' } },
  { id: 'goose', name: 'Goose', plural: 'Geese', cat: 'critters', mass: 5, h: 0.85, len: 0.75, wid: 0.3, legs: 2, limb: 'wing', armLen: 0,
    mu: 0.55, pull: 0.9, push: 1.0, armF: 0, lift: 0.5, pw: 4, spd: 4.5, team: 0.45, stam: 0.75,
    fact: 'Geese are fiercely territorial and will charge animals many times their size.',
    look: { type: 'bird', species: 'goose', body: '#f6f6f8', wing: '#dcdee8', beak: '#ff8c1a', legs: '#ff8c1a' } },
  { id: 'ostrich', name: 'Ostrich', plural: 'Ostriches', cat: 'critters', mass: 110, h: 2.4, len: 1.2, wid: 0.6, legs: 2, limb: 'wing', armLen: 0,
    mu: 0.75, pull: 1.0, push: 1.1, armF: 0, lift: 0.4, pw: 6, spd: 19, team: 0.35, stam: 0.85,
    fact: 'The fastest animal on two legs: about 70 km/h in a sprint, and around 50 km/h held for kilometres. Its forward kick is strong enough to fend off lions.',
    look: { type: 'bird', species: 'ostrich', body: '#2a2630', wing: '#2a2630', tail: '#f7f4ee', neckCol: '#f0b8a8', beak: '#f2c9a0', legs: '#f0b8a8' } },
  { id: 'cat', hook: true, name: 'House Cat', short: 'Cat', plural: 'House Cats', cat: 'critters', mass: 4.5, h: 0.32, len: 0.46, wid: 0.13, legs: 4, limb: 'paw', armLen: 0.16,
    mu: 0.9, pull: 1.1, push: 1.0, armF: 22, lift: 0.6, pw: 5, spd: 13, burst: 3, team: 0.02, stam: 0.3,
    fact: 'Cats sprint at about 48 km/h, but only in short bursts. Getting them to work together is the original "herding cats".',
    look: { type: 'quad', head: 'cat', body: '#f2a14a', belly: '#fff0d8', dark: '#c9741f', nose: '#ff8fa3', eye: '#3bbf6a', tail: 'thin', legLen: 0.36, bodyL: 1.25, bodyW: 0.2, bodyH: 0.19, headR: 0.24, neck: 0.08, neckTilt: 0.5, legR: 0.06, extras: ['stripes', 'whiskers'] } },
  { id: 'dog', name: 'Dog', plural: 'Dogs', cat: 'critters', mass: 32, h: 0.75, len: 0.95, wid: 0.3, legs: 4, limb: 'paw', armLen: 0.35,
    mu: 0.85, pull: 1.5, push: 0.9, armF: 60, lift: 0.5, pw: 6, spd: 11, team: 0.65, stam: 0.85,
    fact: 'A 32 kg Labrador-sized dog. Working dogs can haul loads many times their weight on wheels or snow, where the load rolls or slides easily.',
    look: { type: 'quad', head: 'dog', body: '#e8b860', belly: '#f6dca4', dark: '#b9873a', ears: 'floppy', tail: 'thin', legLen: 0.46, bodyL: 1.1, bodyW: 0.21, bodyH: 0.2, headR: 0.22, neck: 0.1, neckTilt: 0.55, legR: 0.065, extras: ['collar'], accent: '#2e9bff' } },
  { id: 'capybara', name: 'Capybara', plural: 'Capybaras', cat: 'critters', mass: 55, h: 0.62, len: 1.2, wid: 0.4, legs: 4, limb: 'paw', armLen: 0.25,
    mu: 0.7, pull: 0.9, push: 0.9, armF: 100, lift: 0.4, pw: 3, spd: 9.5, team: 0.6, stam: 0.6,
    fact: "The world's largest rodent, and the calmest animal in the lab. Everyone wants to be on its team.",
    look: { type: 'quad', head: 'capy', body: '#a86f43', belly: '#b98256', dark: '#7c4e2b', nose: '#3a2418', tail: 'none', legLen: 0.28, bodyL: 1.5, bodyW: 0.3, bodyH: 0.3, headR: 0.26, neck: 0.04, neckTilt: 0.25, legR: 0.07, extras: ['fur'] } },
  { id: 'penguin', name: 'Emperor Penguin', short: 'Penguin', plural: 'Emperor Penguins', cat: 'critters', mass: 30, h: 1.1, len: 0.45, wid: 0.4, legs: 2, limb: 'flipper', armLen: 0,
    mu: 0.5, pull: 0.6, push: 0.7, armF: 0, lift: 0.3, pw: 2, spd: 2.5, team: 0.92, stam: 0.75,
    fact: 'Emperor penguins survive the Antarctic winter by huddling in thousands. The best team players in the lab.',
    look: { type: 'penguin', species: 'penguin', body: '#1c2233', belly: '#f7f7f2', beak: '#ff9f1c', legs: '#ff9f1c', accent: '#ffc233' } },
  { id: 'honeybadger', skill: 1.5, hook: true, hide: 0.7, hideName: 'loose 6 mm hide', name: 'Honey Badger', plural: 'Honey Badgers', cat: 'critters', mass: 9, h: 0.3, len: 0.75, wid: 0.2, legs: 4, limb: 'paw', armLen: 0.14,
    mu: 0.9, pull: 1.5, push: 1.3, armF: 55, lift: 0.6, pw: 5, spd: 8.5, team: 0.1, stam: 0.9, est: true,
    fact: 'Its skin is about 6 mm thick at the neck and so loose it can twist round inside it and bite back. Honey badgers raid beehives, dig with huge claws and stand up to lions, always alone.',
    look: { type: 'quad', head: 'badger', body: '#232027', belly: '#232027', dark: '#151318', back: '#dedbd3', nose: '#0e0d10', tail: 'thin', legLen: 0.32, bodyL: 1.9, bodyW: 0.3, bodyH: 0.27, headR: 0.24, neck: 0.04, neckTilt: 0.3, legR: 0.085, extras: ['badgerback', 'fur'] } },
  { id: 'shoebill', sharp: 1.5, weapon: 'A hooked bill', move: 'bill strike', name: 'Shoebill', plural: 'Shoebills', cat: 'critters', mass: 5.6, h: 1.2, len: 0.6, wid: 0.35, legs: 2, limb: 'wing', armLen: 0,
    mu: 0.55, pull: 0.8, push: 0.9, armF: 0, lift: 0.4, pw: 3, spd: 3.5, team: 0.05, stam: 0.6,
    fact: 'A 1.2 m tall stork that stands still for hours, then lunges with a hooked bill over 20 cm long and catches lungfish and even baby crocodiles. It weighs only about 5.6 kg.',
    look: { type: 'bird', species: 'shoebill', body: '#8d99a6', wing: '#76828f', beak: '#cdb98c', legs: '#3d4249' } },
  { id: 'cassowary', sharp: 1.8, weapon: 'A 12 cm dagger claw', move: 'dagger-claw kick', name: 'Cassowary', plural: 'Cassowaries', cat: 'critters', mass: 55, h: 1.7, len: 1.0, wid: 0.5, legs: 2, limb: 'wing', armLen: 0,
    mu: 0.8, pull: 1.0, push: 1.3, armF: 0, lift: 0.4, pw: 6, spd: 14, team: 0.05, stam: 0.6, est: true,
    fact: 'Often called the most dangerous bird: each inner toe carries a dagger claw up to 12 cm long, and it kicks with both feet at once. Big females weigh about 55 kg and run 50 km/h through rainforest (Kofron, 1999, studied 221 attacks in Queensland).',
    look: { type: 'bird', species: 'cassowary', body: '#1c1a22', wing: '#1c1a22', neckCol: '#2f86d8', casque: '#a07a4a', wattle: '#e0303c', beak: '#2a2830', legs: '#6b6a72' } },

  // ---------- Wild ----------
  { id: 'wolf', name: 'Gray Wolf', short: 'Wolf', plural: 'Wolves', cat: 'wild', mass: 40, h: 0.85, len: 1.2, wid: 0.32, legs: 4, limb: 'paw', armLen: 0.4,
    mu: 0.9, pull: 1.6, push: 1.1, armF: 90, lift: 0.6, pw: 7, spd: 15, team: 0.75, stam: 0.9,
    fact: 'Wolves can trot tens of kilometres a day and hunt as coordinated packs. Elite stamina and teamwork.',
    look: { type: 'quad', head: 'wolf', body: '#8d96a8', belly: '#e3e6ed', dark: '#5d6578', eye: '#e0a826', ears: 'pointy', tail: 'bushy', legLen: 0.42, bodyL: 1.35, bodyW: 0.19, bodyH: 0.2, headR: 0.19, neck: 0.1, neckTilt: 0.5, legR: 0.06, extras: ['fur'] } },
  { id: 'reindeer', sleigh: true, sharp: 1.5, weapon: 'Antlers', move: 'antler charge', name: 'Reindeer', plural: 'Reindeer', cat: 'wild', mass: 120, h: 1.5, len: 1.9, wid: 0.55, legs: 4, limb: 'hoof', armLen: 0,
    mu: 0.75, pull: 0.9, push: 0.8, armF: 0, lift: 0.4, pw: 4, spd: 17, team: 0.8, stam: 0.85,
    fact: 'The only deer where females grow antlers too. Reindeer have pulled sleds across the Arctic for centuries, run at about 60 km/h, and their wide hooves work like snowshoes.',
    look: { type: 'quad', head: 'deer', body: '#8a6446', belly: '#e9dcc4', dark: '#4e3826', muzzle: '#d9c6a8', nose: '#2a1d16', tail: 'stub', legLen: 0.5, bodyL: 1.2, bodyW: 0.19, bodyH: 0.2, headR: 0.16, neck: 0.22, neckTilt: 0.75, legR: 0.055, extras: ['hooves', 'ruff', 'bells'], accent: '#d62839' } },
  { id: 'kangaroo', skill: 1.2, name: 'Boxing Kangaroo', short: 'Kangaroo', plural: 'Kangaroos', cat: 'wild', mass: 85, h: 1.6, len: 1.2, wid: 0.45, legs: 2, limb: 'paw', armLen: 0.45,
    mu: 0.7, pull: 0.9, push: 1.4, armF: 300, lift: 1.0, pw: 6, spd: 15, team: 0.3, stam: 0.85,
    fact: 'Red kangaroos hop at up to about 56 km/h, lean on their tail like a fifth leg, and really do box each other.',
    look: { type: 'roo', body: '#c2643a', belly: '#ecc9a5', dark: '#8f4424', gloves: '#e63946' } },
  { id: 'chimp', name: 'Chimpanzee', short: 'Chimp', plural: 'Chimpanzees', cat: 'wild', mass: 55, h: 1.2, len: 0.7, wid: 0.45, legs: 4, limb: 'hand', armLen: 0.7,
    mu: 0.8, pull: 1.5, push: 1.2, armF: 480, lift: 1.8, pw: 5, spd: 11, team: 0.55, stam: 0.55,
    fact: 'A 2017 study found chimp muscle produces about 1.35× the force of human muscle (O\'Neill et al., PNAS), not the "5×" of popular myth.',
    look: { type: 'ape', species: 'chimp', fur: '#3a2a22', face: '#e0b892' } },
  { id: 'gorilla', name: 'Silverback Gorilla', short: 'Gorilla', plural: 'Gorillas', cat: 'wild', mass: 160, h: 1.65, len: 1.0, wid: 0.8, legs: 4, limb: 'hand', armLen: 0.95,
    mu: 0.8, pull: 1.4, push: 1.3, armF: 1600, lift: 2.5, pw: 4, spd: 11, team: 0.6, stam: 0.5, est: true,
    fact: 'Silverbacks weigh 140 to 200 kg. The popular "10 times stronger than a human" claim has never been measured.',
    look: { type: 'ape', species: 'gorilla', fur: '#2e2e38', back: '#9a9eab', face: '#4a4a56' } },
  { id: 'lion', hook: true, name: 'Lion', plural: 'Lions', cat: 'wild', mass: 190, h: 1.2, len: 2.0, wid: 0.6, legs: 4, limb: 'paw', armLen: 0.75,
    mu: 0.9, pull: 1.3, push: 1.2, armF: 1200, lift: 1.2, pw: 5, spd: 22, team: 0.65, stam: 0.4,
    fact: 'The only truly social big cat. Prides hunt as a team, but lions are sprinters with little stamina.',
    look: { type: 'quad', head: 'cat', body: '#e3aa55', belly: '#f4d699', dark: '#a86b26', mane: '#9a4f18', nose: '#6b3a2a', eye: '#c98a1a', tail: 'tuft', legLen: 0.42, bodyL: 1.5, bodyW: 0.22, bodyH: 0.22, headR: 0.2, neck: 0.1, neckTilt: 0.5, legR: 0.075, earR: 0.22, extras: ['mane'] } },
  { id: 'tiger', hook: true, name: 'Bengal Tiger', short: 'Tiger', plural: 'Tigers', cat: 'wild', mass: 220, h: 1.1, len: 2.2, wid: 0.6, legs: 4, limb: 'paw', armLen: 0.8,
    mu: 0.9, pull: 1.4, push: 1.2, armF: 1350, lift: 1.3, pw: 5, spd: 18, team: 0.05, stam: 0.4,
    fact: 'The largest cat species. Bengal males average around 220 kg, and they hunt alone.',
    look: { type: 'quad', head: 'cat', body: '#f2892a', belly: '#fff3e2', dark: '#22160f', nose: '#e88a8a', eye: '#d9a520', tail: 'thin', legLen: 0.4, bodyL: 1.6, bodyW: 0.22, bodyH: 0.22, headR: 0.21, neck: 0.1, neckTilt: 0.5, legR: 0.075, earR: 0.22, extras: ['tigerstripes', 'whiskers'] } },
  { id: 'cheetah', name: 'Cheetah', plural: 'Cheetahs', cat: 'wild', mass: 50, h: 0.9, len: 1.3, wid: 0.25, legs: 4, limb: 'paw', armLen: 0.45,
    mu: 0.95, pull: 1.1, push: 1.0, armF: 260, lift: 0.6, pw: 7, spd: 26, team: 0.3, stam: 0.2,
    fact: 'GPS collars clocked wild cheetahs at 25.9 m/s (93 km/h), accelerating at up to 13 m/s² (Wilson et al., 2013). They run out of breath within about 30 seconds.',
    look: { type: 'quad', head: 'cat', body: '#ecbd63', belly: '#fff3dc', dark: '#2a1c12', nose: '#2a1d22', eye: '#c98a1a', tail: 'thin', legLen: 0.5, bodyL: 1.35, bodyW: 0.16, bodyH: 0.17, headR: 0.17, neck: 0.1, neckTilt: 0.5, legR: 0.05, earR: 0.2, extras: ['spots', 'tears', 'whiskers'] } },
  { id: 'jaguar', hook: true, sharp: 1.7, weapon: 'A skull-piercing bite', move: 'skull bite', name: 'Jaguar', plural: 'Jaguars', cat: 'wild', mass: 95, h: 0.85, len: 1.85, wid: 0.5, legs: 4, limb: 'paw', armLen: 0.6,
    mu: 0.9, pull: 1.4, push: 1.2, armF: 600, lift: 1.4, pw: 5, spd: 17, burst: 4, team: 0.05, stam: 0.45, est: true,
    fact: 'Pound for pound the strongest bite of any big cat (Guinness World Records): jaguars often kill with one bite through the skull. Big males weigh about 95 kg and hunt alone.',
    look: { type: 'quad', head: 'cat', body: '#e09a3e', belly: '#fbeed6', dark: '#2a1c12', nose: '#c07a6a', eye: '#d9b020', tail: 'thin', legLen: 0.36, bodyL: 1.6, bodyW: 0.25, bodyH: 0.24, headR: 0.23, neck: 0.08, neckTilt: 0.45, legR: 0.085, earR: 0.2, extras: ['spots', 'rosettes', 'whiskers'] } },
  { id: 'leopard', hook: true, skill: 1.2, name: 'Leopard', plural: 'Leopards', cat: 'wild', mass: 60, h: 0.7, len: 1.5, wid: 0.4, legs: 4, limb: 'paw', armLen: 0.5,
    mu: 0.9, pull: 1.4, push: 1.1, armF: 400, lift: 1.6, pw: 5, spd: 16, burst: 4, team: 0.05, stam: 0.45, est: true,
    fact: 'Leopards haul kills heavier than themselves up into trees, out of reach of lions and hyenas. Males weigh about 60 kg and sprint at about 58 km/h.',
    look: { type: 'quad', head: 'cat', body: '#e8b456', belly: '#fbf0da', dark: '#2a1c12', nose: '#c07a6a', eye: '#a8c040', tail: 'thin', legLen: 0.38, bodyL: 1.5, bodyW: 0.21, bodyH: 0.21, headR: 0.21, neck: 0.08, neckTilt: 0.45, legR: 0.07, earR: 0.19, extras: ['spots', 'rosettes', 'dense', 'whiskers'] } },
  { id: 'grizzly', hook: true, name: 'Grizzly Bear', short: 'Grizzly', plural: 'Grizzly Bears', cat: 'wild', mass: 270, h: 1.15, len: 2.0, wid: 0.9, legs: 4, limb: 'paw', armLen: 0.8,
    mu: 0.9, pull: 1.2, push: 1.3, armF: 1500, lift: 1.5, pw: 5, spd: 15, team: 0.1, stam: 0.6, est: true,
    fact: 'Grizzlies can run about 55 km/h and flip boulders looking for food. They are also strictly solo workers.',
    look: { type: 'quad', head: 'bear', body: '#7e5230', belly: '#a8774c', dark: '#5a3820', muzzle: '#c49a6c', tail: 'stub', legLen: 0.36, bodyL: 1.45, bodyW: 0.3, bodyH: 0.28, headR: 0.22, neck: 0.06, neckTilt: 0.35, legR: 0.1, extras: ['hump', 'fur'] } },
  { id: 'polarbear', hook: true, name: 'Polar Bear', plural: 'Polar Bears', cat: 'wild', mass: 450, h: 1.5, len: 2.4, wid: 1.0, legs: 4, limb: 'paw', armLen: 0.9,
    mu: 0.85, pull: 1.1, push: 1.2, armF: 2100, lift: 1.3, pw: 4, spd: 11, team: 0.1, stam: 0.5, est: true,
    fact: 'The largest land carnivore: males weigh 350 to 700 kg. Furry, bumpy foot pads give them grip on ice.',
    look: { type: 'quad', head: 'bear', body: '#f4f2ec', belly: '#e6e2d6', dark: '#c9c5b6', muzzle: '#f4f2ec', tail: 'stub', legLen: 0.36, bodyL: 1.55, bodyW: 0.29, bodyH: 0.27, headR: 0.2, neck: 0.14, neckTilt: 0.45, legR: 0.1, extras: ['fur'] } },

  { id: 'panda', hook: true, name: 'Giant Panda', short: 'Panda', plural: 'Giant Pandas', cat: 'wild', mass: 110, h: 0.95, len: 1.6, wid: 0.65, legs: 4, limb: 'paw', armLen: 0.7,
    mu: 0.85, pull: 1.1, push: 1.1, armF: 750, lift: 1.0, pw: 3, spd: 8, team: 0.05, stam: 0.4, est: true,
    fact: 'Pandas eat bamboo for 10 to 16 hours a day and have one of the strongest bites of any carnivore for their size. Strictly solo animals.',
    look: { type: 'quad', head: 'bear', body: '#f6f4ee', belly: '#f6f4ee', dark: '#1d1b22', legCol: '#1d1b22', muzzle: '#f6f4ee', nose: '#1d1b22', tail: 'stub', legLen: 0.34, bodyL: 1.35, bodyW: 0.3, bodyH: 0.28, headR: 0.25, neck: 0.06, neckTilt: 0.35, legR: 0.1, extras: ['panda', 'fur'] } },
  { id: 'croc', sharp: 2, weapon: 'Teeth', move: 'bite', hide: 0.6, hideName: 'bony armour', name: 'Saltwater Crocodile', short: 'Crocodile', plural: 'Saltwater Crocodiles', cat: 'wild', mass: 500, h: 0.6, len: 4.6, wid: 0.6, legs: 4, limb: 'stump', armLen: 0,
    mu: 0.6, pull: 0.8, push: 0.9, armF: 0, lift: 0.3, pw: 2, spd: 4.5, burst: 2, team: 0.15, stam: 0.25, est: true,
    fact: 'The strongest bite ever measured: about 16,400 N (Erickson et al., 2012). Bony plates in the skin work like armour, but on land a croc sprints only in short bursts and tires fast.',
    look: { type: 'quad', head: 'croc', body: '#5f6d3b', belly: '#d8cf9c', dark: '#3a4424', nose: '#1d2214', tail: 'croc', legLen: 0.24, bodyL: 1.9, bodyW: 0.36, bodyH: 0.2, headR: 0.2, neck: 0.02, neckTilt: 0.05, legR: 0.075, legSpread: 0.95, extras: ['scutes'] } },

  // ---------- Giants ----------
  { id: 'horse', name: 'Draft Horse', short: 'Horse', plural: 'Draft Horses', cat: 'giants', mass: 900, h: 2.3, len: 2.5, wid: 0.75, legs: 4, limb: 'hoof', armLen: 0,
    mu: 0.6, pull: 0.85, push: 0.6, armF: 0, lift: 0.4, pw: 3, spd: 12, team: 0.8, stam: 0.9,
    fact: 'In a 1993 study a horse briefly produced about 15 horsepower (Stevenson & Wassersug, Nature). Bred for pulling for thousands of years.',
    look: { type: 'quad', head: 'horse', body: '#7b4a2a', belly: '#8c5733', dark: '#3b2414', mane: '#2a1a10', muzzle: '#f1e6d6', tail: 'horse', legLen: 0.5, bodyL: 1.15, bodyW: 0.17, bodyH: 0.18, headR: 0.17, neck: 0.28, neckTilt: 0.85, legR: 0.055, extras: ['hooves', 'feathering', 'saddle'], accent: '#c0392b' } },
  { id: 'bull', sharp: 1.5, weapon: 'Horns', move: 'horn charge', name: 'Bull', plural: 'Bulls', cat: 'giants', mass: 900, h: 1.6, len: 2.5, wid: 0.8, legs: 4, limb: 'hoof', armLen: 0,
    mu: 0.6, pull: 0.9, push: 1.1, armF: 0, lift: 0.4, pw: 2.2, spd: 11, team: 0.45, stam: 0.8,
    fact: 'Oxen and bulls have pulled ploughs for over 6,000 years, and bulls are built to push with their heads.',
    look: { type: 'quad', head: 'bull', body: '#3a3030', belly: '#463a3a', dark: '#1a1616', muzzle: '#c99a8a', nose: '#2a1a1a', tail: 'tuft', legLen: 0.38, bodyL: 1.5, bodyW: 0.26, bodyH: 0.26, headR: 0.21, neck: 0.06, neckTilt: 0.3, legR: 0.08, extras: ['hooves', 'hump'] } },
  { id: 'hippo', sharp: 1.5, weapon: 'Tusks', move: 'tusk bite', name: 'Hippopotamus', short: 'Hippo', plural: 'Hippos', cat: 'giants', mass: 1500, h: 1.5, len: 4.0, wid: 1.4, legs: 4, limb: 'stump', armLen: 0,
    mu: 0.6, pull: 0.7, push: 1.0, armF: 0, lift: 0.2, pw: 2, spd: 8, team: 0.3, stam: 0.4,
    fact: 'Up to 1.5 tonnes or more, yet hippos run about 30 km/h on land. Their stumpy legs are built for weight, not grip.',
    look: { type: 'quad', head: 'hippo', body: '#9282a6', belly: '#e0aeb2', dark: '#665a75', tail: 'stub', legLen: 0.26, bodyL: 1.7, bodyW: 0.38, bodyH: 0.33, headR: 0.3, neck: 0.04, neckTilt: 0.2, legR: 0.11 } },
  { id: 'rhino', sharp: 1.5, weapon: 'A horn', move: 'horn charge', name: 'White Rhino', short: 'Rhino', plural: 'White Rhinos', cat: 'giants', mass: 2300, h: 1.8, len: 4.0, wid: 1.2, legs: 4, limb: 'stump', armLen: 0,
    mu: 0.65, pull: 0.7, push: 1.0, armF: 0, lift: 0.2, pw: 2, spd: 14, team: 0.2, stam: 0.5,
    fact: 'Up to 2.3 tonnes and about 50 km/h at full charge, which is a lot of momentum.',
    look: { type: 'quad', head: 'rhino', body: '#aaa69d', belly: '#9c988f', dark: '#77736b', tail: 'thin', legLen: 0.32, bodyL: 1.65, bodyW: 0.3, bodyH: 0.3, headR: 0.24, neck: 0.05, neckTilt: 0.25, legR: 0.1 } },
  { id: 'elephant', sharp: 1.5, weapon: 'Tusks', move: 'tusk charge', name: 'African Elephant', short: 'Elephant', plural: 'African Elephants', cat: 'giants', mass: 6000, h: 3.3, len: 6.0, wid: 1.6, legs: 4, limb: 'trunk', armLen: 1.8,
    mu: 0.7, pull: 0.5, push: 0.6, armF: 3000, lift: 0.15, pw: 2, spd: 7, team: 0.7, stam: 0.8, est: true,
    fact: 'The largest land animal, up to 6 tonnes. Its trunk alone has tens of thousands of muscle bundles.',
    look: { type: 'quad', head: 'elephant', body: '#9ea4ae', belly: '#8b919c', dark: '#6b717d', tail: 'thin', legLen: 0.44, bodyL: 1.25, bodyW: 0.3, bodyH: 0.27, headR: 0.25, neck: 0.04, neckTilt: 0.3, legR: 0.11 } },
  { id: 'mammoth', sharp: 1.5, weapon: 'Tusks', move: 'tusk charge', name: 'Woolly Mammoth', short: 'Mammoth', plural: 'Woolly Mammoths', cat: 'giants', mass: 5500, h: 3.2, len: 5.5, wid: 1.6, legs: 4, limb: 'trunk', armLen: 1.7,
    mu: 0.7, pull: 0.5, push: 0.6, armF: 2750, lift: 0.15, pw: 2, spd: 7, team: 0.7, stam: 0.85, est: true,
    fact: 'Woolly mammoths were about the size of an Asian elephant (Larramendi, 2016): males stood up to about 3.4 m and weighed up to 6 tonnes, with curved tusks up to 4 m long. The last ones died out about 4,000 years ago.',
    look: { type: 'quad', head: 'elephant', body: '#6e4a2e', belly: '#5d3d25', dark: '#3e291b', tail: 'thin', legLen: 0.42, bodyL: 1.2, bodyW: 0.31, bodyH: 0.29, headR: 0.26, neck: 0.04, neckTilt: 0.3, legR: 0.12, extras: ['fur', 'woolly', 'hump'] } },
  { id: 'trex', name: 'Tyrannosaurus rex', short: 'T. rex', plural: 'T. rexes', cat: 'giants', mass: 8000, h: 4.0, len: 12.3, wid: 2.0, legs: 2, limb: 'tiny', armLen: 0.9,
    mu: 0.7, pull: 0.55, push: 0.7, armF: 1950, lift: 0.15, pw: 2.5, spd: 7, team: 0.2, stam: 0.5, est: true,
    fact: 'Estimated at 6 to 9 tonnes. Its arms could curl about 200 kg, and were only about 1 m long (Carpenter & Smith, 2001).',
    look: { type: 'rex', body: '#4fa257', belly: '#e2dca0', dark: '#2f6b35' } }
];

for (const e of ROSTER) if (!e.short) e.short = e.name;

export const byId = Object.fromEntries(ROSTER.map((e) => [e.id, e]));

/** Matchups worth a button: the ones people already argue about online. */
export const PRESETS = [
  { a: 'man', na: 100, b: 'gorilla', nb: 1, t: 'brawl', label: '100 men vs 1 gorilla' },
  { a: 'chicken', na: 50, b: 'wolf', nb: 1, t: 'tug', label: '50 chickens vs a wolf' },
  { a: 'grandma', na: 20, b: 'sumo', nb: 1, t: 'sumo', label: '20 grandmas vs a sumo wrestler' },
  { a: 'ant', na: 1000000, b: 'elephant', nb: 1, t: 'lift', label: '1M ants vs an elephant' },
  { a: 'knight', na: 10, b: 'rhino', nb: 1, t: 'charge', label: '10 knights vs a rhino' },
  { a: 'kid', na: 30, b: 'grizzly', nb: 1, t: 'sumo', label: '30 kids vs a grizzly' },
  { a: 'viking', na: 12, b: 'trex', nb: 1, t: 'tug', label: '12 vikings vs a T. rex' },
  { a: 'goose', na: 30, b: 'mma', nb: 1, t: 'charge', label: '30 geese vs an MMA fighter' },
  { a: 'strongman', na: 1, b: 'horse', nb: 1, t: 'truck', label: 'Strongman vs draft horse' },
  { a: 'ninja', na: 1, b: 'kangaroo', nb: 1, t: 'brawl', label: 'Ninja vs boxing kangaroo' },
  { a: 'chicken', na: 500, b: 'man', nb: 1, t: 'brawl', label: '500 chickens vs a man' },
  { a: 'toddler', na: 100, b: 'grandma', nb: 10, t: 'tug', label: '100 toddlers vs 10 grandmas' },
  { a: 'cat', na: 20, b: 'dog', nb: 1, t: 'tug', label: '20 cats vs a dog' },
  { a: 'reindeer', na: 8, b: 'horse', nb: 1, t: 'truck', label: "Santa's 8 reindeer vs a draft horse", season: 'xmas' }
];

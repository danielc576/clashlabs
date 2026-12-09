// Calibration landmarks (CLAUDE.md): `node scripts/check.mjs` exits non-zero if one breaks.
// `--table` also prints every fighter's 1-v-1 scorecard against the average man.
import { resolve, tippingPoint, scorecard, TESTS } from '../public/assets/js/physics.js';
import { byId, ROSTER } from '../public/assets/js/data.js';

const b = byId;
const tp = (t, a, opp, n = 1) => tippingPoint(t, b[a], b[opp], n).n;
const win = (t, a, na, o, no) => resolve(t, { e: b[a], n: na }, { e: b[o], n: no }).winner;
const checks = [
  ['64 chickens beat a wolf (tug)', () => tp('tug', 'chicken', 'wolf')],
  ['3 men beat a gorilla (tug)', () => tp('tug', 'man', 'gorilla')],
  ['arm is a duel: 100 men still lose to a gorilla', () => win('arm', 'man', 100, 'gorilla', 1)],
  ['~290M ants out-pull an elephant (tug)', () => tp('tug', 'ant', 'elephant')],
  ["kids can't win sumo vs an elephant", () => tp('sumo', 'kid', 'elephant')],
  ['horse beats strongman (truck)', () => win('truck', 'horse', 1, 'strongman', 1)],
  ['6-12 men beat a gorilla in a fight (brawl)', () => tp('brawl', 'man', 'gorilla')],
  ['1 gorilla beats 5 men in a fight', () => win('brawl', 'man', 5, 'gorilla', 1)],
  ['2+ men to beat a chimp in a fight', () => tp('brawl', 'man', 'chimp')],
  ['an elephant beats 50 men in a fight', () => win('brawl', 'man', 50, 'elephant', 1)],
  ["no number of ants wins a fight with an elephant (space)", () => tippingPoint('brawl', b.ant, b.elephant, 1).reason],
  ['a man vs a man is a draw (brawl)', () => win('brawl', 'man', 1, 'man', 1)],
  ['hundreds of chickens to beat a man in a fight', () => tp('brawl', 'chicken', 'man')],
  ['a ninja beats a man at the wall run (the man falls short)', () => win('wall', 'ninja', 1, 'man', 1)],
  ['an ant walks up the wall and beats a man', () => win('wall', 'ant', 1, 'man', 1)],
  ['a man climbs higher than an elephant (wall)', () => win('wall', 'man', 1, 'elephant', 1)],
  ['a gorilla beats a dog at the wall run (paws cannot grab the lip)', () => win('wall', 'gorilla', 1, 'dog', 1)],
  ['wall run is a duel: 100 men still lose to a ninja', () => win('wall', 'man', 100, 'ninja', 1)],
  ["Santa's 8 reindeer pull the sleigh faster than a draft horse", () => win('truck', 'reindeer', 8, 'horse', 1)],
  ["one reindeer pulls Santa's sleigh alone; a man can't budge it", () => win('truck', 'reindeer', 1, 'man', 1)],
  ['no number of men keeps up with 8 reindeer on the sleigh', () => tippingPoint('truck', b.man, b.reindeer, 8).reason],
  ['about 2 dozen dogs keep up with 8 reindeer on the sleigh', () => tp('truck', 'dog', 'reindeer', 8)]
];
const want = [64, 3, 'B', (n) => n > 2.6e8 && n < 3.2e8, null, 'A', (n) => n >= 6 && n <= 12, 'B', (n) => n >= 2, 'B', 'space', 'draw', (n) => n > 200 && n < 2000, 'A', 'A', 'A', 'A', 'B', 'A', 'A', 'never', (n) => n >= 15 && n <= 40];
let bad = 0;
checks.forEach(([name, f], i) => {
  const got = f(), w = want[i];
  const ok = typeof w === 'function' ? w(got) : got === w;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + '  (got ' + got + ')');
  if (!ok) bad++;
});
if (process.argv.includes('--table')) {
  for (const e of ROSTER) console.log(e.id.padEnd(12), scorecard({ e, n: 1 }, { e: b.man, n: 1 }).map((r) => r.test + ':' + (r.winner || '-')).join(' '));
}
console.log(TESTS.length + ' tests, ' + ROSTER.length + ' fighters');
process.exit(bad ? 1 : 0);

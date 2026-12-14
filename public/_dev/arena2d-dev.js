// Frozen frames of one arcade fight: ?a=&na=&ma=&b=&nb=&mb=&seed=&at=1,2.5,4&w=480&h=320&hook=1&t=tug  (twist=<id> finds a seed with that twist)
import { castById } from '../assets/js/memes.js';
import { makeFight, titleOf } from '../assets/js/clash.js';
import { Arena } from '../assets/js/arena2d.js';
const q = new URLSearchParams(location.search), g = (k, d) => q.get(k) ?? d;
const A = { e: castById[g('a', 'toddler')], n: +g('na', 100), mod: g('ma', 'normal') }, B = { e: castById[g('b', 'angrygoose')], n: +g('nb', 1), mod: g('mb', 'normal') };
const test = g('t', 'brawl');
let seed = +g('seed', 1), f = makeFight(A, B, seed, test);
if (q.get('twist')) for (; seed < 5000 && !((f.twist ? f.twist.id : 'none') === q.get('twist')); seed++) f = makeFight(A, B, seed, test);
const hook = q.has('hook') ? [[titleOf(A).toUpperCase(), `VS ${titleOf(B).toUpperCase()}`], 'WHO WINS?'] : null;
for (const t of g('at', '0.9,1.8,3.2,4.6,5.6,6.9,8.05,8.8').split(',').map(Number)) {
  const cv = document.createElement('canvas'); document.body.append(cv);
  const a = new Arena(cv, { manual: true, hook, watermark: hook ? 'clashlabs.io' : '' });
  a.setSize(+g('w', 480), +g('h', 320), 1); a.play(f); a.renderAt(t);
}
document.body.dataset.ready = '1'; document.body.dataset.info = JSON.stringify({ seed: f.seed, twist: f.twist && f.twist.id, winner: f.winner });

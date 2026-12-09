// Sanity audit: look for results people would call illogical ("4 grandmas beat a sumo wrestler").
//   node scripts/audit.mjs rank            1-on-1 round robin per test, strongest first
//   node scripts/audit.mjs tip man,sumo    how many of each fighter beat one of each opponent, per test
import { resolve, tippingPoint, TESTS, dqReason } from '../public/assets/js/physics.js';
import { ROSTER, byId } from '../public/assets/js/data.js';
const mode = process.argv[2];
if (mode === 'rank') {
  // 1v1 round robin per test: wins count -> order
  for (const t of TESTS) {
    const pool = ROSTER.filter((e) => !dqReason(t.id, e));
    const w = new Map(pool.map((e) => [e.id, 0]));
    for (const a of pool) for (const b of pool) if (a !== b) { const r = resolve(t.id, { e: a, n: 1 }, { e: b, n: 1 }); if (r.winner === 'A') w.set(a.id, w.get(a.id) + 1); }
    const order = [...w].sort((x, y) => y[1] - x[1]).map(([id, n]) => id + ':' + n);
    console.log(t.id.padEnd(7), order.join(' '));
    const dq = ROSTER.filter((e) => dqReason(t.id, e)).map((e) => e.id); if (dq.length) console.log('        dq:', dq.join(' '));
  }
} else {
  const opps = (process.argv[3] || 'man,sumo,gorilla,grizzly,elephant').split(',');
  for (const t of TESTS) {
    if (t.duel) continue;
    console.log('== ' + t.id + '  (how many X beat 1 ' + opps.join(' / 1 ') + ')');
    for (const e of ROSTER) {
      const row = opps.map((o) => { const tp = tippingPoint(t.id, e, byId[o], 1); return String(tp.n ?? tp.reason).padStart(11); });
      console.log('  ' + e.id.padEnd(12) + row.join(''));
    }
  }
}

// The arcade's rules (clash.js, memes.js): `node scripts/check-clash.mjs` exits non-zero if one breaks.
import { makeFight, baseOf, hpAt, barAt, GAMES, verdict, rescue, comboKey, titleOf, TWISTS, FACE, TWIST, CLIMAX, KO, END } from '../public/assets/js/clash.js';
import { CAST, castById, MODS, MEMES, ARCADE, withMod } from '../public/assets/js/memes.js';
import { DECK, judge, question } from '../public/assets/js/daily.js';

let bad = 0;
const ok = (name, pass, got = '') => { console.log(`${pass ? 'ok   ' : 'FAIL '}${name}${got === '' ? '' : `  (${got})`}`); if (!pass) bad++; };
const S = (id, n = 1, mod = 'normal') => ({ e: castById[id], n, mod });

ok('a fight lasts 8 to 11 s and its beats are in order', END >= 8 && END <= 11 && FACE < TWIST && TWIST < CLIMAX && CLIMAX < KO && KO < END, END);
ok('at least 12 plot twists, unique', TWISTS.length >= 12 && new Set(TWISTS.map((t) => t.id)).size === TWISTS.length, TWISTS.length);
ok('every fighter has a fact, a look and sane numbers', MEMES.every((e) => e.fact && e.look && e.mass > 0 && e.h > 0 && e.spd > 0 && e.pw > 0 && e.mu > 0), `${MEMES.length} legends, ${MODS.length - 1} modifiers`);
ok('every fighter id is unique', new Set(CAST.map((e) => e.id)).size === CAST.length, CAST.length);
ok('every preset uses known fighters and modifiers', ARCADE.every((p) => castById[p.a] && castById[p.b] && [p.ma, p.mb].every((m) => !m || MODS.some((x) => x.id === m))));

const A = S('toddler', 100), B = S('angrygoose');
ok('the same seed gives the same fight', JSON.stringify(makeFight(A, B, 7)) === JSON.stringify(makeFight(A, B, 7)));
let twists = 0, upsets = 0, N = 4000;
for (let i = 0; i < N; i++) { const f = makeFight(A, B, i); if (f.twist) twists++; if (f.winner !== f.base.winner) upsets++; }
ok('about 45% of fights get a plot twist', Math.abs(twists / N - 0.45) < 0.03, (twists / N).toFixed(3));
ok('physics decides: no seed ever changes the winner', upsets === 0, upsets);
{
  const d = makeFight(S('man', 3), S('man', 3), 1);
  ok('two identical sides draw', d.winner === 'draw' && d.loser === null && hpAt(d, 'A', END) === 0 && hpAt(d, 'B', END) === 0);
}

let holes = 0, wrong = 0, lies = 0, n = 0;
for (const a of CAST) for (const b of CAST) {
  const m1 = MODS[n % MODS.length].id, m2 = MODS[(n * 3 + 1) % MODS.length].id, game = GAMES[n % GAMES.length], test = game.id, one = !!game.duel, f = makeFight(S(a.id, n % 3 && !one ? 50 : 1, m1), S(b.id, n % 5 || one ? 1 : 12, m2), n++, test);
  const v = verdict(f), r = n % 4 ? null : rescue(f), words = [r ? r.text : '', f.banner.tag, f.banner.text, f.ko, v.title, v.line, titleOf(f.A), ...f.lines.map((l) => l.text)].join(' ');
  if (/[{}]|undefined|NaN|null/.test(words)) { holes++; console.log(words); }
  if (r && r.n) { const k = f.loser, t = { A: { ...f.A }, B: { ...f.B } }; t[k].n = r.n; if (baseOf(t.A, t.B, test).winner !== k) lies++; }
  if (!f.loser) continue;
  if (!(barAt(f, f.winner, END) > barAt(f, f.loser, END)) || f.base.winner !== f.winner) wrong++;
  if (test !== 'brawl') continue;
  if (hpAt(f, f.loser, END) !== 0 || !(hpAt(f, f.winner, END) > 0) || !(hpAt(f, f.loser, KO - 0.01) > 0)) wrong++;
}
ok('no holes in any banner, verdict or commentary line', holes === 0, `${n} fights`);
ok('the loser falls at the knockout, the winner never does', wrong === 0, wrong);
ok('"it takes N to beat them" is true when you try it', lies === 0, lies);
ok('a modifier changes the body, not the original', withMod(castById.man, 'giant').mass === castById.man.mass * 8 && castById.man.mass === 80);
ok('swapping corners is the same discovery', comboKey(A, B) === comboKey(B, A));
{
  const bad = DECK.filter((c) => { const q = question(c); return !q || !judge(q, q.n).hit || judge(q, q.n * 2).hit; });
  ok('every Daily question has an answer people can guess, and none is there twice', !bad.length && new Set(DECK.map(String)).size === DECK.length && DECK.length > 250, bad.length ? bad.join(' ') : `${DECK.length} days without a repeat`);
}
for (const p of ARCADE) {
  const a = S(p.a, p.na, p.ma), b = S(p.b, p.nb, p.mb), bs = baseOf(a, b, p.t), r = rescue(makeFight(a, b, 1, p.t));
  console.log(`     ${p.t ? `[${p.t}] ` : ''}${titleOf(a)} vs ${titleOf(b)}: physics ${bs.winner} (${bs.margin.toFixed(1)}x). ${r ? r.text : ''}`);
}
process.exit(bad ? 1 : 0);

/*
 * The Daily: one "how many does it take?" question a day, the same for everyone in the world, five guesses. The answer is
 * the tipping point from physics.js. Loaded on the first tap on Daily; the top half has no DOM (scripts/check-clash.mjs
 * plays a year of it).
 */
import { fmtInt } from './physics.js';
import { castById } from './memes.js';
import { flipPoint, gameById, hash, inText } from './clash.js';

export const GUESSES = 5, LOW = 5, HIGH = 5000;
const DAY0 = Date.UTC(2026, 11, 1);
export const dayNumber = (d = new Date()) => Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - DAY0) / 864e5) + 1;

// who attacks and what stands in the way: things people picture at once, where the answer is neither obvious nor astronomic
// (check-clash.mjs fails when a pair leaves LOW … HIGH)
const CARDS = [
  ['brawl', 'man kid grandma raccoon seagull zombie cat dog bunny penguin capybara', 'gorilla grizzly lion tiger croc trex hippo polarbear krampus mma sumo horse'],
  ['brawl', 'toddler chicken goose', 'gorilla grizzly lion tiger croc krampus mma sumo knight santa man raptor'],
  ['brawl', 'wolf peasant intern gymbro', 'gorilla grizzly lion tiger croc trex hippo polarbear krampus dragon horse'],
  ['brawl', 'angrygoose', 'grizzly croc trex hippo polarbear dragon horse'],
  ['brawl', 'grandma seagull zombie bunny penguin man', 'dragon'],
  ['brawl', 'cat seagull raccoon grandma', 'knight santa'],
  ['tug', 'toddler kid goose chicken grandma dog', 'horse hippo strongman'],
  ['tug', 'toddler kid goose dog man sumo', 'elephant mammoth'],
  ['tug', 'kid goose man grandma dog sumo', 'trex'],
  ['tug', 'toddler kid goose chicken dog', 'gorilla'],
  ['seesaw', 'toddler cat penguin', 'hippo sumo horse gorilla'],
  ['seesaw', 'chicken bunny', 'sumo gorilla'],
  ['seesaw', 'babyhippo', 'hippo sumo horse'],
  ['seesaw', 'man', 'horse']
];
export const DECK = (() => {
  const all = CARDS.flatMap(([test, as, bs]) => as.split(' ').flatMap((a) => bs.split(' ').map((b) => [test, a, b])));
  return all.map((c) => [hash(c.join('/')), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); // shuffled, the same way everywhere
})();
/** One question: { test, a, b, n } (n is the answer), or null when the number is too small, too big or impossible. */
export function question([test, a, b]) {
  const n = castById[a] && castById[b] && gameById[test] ? flipPoint({ e: castById[a], n: 1 }, { e: castById[b], n: 1 }, test).n : null;
  return n >= LOW && n <= HIGH ? { test, a, b, n } : null;
}
/** A card a day from the shuffled deck, so nothing comes back for DECK.length days. */
export function dailyQuestion(day) {
  for (let i = 0; i < DECK.length; i++) { const q = question(DECK[(day + i) % DECK.length]); if (q) return q; }
}
const names = (id, n) => inText({ e: castById[id], n }).replace(/^the /, '');
const one = (id) => { const s = names(id, 1); return castById[id].proper ? s : `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`; };
/** "How many toddlers does it take to beat a gorilla?" */
export const askOf = (q) => `How many ${names(q.a, 2)} does it take to ${gameById[q.test].verb} ${one(q.b)}?`;
export const answerOf = (q) => `It takes ${fmtInt(q.n)} ${names(q.a, q.n)} to ${gameById[q.test].verb} ${one(q.b)}.`;
/** { hit, dir, tile }: within 10% is a hit; the tile says how far off a miss is. */
export function judge(q, g) {
  const r = Math.max(g, q.n) / Math.min(g, q.n), hit = Math.abs(g - q.n) <= q.n * 0.1;
  return { hit, dir: g < q.n ? 'few' : 'many', tile: hit ? '🟩' : r < 1.5 ? '🟨' : r < 3 ? '🟧' : '🟥' };
}
/** Spoiler-free: the question and the tiles, never the number. */
export function shareText(day, q, guesses, streak, url) {
  const won = judge(q, guesses[guesses.length - 1]).hit;
  return `ClashLabs Daily #${day}\n${askOf(q)}\n${guesses.map((g) => judge(q, g).tile).join('')} ${won ? guesses.length : 'X'}/${GUESSES}${streak > 1 ? ` 🔥${streak}` : ''}\n${url}`;
}

// ------------------------------------------------------------------ the dialog
const KEY = 'cl-daily-v6', OLD = ['cl-daily-v2', 'cl-daily-v3', 'cl-daily-v4', 'cl-daily-v5']; // older Dailies keep their streak
const doneIn = (r, q) => r && r.g.length && (r.g.length >= GUESSES || judge(q, r.g[r.g.length - 1]).hit);

/** api: el, $, store, track, toast, parse (text to a number), portrait, play (a sound), share(text), watch(question), reward(), url */
export function openDaily(api) {
  const { el, $, store } = api, day = dayNumber(), all = store.get(KEY, {}), dlg = $('#dailyDlg');
  // today's question is kept with the guesses, so an update of the site can't change it halfway
  const kept = all[day] && question([all[day].t, all[day].a, all[day].b]), q = kept || dailyQuestion(day);
  const rec = kept ? all[day] : { t: q.test, a: q.a, b: q.b, g: [] };
  const streak = () => { const old = Object.assign({}, ...OLD.map((k) => store.get(k, {}))); let s = 0; while (old[day - s - 1] || (all[day - s - 1] && all[day - s - 1].end)) s++; return s + (rec.end ? 1 : 0); };
  const pic = (id, side) => { const c = el('canvas', { width: 176, height: 176, 'aria-hidden': 'true' }); api.portrait(c, castById[id], { side }); return c; };
  const rows = el('ol', { class: 'd-rows' }), foot = el('div', { class: 'd-foot' });

  function draw() {
    const marks = rec.g.map((g) => judge(q, g)), over = doneIn(rec, q);
    rows.replaceChildren(...Array.from({ length: over ? rec.g.length : GUESSES }, (_, i) => {
      const m = marks[i];
      return el('li', { class: m ? (m.hit ? 'hit' : '') : 'empty' }, m && el('b', { text: fmtInt(rec.g[i]) }), m && el('span', { text: m.hit ? 'Got it!' : m.dir === 'few' ? 'Too few ⬆' : 'Too many ⬇' }), m && el('i', { text: m.tile }));
    }));
    if (!over) {
      const few = rec.g.filter((g) => g < q.n), many = rec.g.filter((g) => g > q.n), lo = few.length ? Math.max(...few) : null, hi = many.length ? Math.min(...many) : null;
      const input = el('input', { class: 'count', id: 'dGuess', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'go', 'aria-label': 'Your guess', placeholder: lo && hi ? `${fmtInt(lo)} to ${fmtInt(hi)}` : lo ? `more than ${fmtInt(lo)}` : hi ? `fewer than ${fmtInt(hi)}` : `${LOW} to ${fmtInt(HIGH)}` });
      const go = (e) => {
        e.preventDefault();
        const g = api.parse(input.value);
        if (!g) { input.focus(); return; }
        rec.g.push(g);
        const m = judge(q, g), end = doneIn(rec, q);
        if (end) rec.end = 1;
        store.set(KEY, { ...store.get(KEY, {}), [day]: rec });
        api.play(m.hit ? 'fanfare' : end ? 'lose' : 'pop');
        if (end) { if (m.hit) api.reward(); api.track('daily_lock', { day, score: m.hit ? GUESSES + 1 - rec.g.length : 0 }); }
        draw();
        if (!end) $('#dGuess').focus();
      };
      foot.replaceChildren(el('form', { class: 'd-form', onsubmit: go }, input, el('button', { class: 'btn gold' }, 'Guess')),
        el('p', { class: 'muted small', text: `${GUESSES - rec.g.length} guess${GUESSES - rec.g.length === 1 ? '' : 'es'} left. Within 10% counts. 🟨 close, 🟧 warm, 🟥 far off.` }));
      return;
    }
    const won = marks[marks.length - 1].hit, s = streak();
    foot.replaceChildren(
      el('p', { class: 'd-answer' }, el('b', { text: `${won ? (marks.length === 1 ? '🤯 First try! ' : '🎉 ') : '💀 '}${answerOf(q)}` }),
        el('span', { text: `${won ? 'You won a wheel spin. ' : ''}${s > 1 ? `🔥 ${s} days in a row. ` : ''}Next one at midnight UTC.` })),
      el('div', { class: 'd-go' },
        el('button', { type: 'button', class: 'btn green', onclick: () => api.share(shareText(day, q, rec.g, s, api.url)) }, '📣 Share result'),
        el('button', { type: 'button', class: 'btn gold', onclick: () => { dlg.close(); api.watch(q); } }, '▶ Watch it')));
  }
  $('#dailyTitle').textContent = `Daily #${day}`;
  $('#dailyBody').replaceChildren(
    el('div', { class: 'd-pics' }, pic(q.a, 'A'), el('b', { text: 'vs' }), pic(q.b, 'B')),
    el('p', { class: 'd-ask', text: askOf(q) }), foot, rows); // the input above the rows: a phone keyboard covers the lower half
  draw();
  if (!dlg.open) dlg.showModal();
  api.track('daily_open', {});
}

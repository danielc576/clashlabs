/*
 * The arcade: pick two sides, bet, watch nine seconds of nonsense, see whether you called it.
 * clash.js decides the fight, arena2d.js acts it out, sound-engine.js makes the noise. The Daily (daily.js), the clip
 * recorder (studio.js), the "How it works" sheet (notes.js) and the unlock wheel (unlock.js) load on demand.
 */
import { CATEGORIES, STARTERS } from './data.js';
import { fmtCount, fmtInt } from './physics.js';
import { CAST, castById, hasPage, MODS, modById, withMod, ARCADE } from './memes.js';
import { GAMES, gameById, makeFight, verdict, rescue, baseOf, titleOf, comboKey, hash } from './clash.js';
import { Arena, festive } from './arena2d.js';
import { portrait } from './sprites.js';
import { SoundEngine, arenaSound } from './sound-engine.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
/** createElement helper; null/false children and attributes are dropped. */
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
}
const track = (name, params) => { try { window.Site && window.Site.track(name, params); } catch { /* analytics optional */ } };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};
const media = (q) => !!(window.matchMedia && matchMedia(q).matches);
const reduced = media('(prefers-reduced-motion: reduce)'), coarse = media('(pointer: coarse)');
const ROOT = new URL('../../', import.meta.url);
const cfg = window.SITE_CONFIG || {};
const SITE = cfg.siteUrl || ROOT.href, HOST = new URL(SITE).host.replace(/^www\./, '');

// the pages' own "watch" links carry the match after a #, so search engines don't see thousands of copies; shared links use ?
const inHash = () => location.hash.startsWith('#a=');
const query = new URLSearchParams(inHash() ? location.hash.slice(1) : location.search), preset = new URLSearchParams(document.body.dataset.preset || '');
const param = (k) => query.get(k) ?? preset.get(k);

// ------------------------------------------------------------------ state
const MAX_N = 1e9;
const STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 1e7, 1e8, MAX_N];
function parseCount(v) {
  const m = String(v || '').trim().toLowerCase().replace(/[, _×x]/g, '').match(/^(\d+(?:\.\d+)?)(k|m|b)?$/);
  return m ? Math.max(1, Math.min(MAX_N, Math.round(parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1)))) : null;
}
const side = (id, n = 1, mod = 'normal') => ({ e: castById[id], n, mod: modById[mod] ? mod : 'normal' });
/** A matchup: two sides and a contest. A race is one runner a side. */
const matchup = (A, B, test) => { const g = gameById[test] || GAMES[0]; if (g.duel) A.n = B.n = 1; return { A, B, test: g.id }; };
const fromPreset = (p) => matchup(side(p.a, p.na, p.ma), side(p.b, p.nb, p.mb), p.t);
const presets = ARCADE.filter((p) => !p.season || festive());

// matchups already fought on this device, as short hashes; the count is kept apart so the list can be capped
const found = new Set(store.get('cl-found', []));
let foundN = store.get('cl-found-n', found.size);
const keyOf = (s) => hash(comboKey(s.A, s.B, s.test)).toString(36);
const isNew = (s) => !found.has(keyOf(s));
function discover(s) {
  found.add(keyOf(s)); foundN++;
  store.set('cl-found', [...found].slice(-2000)); store.set('cl-found-n', foundN);
}

// Fighters to win on the wheel. Only the pickers are locked: presets, the dice and shared links play anyone, so a locked
// fighter is something you have already seen win. Always merge into cl-unlock: it may hold ids this version doesn't know.
const OPEN = [...STARTERS, 'angrygoose', 'floridaman', 'robovac'], UNLOCK_KEY = 'cl-unlock';
const unlocked = new Set([...OPEN, ...store.get(UNLOCK_KEY, [])]);
const isUnlocked = (id) => unlocked.has(id);

function initial() {
  const a = param('a'), b = param('b');
  if (castById[a] || castById[b]) {
    const one = (id, k) => side(castById[id] ? id : k === 'a' ? 'man' : 'angrygoose', parseCount(param('n' + k)) || 1, param('m' + k) || 'normal');
    return matchup(one(a, 'a'), one(b, 'b'), query.has('a') ? query.get('t') : param('t')); // a link without t is a fight, also on a page that opens on the tug
  }
  // a first visit opens on the goose; later ones on a ready-made matchup that hasn't been fought yet
  const fresh = presets.map(fromPreset).filter(isNew);
  return !found.size ? fromPreset(presets[0]) : fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : randomMatch();
}
const S = initial();
let active = 'A', run = null; // run: { f, pick, novel, done } while a fight is on or its result is showing
let streak = store.get('cl-streak', { n: 0, best: 0 });

/** Two random fighters in numbers that make a close fight. */
function randomMatch() {
  const any = (l) => l[Math.floor(Math.random() * l.length)];
  const mod = () => (Math.random() < 0.35 ? any(MODS).id : 'normal');
  const test = Math.random() < 0.55 ? 'brawl' : any(GAMES).id;
  let best = null;
  for (let i = 0; i < 24; i++) {
    const s = matchup(side(any(CAST).id, any(STEPS.slice(0, 24)), mod()), side(any(CAST).id, 1, mod()), test);
    if (s.A.e === s.B.e) continue;
    const { margin } = baseOf(s.A, s.B, test);
    if (!best || margin < best.margin) best = { s, margin };
    if (margin < 3) break;
  }
  return best.s;
}

// ------------------------------------------------------------------ the arena
const arenaEl = $('#arena'), canvas = $('#stage');
const arena = new Arena(canvas, { reduced, onEvent });
let dprCap = 2;
const fit = () => arena.setSize(arenaEl.clientWidth, arenaEl.clientHeight, Math.min(dprCap, window.devicePixelRatio || 1));
if (window.ResizeObserver) new ResizeObserver(fit).observe(arenaEl); else addEventListener('resize', fit);
if (window.IntersectionObserver) new IntersectionObserver((es) => { for (const e of es) arena.offscreen = !e.isIntersecting; }).observe(canvas);
/** A slow phone gets fewer pixels instead of fewer frames. */
function watchFrames() {
  let last = 0, n = 0, slow = 0;
  const mine = run, tick = (now) => {
    if (run !== mine || mine.done) return;
    if (last && now - last < 400) { n++; if (now - last > 24) slow++; }
    last = now;
    if (n === 60) { if (slow > 24 && dprCap > 1) { dprCap = dprCap > 1.5 ? 1.5 : 1; fit(); } n = slow = 0; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function onEvent(k, d) {
  arenaSound(k, d);
  if (k === 'end' || k === 'skip') finish();
}

// ------------------------------------------------------------------ drawing the interface
const ask = $('#ask'), resultEl = $('#result'), setup = $('#setup');
/** Portraits are drawn a few at a time, so opening a group never stalls the arena. */
const jobs = [];
function paint(cv, e, o) { cv.job = { cv, e, o }; jobs.push(cv.job); if (jobs.length === 1) requestAnimationFrame(paintNext); }
function paintNext() {
  const t = performance.now();
  while (jobs.length && performance.now() - t < 7) { const j = jobs.shift(); if (j.cv.job === j) portrait(j.cv, j.e, j.o); }
  if (jobs.length) requestAnimationFrame(paintNext);
}

const corner = {};
for (const k of ['A', 'B']) {
  const c = corner[k] = {}, tag = k === 'A' ? 'Red corner' : 'Blue corner';
  const step = (d) => { const n = S[k].n; setN(k, d > 0 ? STEPS.find((x) => x > n) || MAX_N : [...STEPS].reverse().find((x) => x < n) || 1); };
  c.cv = el('canvas', { width: 176, height: 176, 'aria-hidden': 'true' });
  c.name = el('b');
  c.pick = el('button', { type: 'button', class: 'c-pick', onclick: () => { SoundEngine.play('click'); setActive(k); } }, c.cv, el('span', { class: 'c-tag', text: tag }), c.name, c.badge);
  c.n = el('input', { class: 'count', inputmode: 'text', autocomplete: 'off', 'aria-label': `How many, ${tag.toLowerCase()}`, onfocus: () => c.n.select(), onchange: () => setN(k, parseCount(c.n.value) || S[k].n), onkeydown: (e) => { if (e.key === 'Enter') c.n.blur(); } });
  c.badge = el('span', { class: 'c-mod' });
  $('#corner' + k).append(c.pick,
    el('div', { class: 'stepper', role: 'group', 'aria-label': 'How many' },
      el('button', { type: 'button', class: 'step', 'aria-label': 'Fewer', onclick: () => step(-1) }, '−'), c.n,
      el('button', { type: 'button', class: 'step', 'aria-label': 'More', onclick: () => step(1) }, '+')));
}
const modBtns = MODS.map((m) => el('button', { type: 'button', class: 'mod', onclick: () => setMod(active, m.id) }, el('span', { 'aria-hidden': 'true', text: m.emoji }), el('small', { text: m.name })));
$('#mods').append(...modBtns);
const games = GAMES.map((g) => el('button', { type: 'button', class: 'game', title: g.name, onclick: () => { SoundEngine.play('pop'); setGame(g.id); } }, el('span', { 'aria-hidden': 'true', text: g.emoji }), el('b', { text: g.short })));
$('#games').append(...games);

/** Everything that depends on the matchup. */
function refresh({ url = true } = {}) {
  closeResult();
  for (const k of ['A', 'B']) {
    const s = S[k], c = corner[k];
    c.name.textContent = s.n === 1 ? s.e.name : s.e.plural;
    c.n.value = s.n >= 1e6 ? fmtCount(s.n) : fmtInt(s.n);
    c.badge.hidden = s.mod === 'normal'; c.badge.textContent = `${modById[s.mod].emoji} ${modById[s.mod].name}`;
    const look = `${s.e.id}|${s.mod}`;
    if (c.look !== look) { c.look = look; paint(c.cv, withMod(s.e, s.mod), { side: k }); }
    $('#bet' + k).textContent = titleOf(s);
  }
  const g = gameById[S.test];
  ask.textContent = isNew(S) ? `${g.ask} Tap your bet.` : 'You know how this one ends. Change something for a new bet.';
  games.forEach((b, i) => b.setAttribute('aria-pressed', String(GAMES[i].id === S.test)));
  setup.classList.toggle('duel', !!g.duel);
  arena.setMatch(S.A, S.B, S.test);
  showMods();
  markRoster();
  if (url) history.replaceState(null, '', `${location.pathname}?${matchQuery()}`);
}
function matchQuery(extra = {}) {
  const q = new URLSearchParams();
  for (const [k, s] of [['a', S.A], ['b', S.B]]) { q.set(k, s.e.id); q.set('n' + k, String(s.n)); if (s.mod !== 'normal') q.set('m' + k, s.mod); }
  if (S.test !== 'brawl') q.set('t', S.test);
  for (const [k, v] of Object.entries(extra)) q.set(k, String(v));
  return q.toString();
}
function setN(k, n) { S[k].n = n; SoundEngine.play('click'); refresh(); }
let crowd = null; // the numbers from before a race, which is one runner a side
function setGame(id) {
  const duel = gameById[id].duel;
  if (duel && !gameById[S.test].duel) crowd = [S.A.n, S.B.n];
  S.test = id;
  if (duel) S.A.n = S.B.n = 1; else if (crowd) { [S.A.n, S.B.n] = crowd; crowd = null; }
  refresh(); track('game', { test: id });
}
/** The strip shows the modifier of the corner being edited, and what it does. */
function showMods() {
  const m = modById[S[active].mod];
  modBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(MODS[i] === m)));
  $('#modTip').textContent = m.tip || `Power-up for ${active === 'A' ? 'Red' : 'Blue'}`;
}
function setMod(k, id) {
  S[k].mod = S[k].mod === id ? 'normal' : id;
  SoundEngine.play(id === 'giant' ? 'boing' : 'pop'); refresh();
  track('modifier', { side: k, mod: S[k].mod });
}
function setMatch(m) { Object.assign(S, m); crowd = null; refresh(); setActive(active); }

// ------------------------------------------------------------------ the roster
const GROUPS = [{ id: 'memes', name: 'Legends', emoji: '🤡' }, ...CATEGORIES];
let group = null;
const catBtns = GROUPS.map((g) => el('button', { type: 'button', class: 'cat', onclick: () => { SoundEngine.play('click'); openGroup(g.id); } }, `${g.emoji} ${g.name}`));
$('#cats').append(...catBtns);
function openGroup(id) {
  if (id === group) return;
  group = id;
  catBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(GROUPS[i].id === id)));
  $('#roster').replaceChildren(...CAST.filter((e) => e.cat === id).map((e) => {
    const cv = el('canvas', { width: 144, height: 144, 'aria-hidden': 'true' });
    paint(cv, e, {});
    return el('button', { type: 'button', class: 'tile', 'data-id': e.id, title: e.fact, onclick: () => (isUnlocked(e.id) ? pickFighter(e) : openWheel(e.id)) }, cv, el('span', { text: e.short }));
  }));
  markRoster();
}
function pickFighter(e) {
  S[active].e = e;
  SoundEngine.play('pick'); refresh();
  track('pick', { side: active, id: e.id });
}
function setActive(k) {
  active = k; setup.dataset.active = k;
  for (const j of ['A', 'B']) corner[j].pick.setAttribute('aria-pressed', String(j === k));
  openGroup(S[k].e.cat); showMods();
}
function markRoster() {
  for (const t of $$('.tile')) {
    const id = t.dataset.id, shut = !isUnlocked(id);
    t.classList.toggle('is-A', id === S.A.e.id); t.classList.toggle('is-B', id === S.B.e.id); t.classList.toggle('shut', shut);
    if (shut) t.setAttribute('aria-label', `${castById[id].name}, locked: spin the wheel to unlock`); else t.removeAttribute('aria-label');
  }
}

// ------------------------------------------------------------------ the unlock wheel (unlock.js + unlock.css)
const wheelBar = $('#wheelBar');
const spins = () => store.get('cl-taps', { spins: 0 }).spins;
function showWheelBar() {
  const n = CAST.filter((e) => isUnlocked(e.id)).length, s = spins(), all = n === CAST.length;
  wheelBar.replaceChildren(...[el('span', { 'aria-hidden': 'true', text: '🎰' }), el('b', { text: all ? `All ${n} fighters unlocked!` : `${n} of ${CAST.length} fighters unlocked` }),
    !all && el('span', { class: s ? 'go hot' : 'go', text: s ? `${s} spin${s === 1 ? '' : 's'} ready` : 'Tap & spin' })].filter(Boolean));
}
function earnSpin() {
  const c = store.get('cl-taps', { taps: 0, spins: 0, total: 0 });
  c.spins++; store.set('cl-taps', c); showWheelBar();
}
const WHEEL_SOUNDS = { tap: ['pop'], charged: ['pick'], spin: ['whoosh'], tick: ['click'], jackpot: ['sting', 'chime'] };
async function openWheel(want) {
  SoundEngine.play('click');
  let m;
  try { m = await import('./unlock.js'); } catch { toast('The wheel did not load. Check your connection.'); return; }
  const dlg = $('#unlockDlg');
  m.openUnlock({ el, $, store, track, toast, reduced, want, roster: CAST, isUnlocked, help: 'Calling a new fight right wins a free spin too.',
    Sound: { play: (n) => (WHEEL_SOUNDS[n] || []).forEach((s) => SoundEngine.play(s)) },
    thumb: async (e, { size }) => {
      const c = el('canvas', { width: size, height: size });
      portrait(c, e, { pad: 0.14 });
      return URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/png')));
    },
    closeDialog: (d) => d.close(),
    unlock(id) { unlocked.add(id); store.set(UNLOCK_KEY, [...new Set([...store.get(UNLOCK_KEY, []), id])]); markRoster(); showWheelBar(); },
    use(id) { if (run) refresh(); pickFighter(castById[id]); openGroup(castById[id].cat); showArena(); } });
  dlg.onclose = showWheelBar;
  track('unlock_open', { want: want || 'none' });
}

// ------------------------------------------------------------------ bet, fight, result
const RANKS = [[0, 'Fresh Meat'], [1, 'Lucky Guesser'], [2, 'Couch Tactician'], [4, 'Certified Menace'], [6, 'Chaos Prophet'], [8, 'Goose Whisperer'], [11, 'Oracle of Nonsense'], [15, 'Grandmaster of Bonk'], [20, 'Banned From Casinos']];
const rankOf = (n) => [...RANKS].reverse().find(([k]) => n >= k)[1];
function showStreak() {
  const p = $('#streak');
  p.hidden = streak.n < 1; p.textContent = `🔥 ${streak.n}`; p.title = `Win streak ${streak.n} (best ${streak.best}): ${rankOf(streak.n)}`;
}

/** known: the Daily already gave the answer away, so this one is only for show. */
function fight(my, known = false) {
  if (run && !run.done) return;
  SoundEngine.unlock();
  closeResult();
  run = { f: makeFight({ ...S.A }, { ...S.B }, Math.floor(Math.random() * 1e6), S.test), pick: my, novel: !known && isNew(S), known, done: false };
  $('#friend').hidden = true;
  $('#bets').hidden = true; $('#live').hidden = false; setup.inert = true;
  $('#livePick').replaceChildren(known ? 'The Daily’s answer: ' : 'Your money is on ', el('b', { class: my === 'A' ? 'in-red' : 'in-blue', text: titleOf(S[my]) }));
  document.body.classList.add('fighting');
  showArena();
  arena.play(run.f); watchFrames();
  track('fight', { test: S.test, a: S.A.e.id, b: S.B.e.id, na: S.A.n, nb: S.B.n, ma: S.A.mod, mb: S.B.mod, call: my });
}
/** Scroll the arena back on screen if part of it is hidden. */
function showArena() {
  const r = arenaEl.getBoundingClientRect();
  if (r.top < 56 || r.bottom > innerHeight) arenaEl.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
}
function closeResult() {
  resultEl.hidden = true; resultEl.replaceChildren();
  $('#bets').hidden = false; $('#live').hidden = true; setup.inert = false;
  document.body.classList.remove('fighting');
  arena.paused = false; run = null;
}
function finish() {
  if (!run || run.done) return;
  run.done = true;
  const mine = run, { f, pick: my, novel } = run, draw = !f.loser, right = my === f.winner, before = streak.n, v = verdict(f), tip = rescue(f);
  // a matchup always ends the same way, so only the first bet on it counts (and a draw costs nobody anything)
  if (novel && !draw) {
    streak = { n: right ? before + 1 : 0, best: Math.max(streak.best, right ? before + 1 : 0) };
    store.set('cl-streak', streak); showStreak();
    if (right) earnSpin();
  }
  if (novel) discover(S);
  else if (mine.known && !found.has(keyOf(S))) { found.add(keyOf(S)); store.set('cl-found', [...found].slice(-2000)); } // seen, so a bet on it can't count
  const rank = rankOf(streak.n), won = novel && right, left = CAST.some((e) => !isUnlocked(e.id));
  const score = draw ? ['🤝 Nobody wins', 'Your streak is safe.']
    : mine.known ? ['📅 As promised', 'That is the Daily’s answer. Now bet on something new.']
    : !novel ? [right ? '👍 Right again' : '🤨 Wrong again?', 'You had seen this one, so it doesn’t count. New matchups do.']
      : right ? [`🔥 ${streak.n} Streak`, `${rank !== rankOf(before) ? 'New rank' : 'Rank'}: ${rank}`]
        : ['💀 Wrong!', before > 1 ? `There goes your ${before} streak. Back to ${rank}.` : `Rank: ${rank}. The only way is up.`];
  const pal = friend && friend.key === keyOf(f) ? friend.k : null;
  document.body.classList.remove('fighting');
  $('#live').hidden = true; setup.inert = false;
  resultEl.className = `result ${draw ? '' : f.winner === 'A' ? 'won-red' : 'won-blue'}${novel ? ' novel' : ''}`;
  resultEl.replaceChildren(...[
    novel && el('p', { class: 'badge' }, el('span', { text: '✨' }), ' FIRST DISCOVERY!', el('small', { text: `First time on this device. Discovery #${fmtInt(foundN)}` })),
    el('h2', { text: v.title }),
    el('p', { class: 'r-line', text: v.line }),
    tip && !mine.known && el('p', { class: 'r-tip', text: tip.text }),
    el('div', { class: `r-bet ${right || draw ? 'yes' : 'no'}` }, el('b', { text: score[0] }), el('span', { text: score[1] }),
      won && left && el('button', { type: 'button', class: 'btn gold', onclick: () => openWheel() }, '🎰 You won a spin!')),
    pal && !draw && el('p', { class: 'r-pal', text: `Your friend bet on ${titleOf(f[pal])} and was ${pal === f.winner ? 'right' : 'wrong'}${(pal === f.winner) === right ? ' too' : ''}.` }),
    el('div', { class: 'r-go' },
      el('button', { type: 'button', class: 'btn gold next', onclick: nextFight }, 'Next fight →'),
      el('button', { type: 'button', class: 'btn green', onclick: challenge }, '👊 Dare a friend'),
      el('button', { type: 'button', class: 'btn hot', onclick: record }, '🎥 Get the video')),
    el('div', { class: 'studio', id: 'studio', hidden: true }),
    el('button', { type: 'button', class: 'link', onclick: savePoster }, 'Save a picture instead')
  ].filter(Boolean));
  resultEl.hidden = false;
  // bring the buttons up to the bottom edge; the winners keep dancing above
  const low = $('.r-go').getBoundingClientRect().bottom + 14 - innerHeight;
  if (low > 0) scrollBy({ top: low, behavior: reduced ? 'auto' : 'smooth' });
  const later = (name, ms) => setTimeout(() => { if (run === mine) SoundEngine.play(name); }, ms);
  if (!right && !draw) later('lose', 500);
  if (novel) later('chime', right ? 500 : 1700);
  track('result', { test: f.test, winner: f.winner, a: f.A.e.id, b: f.B.e.id, twist: f.twist ? f.twist.id : 'none', right: right ? 1 : 0, streak: streak.n, found: novel ? 1 : 0 });
}
function nextFight() {
  SoundEngine.play('pick');
  setMatch(presets.map(fromPreset).find(isNew) || randomMatch());
  showArena();
  track('next_fight', {});
}

// ------------------------------------------------------------------ sharing
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2800); }
/** The matchup's own page when it has one (its title and preview fit), else the homepage. */
function shareUrl(extra) {
  const [a, b] = [S.A.e.id, S.B.e.id].sort();
  return new URL(`${a !== b && hasPage(a) && hasPage(b) ? `vs/${a}-vs-${b}/` : ''}?${matchQuery(extra)}`, SITE).href;
}
async function challenge() {
  // never says who won: the answer is the same for everyone, so it would spoil the friend's bet
  const { f, pick: my } = run, url = shareUrl({ pick: my }), text = `${titleOf(f.A)} vs ${titleOf(f.B)}${f.test === 'brawl' ? '' : `, ${gameById[f.test].name.toLowerCase()}`}: who wins? I bet on ${titleOf(f[my])}. Prove me wrong:`;
  shareWords(text, url, 'challenge');
}
/** The share menu on phones, the clipboard on computers. */
async function shareWords(text, url, content) {
  if (navigator.share && coarse) {
    try { await navigator.share(url ? { text, url } : { text }); track('share', { method: 'native', content }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url ? `${text} ${url}` : text); toast('Copied. Go start an argument!'); } catch { prompt('Copy this:', url || text); }
  track('share', { method: 'copy', content });
}
const fileName = (ext) => `${HOST.split('.')[0]}-${S.A.e.id}-vs-${S.B.e.id}.${ext}`;
const caption = () => `${titleOf(S.A)} vs ${titleOf(S.B)}. ${gameById[S.test].ask} ${HOST} #whowouldwin`;
async function record(ev) {
  const btn = ev.currentTarget, mine = run, box = $('#studio');
  SoundEngine.unlock(); SoundEngine.stopAll();
  btn.disabled = true;
  let studio, files;
  try { [studio, files] = await Promise.all([import('./studio.js'), import('./media.js')]); } catch { btn.disabled = false; toast('The recorder did not load. Check your connection.'); return; }
  if (run !== mine) return;
  if (!files.videoSupported()) { btn.disabled = false; toast("This browser can't record video. Try Chrome or Safari."); return; }
  arena.paused = true; box.hidden = false;
  const screen = el('div', { class: 'screen' }), bar = el('i');
  box.replaceChildren(screen, el('div', {}, el('b', { class: 'rec', text: '● REC' }), el('span', { class: 'bar' }, bar),
    el('p', { text: `Filming a ${Math.round(studio.CLIP_SECONDS)}-second replay. Stay on this page.` })));
  box.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  track('video_export_start', { test: S.test });
  try {
    const { blob, ext } = await studio.recordClip(mine.f, { site: HOST, mount: screen, onProgress: (k) => { bar.style.width = `${Math.round(k * 100)}%`; }, alive: () => run === mine });
    const name = fileName(ext), words = caption(), url = shareUrl({ pick: mine.pick }), menu = files.canShareFile(blob, name);
    const sent = (method) => track('share', { method, content: 'video' });
    const webm = ext === 'mp4' ? '' : ' This browser records WebM, which Instagram refuses.';
    const note = el('p', { class: 'small', text: (menu ? 'Pick the app in the menu, then paste the caption: we copy it for you.'
      : coarse ? 'Save it, then post it from TikTok or Instagram.' : 'TikTok and Instagram: we save the video and copy a caption, you add the file there. Facebook gets the link, not the video.') + webm });
    const saved = (r) => {
      if (r !== 'downloaded') return;
      toast('Video saved, caption copied!');
      if (coarse) note.textContent = `Saved. Open TikTok or Instagram and pick it from your gallery. Not there? Open this page in Chrome or Safari.${webm}`;
    };
    const share = async () => { const r = await files.share(blob, name, words); saved(r); sent(r); };
    const save = async () => { const r = menu ? await files.save(blob, name) : files.saveWithCaption(blob, name, words); if (menu && r === 'downloaded') toast('Video saved!'); else saved(r); sent(r); };
    const copyLink = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied!'); } catch { prompt('Copy this:', url); } sent('link'); };
    box.replaceChildren(el('video', { src: URL.createObjectURL(blob), controls: true, loop: true, playsinline: true, class: 'screen' }),
      el('div', {}, el('b', { text: 'Your video is ready 🎬' }),
        el('div', { class: 'send' },
          menu ? el('button', { type: 'button', class: 'btn gold wide', onclick: share }, '📤 Share to TikTok, Instagram…') : null,
          el('button', { type: 'button', class: `btn wide${menu ? '' : ' gold'}`, onclick: save }, '⬇️ Save video'),
          coarse ? null : [...files.UPLOADS.map((u) => el('a', { class: `btn ${u.id}`, href: u.url, target: '_blank', rel: 'noopener noreferrer', onclick: () => { saved(files.saveWithCaption(blob, name, words)); note.textContent = u.how + webm; sent(u.id); } }, `Post on ${u.name}`)),
            el('button', { type: 'button', class: 'btn', onclick: copyLink }, '🔗 Copy link'),
            el('a', { class: 'btn facebook', href: files.facebookUrl(url), target: '_blank', rel: 'noopener noreferrer', onclick: () => sent('facebook') }, 'Share on Facebook')]),
        note));
    box.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    track('video_export_done', { ext });
  } catch (e) {
    if (e.message === 'cancelled') return;
    box.replaceChildren(el('p', { text: e.message === 'hidden' ? 'Recording stopped because the page was hidden. Try again and stay here.' : "This browser couldn't record the clip. Chrome and Safari work best." }));
    track('error', { where: 'video', msg: String(e.name || e).slice(0, 60) });
  } finally { btn.disabled = false; if (run === mine) arena.paused = false; }
}
async function savePoster(ev) {
  const btn = ev.currentTarget, f = run.f;
  btn.disabled = true;
  try {
    const [studio, files] = await Promise.all([import('./studio.js'), import('./media.js')]);
    const r = await files.save(await files.canvasBlob(studio.poster(f, HOST)), fileName('png'));
    if (r === 'downloaded') toast('Picture saved!');
    track('share', { method: r, content: 'image' });
  } catch { toast('That did not work. Try again?'); }
  btn.disabled = false;
}
/** "Your friend bet on 50 Chickens." Whether they were right comes out with the result. */
let friend = null;
function friendBanner() {
  const raw = query.get('pick') || query.get('bet'); // ?bet= is the older link
  const k = raw === 'A' || raw === 'B' ? raw : raw && raw === S.A.e.id ? 'A' : raw && raw === S.B.e.id ? 'B' : null;
  if (!k) return;
  friend = { k, key: keyOf(S) };
  const box = $('#friend');
  box.replaceChildren('Your friend bet on ', el('b', { text: titleOf(S[k]) }), '. Think you’re smarter? Place yours.');
  box.hidden = false;
  track('challenge_open', { pick: k });
}

// ------------------------------------------------------------------ wiring
for (const b of $$('[data-bet]')) b.addEventListener('click', () => fight(b.dataset.bet));
$('#skipBtn').addEventListener('click', () => { arena.skip(); track('skip', { test: S.test }); });
$('#diceBtn').addEventListener('click', () => { SoundEngine.play('boing'); setMatch(randomMatch()); track('dice', { label: 'random' }); });
const soundBtn = $('#soundBtn');
const showSound = () => { soundBtn.textContent = SoundEngine.muted ? '🔇' : '🔊'; soundBtn.setAttribute('aria-pressed', String(!SoundEngine.muted)); };
soundBtn.addEventListener('click', () => { SoundEngine.muted = !SoundEngine.muted; showSound(); SoundEngine.play('pop'); });
addEventListener('click', () => SoundEngine.unlock(), { once: true, capture: true });

$('#hot').append(...presets.map((p) => {
  const m = fromPreset(p);
  const go = () => { SoundEngine.play('pick'); setMatch(fromPreset(p)); $('.app').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); track('preset_click', { label: `${p.a}-${p.b}` }); };
  return el('button', { type: 'button', class: 'hot-card', onclick: go }, el('b', { class: 'in-red', text: titleOf(m.A) }), el('i', { text: 'vs' }), el('b', { class: 'in-blue', text: titleOf(m.B) }));
}));

wheelBar.addEventListener('click', () => openWheel());
for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });

const how = $('#howDlg');
for (const a of $$('[data-how]')) a.addEventListener('click', async (e) => {
  if (!how.showModal || e.metaKey || e.ctrlKey) return; // the link still leads to the methodology page
  e.preventDefault();
  try { const n = await import('./notes.js'); $('#howBody').replaceChildren(...n.notes(S, el)); } catch { location.href = a.href; return; }
  how.showModal(); track('how_open', {});
});

// ------------------------------------------------------------------ the Daily
async function openDaily() {
  SoundEngine.play('click');
  let m;
  try { m = await import('./daily.js'); } catch { toast('The Daily did not load. Check your connection.'); return; }
  m.openDaily({ el, $, store, track, portrait, parse: parseCount, play: (n) => SoundEngine.play(n), reward: earnSpin, url: new URL('#daily', SITE).href,
    share: (text) => shareWords(text, null, 'daily'),
    watch(q) { setMatch(matchup(side(q.a, q.n), side(q.b), q.test)); fight('A', true); track('daily_watch', { test: q.test }); } });
}
for (const a of $$('[data-daily]')) a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); openDaily(); });
addEventListener('hashchange', () => {
  if (location.hash === '#daily') openDaily();
  else if (inHash()) location.replace(`${location.pathname}?${location.hash.slice(1)}`);
});

fit();
refresh({ url: false });
setActive('A'); openGroup('memes');
friendBanner();
showSound(); showStreak(); showWheelBar();
if (location.hash === '#daily' || query.get('guess') === '1') openDaily(); // guess: an old quiz link

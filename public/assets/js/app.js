/*
 * ClashLabs app: fighter picker (left), 3D arena (right), bets, fights, results, sharing, Daily Clash, fighter locks.
 * DOM is built with el() and textContent only (no innerHTML), so the CSP can forbid inline scripts.
 */
import { ROSTER, byId, CATEGORIES, PRESETS as ALL_PRESETS } from './data.js';
import { TESTS, testById, simulate, scorecard, tippingPoint, sideTitle, fmtCount, fmtInt, low, dqReason } from './physics.js';
import { Stage, festive } from './stage.js';
import { webglOK } from './gl.js';
import { thumb, prioritize } from './thumbs.js';
import { Sound } from './audio.js';
import { renderCard, canvasBlob, deliver, recordVideo, videoSupported, shareUrl, soundFor, setBrand, useText, ACTION_WORD, SITE_ROOT } from './share.js';
// explain.js (verdicts, commentary, worked formulas) loads with the first fight, not on first paint
let X = null, xLoad = null;
const loadText = () => xLoad || (xLoad = import('./explain.js').then((m) => { X = m; useText(m); return m; }));

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
/** createElement helper; null/false children and attributes are dropped (append(null) would print "null"). */
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k);
  return n;
}
const track = (name, params) => { try { window.Site && window.Site.track(name, params); } catch { /* analytics optional */ } };
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};
const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
const MAX_N = 1e9;
const CHIPS = [1, 5, 10, 50, 100, 1000, 1e6];

const cfg = window.SITE_CONFIG || {};
const siteHost = (() => { try { return new URL(cfg.siteUrl || location.href).host.replace(/^www\./, ''); } catch { return 'clashlabs'; } })();
const BRAND_NAME = cfg.siteName && cfg.siteName !== 'SITE_NAME' ? cfg.siteName : 'ClashLabs';
setBrand({ name: BRAND_NAME, domain: siteHost });

// ------------------------------------------------------------------ state
function parseCount(v) {
  if (typeof v === 'number') return clampN(v);
  const s = String(v || '').trim().toLowerCase().replace(/[, _×x]/g, '');
  const m = s.match(/^(\d+(?:\.\d+)?)(k|m|b|thousand|million|billion)?$/);
  if (!m) return null;
  const mult = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 }[m[2]] || 1;
  return clampN(parseFloat(m[1]) * mult);
}
function clampN(n) { return Math.max(1, Math.min(MAX_N, Math.round(n || 1))); }
// ------------------------------------------------------------------ locks
// fighter locks: see CLAUDE.md
const STARTERS = ['man', 'kid', 'ninja', 'knight', 'chicken', 'cat', 'gorilla', 'wolf', 'reindeer', 'elephant', 'horse'];
const UNLOCK_KEY = 'cl-unlock';
const unlocked = new Set([...STARTERS, ...store.get(UNLOCK_KEY, []).filter((id) => byId[id])]);
const isUnlocked = (id) => unlocked.has(id);
const openRoster = () => ROSTER.filter((e) => isUnlocked(e.id));
// seasonal matchups (Santa's reindeer) lead the list in their season and are hidden the rest of the year
const SEASON = festive();
const PRESETS = [...ALL_PRESETS.filter((p) => p.season === 'xmas' && SEASON), ...ALL_PRESETS.filter((p) => !p.season)];
const openPresets = () => PRESETS.filter((x) => isUnlocked(x.a) && isUnlocked(x.b));
const SEEN_KEY = 'cl-seen', seenList = store.get(SEEN_KEY, null), seen = new Set(seenList || []);
const keyOf = (p) => [p.a, p.na, p.b, p.nb, p.t].join('|');

function initialState() {
  const q = new URLSearchParams(location.search);
  const preset = new URLSearchParams(document.body.dataset.preset || '');
  const get = (k) => q.get(k) ?? preset.get(k);
  // first visit: men vs gorilla; later: the season's matchup if not seen yet, else an open matchup not seen yet
  const open = openPresets(), fresh = open.filter((x) => !seen.has(keyOf(x)));
  const pool = fresh.filter((x) => x.season).slice(0, 1).concat(fresh.some((x) => x.season) ? [] : fresh.length ? fresh : open);
  const p = (!seenList && PRESETS.find((x) => x.a === 'man' && x.b === 'gorilla')) || pool[Math.floor(Math.random() * pool.length)] || PRESETS[0];
  const st = { a: p.a, na: p.na, b: p.b, nb: p.nb, t: p.t, call: null };
  if (get('a') && byId[get('a')]) { st.a = get('a'); st.na = 1; }
  if (get('b') && byId[get('b')]) { st.b = get('b'); st.nb = 1; }
  if (get('na')) st.na = parseCount(get('na')) || 1;
  if (get('nb')) st.nb = parseCount(get('nb')) || 1;
  if (get('t') && testById[get('t')]) st.t = get('t');
  if (q.get('bet') === 'A' || q.get('bet') === 'B') st.friend = q.get('bet');
  st.guess = q.get('guess') === '1';
  return st;
}
const state = initialState();
let active = 'A';
let lastRes = null;
let playing = false;
/** The side as picked, and the side that competes (one champion on duel tests). */
const crowdOf = (k) => ({ e: byId[state[k === 'A' ? 'a' : 'b']], n: state[k === 'A' ? 'na' : 'nb'] });
const sideOf = (k) => (testById[state.t].duel ? { ...crowdOf(k), n: 1 } : crowdOf(k));
/** Why a test can't be held for this matchup (no arms to wrestle with, can't swim...), or null. */
function noContest(t, A = crowdOf('A').e, B = crowdOf('B').e) {
  const e = dqReason(t, A) ? A : dqReason(t, B) ? B : null;
  return e && `${e.plural} can't enter the ${testById[t].name.toLowerCase()}: ${lc(dqReason(t, e)).replace(/\.$/, '')}`;
}
const lc = low;
const nameOf = (s) => (s.n === 1 ? s.e.short : s.e.plural);
const titleOf = (s) => (s.n === 1 ? s.e.short : `${fmtCount(s.n)} ${s.e.plural}`);

// ------------------------------------------------------------------ arena
const canvas = $('#stage');
const arenaEl = $('#arena');
let stage = null;
const hasGL = webglOK();
if (hasGL) {
  try {
    stage = new Stage(canvas, { quality: coarse || innerWidth < 900 ? 'low' : 'high', reduced, onEvent, onFrame, festive: festive() });
  } catch (e) { stage = null; track('error', { where: 'webgl', msg: String(e && e.message || e).slice(0, 60) }); }
}
if (!stage) $('#nogl').hidden = false;
// a lost GPU context that never comes back shows #nogl, not a blank arena
canvas.addEventListener('webglcontextlost', () => { setTimeout(() => { if (stage && stage.eng.lost) { $('#nogl').hidden = false; track('error', { where: 'webgl', msg: 'context lost' }); } }, 3000); });
canvas.addEventListener('webglcontextrestored', () => { $('#nogl').hidden = true; });
const ro = new ResizeObserver(() => { if (stage) stage.setSize(arenaEl.clientWidth, arenaEl.clientHeight); });
ro.observe(arenaEl);

const tagA = $('#tagA'), tagB = $('#tagB'), meter = $('#meter'), meterA = $('#meterA'), meterB = $('#meterB'), knot = $('#meterKnot');
let lastMeter = null, frameN = 0, hudBottom = 0;
/** Tell the camera which canvas strips the UI covers. */
function updateInsets() {
  if (!stage) return;
  const a = arenaEl.getBoundingClientRect();
  hudBottom = $('.hud-top').getBoundingClientRect().bottom - a.top;
  meter.style.top = `${Math.round(hudBottom + 6)}px`; // under the title, even when a long matchup wraps onto two lines
  const top = hudBottom + (meter.classList.contains('show') ? 24 : 4);
  let bottom = 0;
  const cover = (n) => { if (!n || n.hidden) return; const r = n.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, a.bottom - r.top + 10); };
  if (!document.body.classList.contains('fighting') && !document.body.classList.contains('resulting')) cover($('#controls'));
  if (document.body.classList.contains('resulting')) cover(resultEl);
  stage.setInset(top, Math.min(bottom, a.height * 0.62));
}
function onFrame(info) {
  if (++frameN % 12 === 0) updateInsets();
  for (const [k, tag] of [['A', tagA], ['B', tagB]]) {
    const s = info.sides[k], n = sideOf(k).n;
    const show = s && s.pos && n > 1 && !document.body.classList.contains('resulting-m');
    if (show) tag.style.transform = `translate(${Math.round(s.pos[0])}px, ${Math.round(Math.max(s.pos[1], hudBottom + 30))}px) translate(-50%, -100%)`;
    tag.classList.toggle('show', !!show);
  }
  const on = info.phase === 'action' && lastRes && !['charge', 'sprint', 'wall'].includes(lastRes.test);
  meter.classList.toggle('show', !!on);
  if (on && info.meter !== lastMeter) {
    lastMeter = info.meter;
    const p = 50 + Math.max(-1, Math.min(1, info.meter)) * 50;
    meterA.style.width = p + '%'; meterB.style.width = (100 - p) + '%'; knot.style.left = p + '%';
  }
}
function renderTags() {
  for (const [k, tag] of [['A', tagA], ['B', tagB]]) {
    const s = sideOf(k);
    tag.textContent = `×${fmtCount(s.n)}`;
  }
}

// ------------------------------------------------------------------ callouts
const callout = $('#callout'), quip = $('#quip');
let calloutT = 0, quipT = 0;
function shout(text, cls = '') {
  callout.textContent = text;
  callout.className = 'callout ' + cls;
  void callout.offsetWidth;
  callout.classList.add('show');
  clearTimeout(calloutT); calloutT = setTimeout(() => callout.classList.remove('show'), 1100);
}
function say(text, ms = 2600) {
  quip.textContent = text;
  quip.classList.toggle('show', !!text);
  clearTimeout(quipT); if (text) quipT = setTimeout(() => quip.classList.remove('show'), ms);
}
let lines = [];
function onEvent(k, res, st) {
  soundFor(k, res, st);
  if (k === 'ready') shout('READY?');
  else if (k === 'go') {
    shout(ACTION_WORD[res.test], 'go');
    const c = X && X.commentary(res), line = (s, ms) => lines.push(setTimeout(() => { if (c && playing && lastRes === res) say(s); }, ms));
    if (c) { line(c.mid, 1100); line(c.late, (st ? st.D : 6) * 620); }
  } else if (k === 'impact' && (res.test === 'charge' || res.test === 'seesaw')) { arenaEl.animate && !reduced && arenaEl.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,3px)' }, { transform: 'translate(5px,-2px)' }, { transform: 'translate(0,0)' }], { duration: 260 }); }
  else if (k === 'end') { lines.forEach(clearTimeout); lines = []; say(''); setTimeout(() => { if (lastRes === res && playing) showResult(res); }, reduced ? 0 : 650); }
  else if (k === 'done') { playing = false; $('#skipBtn').hidden = true; document.body.classList.remove('fighting'); }
}

// ------------------------------------------------------------------ picker panel
const panel = $('#panel');
function setActive(k) {
  active = k;
  panel.dataset.active = k;
  for (const c of $$('.corner')) c.setAttribute('aria-pressed', String(c.dataset.corner === k));
  renderCounter();
}
for (const c of $$('.corner')) c.addEventListener('click', () => { setActive(c.dataset.corner); Sound.play('click'); });

function setImg(img, e) {
  prioritize(e);
  thumb(e, { size: 220 }).then((u) => { if (img.dataset.for === e.id) img.src = u; });
  img.dataset.for = e.id;
}
function renderCorners(changed) {
  for (const k of ['A', 'B']) {
    const s = sideOf(k);
    setImg($(`[data-cimg="${k}"]`), s.e);
    $(`[data-cname="${k}"]`).textContent = nameOf(s);
    $(`[data-ccount="${k}"]`).textContent = s.n > 1 ? `×${fmtCount(s.n)}` : '';
    $(`[data-betname="${k}"]`).textContent = nameOf(s);
    if (changed === k) { const c = $(`.corner[data-corner="${k}"]`); c.classList.remove('swapping'); void c.offsetWidth; c.classList.add('swapping'); }
  }
  $('#mA').textContent = titleOf(sideOf('A'));
  $('#mB').textContent = titleOf(sideOf('B'));
  const m = $('#matchup'); m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump');
  renderTags();
}
const countIn = $('#countIn');
function renderCounter() {
  const n = sideOf(active).n, t = testById[state.t];
  const duel = !!t.duel;
  $('#counter').classList.toggle('locked', duel);
  for (const b of $$('#counter button')) b.disabled = duel;
  countIn.disabled = duel;
  const note = $('#duelNote');
  note.hidden = !duel;
  if (duel) note.replaceChildren(`${t.emoji} ${t.name} is one-on-one, so each side sends one champion. `, el('button', { type: 'button', class: 'linkbtn', text: 'Use crowds →', onclick: () => setTest('tug') }));
  if (document.activeElement !== countIn) countIn.value = n.toLocaleString('en-US');
  countIn.setAttribute('aria-label', `How many in the ${active === 'A' ? 'red' : 'blue'} corner`);
  for (const c of $$('.chip')) c.setAttribute('aria-pressed', String(+c.dataset.n === n));
}
$('#chips').append(...CHIPS.map((n) => el('button', { type: 'button', class: 'chip', 'data-n': n, text: n >= 1e6 ? n / 1e6 + 'M' : n >= 1e3 ? n / 1e3 + 'K' : String(n), onclick: () => setCount(active, n) })));
function nextNice(n, dir) {
  const steps = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 1e8, 1e9];
  if (dir > 0) return steps.find((s) => s > n) || MAX_N;
  return [...steps].reverse().find((s) => s < n) || 1;
}
for (const b of $$('.step')) b.addEventListener('click', () => setCount(active, nextNice(state[active === 'A' ? 'na' : 'nb'], +b.dataset.dir)));
const commitCount = () => { const n = parseCount(countIn.value); if (n) setCount(active, n); else renderCounter(); };
countIn.addEventListener('change', commitCount);
countIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { commitCount(); countIn.blur(); } });

// categories + roster
let cat = 'all';
const cats = $('#cats');
cats.append(...[{ id: 'all', name: 'All', emoji: '✨' }, ...CATEGORIES].map((c) => el('button', { type: 'button', class: 'cat', role: 'tab', 'data-cat': c.id, 'aria-selected': String(c.id === cat), text: `${c.emoji} ${c.name}`, onclick: () => { cat = c.id; filterRoster(); Sound.play('click'); } })));
const roster = $('#roster');
roster.setAttribute('role', 'group');
const tiles = new Map();
ROSTER.forEach((e, i) => {
  const img = el('img', { alt: '', width: 110, height: 110, decoding: 'async' });
  const wrap = el('span', { class: 't-img' }, img);
  const badges = el('span', { class: 't-badges', 'aria-hidden': 'true' });
  const b = el('button', { type: 'button', class: 'tile', 'data-id': e.id, 'data-cat': e.cat, title: e.name, onclick: () => pick(e.id) },
    wrap, el('span', { class: 't-name', text: e.short }), badges, el('span', { class: 't-lock', 'aria-hidden': 'true', text: '🔒' }));
  b.style.setProperty('--i', i);
  thumb(e, { size: 220 }).then((u) => { img.src = u; img.onload = () => wrap.classList.add('loaded'); });
  roster.append(b);
  tiles.set(e.id, { b, badges });
});
function filterRoster() {
  for (const [, t] of tiles) t.b.hidden = !(cat === 'all' || t.b.dataset.cat === cat);
  for (const c of $$('.cat')) c.setAttribute('aria-selected', String(c.dataset.cat === cat));
}
function renderRoster() {
  for (const [id, t] of tiles) {
    const a = state.a === id, b = state.b === id;
    t.b.classList.toggle('is-A', a); t.b.classList.toggle('is-B', b);
    t.badges.replaceChildren(...[a && el('span', { class: 't-badge red', text: 'R' }), b && el('span', { class: 't-badge blue', text: 'B' })].filter(Boolean));
    const lk = !isUnlocked(id);
    t.b.setAttribute('aria-label', `${byId[id].name}${a ? ', red corner' : ''}${b ? ', blue corner' : ''}${lk ? ', locked: spin the wheel to unlock' : ''}`);
    t.b.classList.toggle('locked', lk);
  }
  const n = ROSTER.filter((e) => isUnlocked(e.id)).length;
  $('#unlockN').textContent = `${n}/${ROSTER.length}`;
  $('#unlockCount').textContent = n === ROSTER.length ? 'All fighters unlocked!' : `${n} of ${ROSTER.length} fighters unlocked`;
  $('#unlockBar').classList.toggle('done', n === ROSTER.length);
}
/** The clicker and the wheel (unlock.js + unlock.css, loaded on first use). */
function openUnlock(want) {
  Sound.unlock(); Sound.play('click');
  import('./unlock.js').then((m) => m.openUnlock({ el, $, store, Sound, track, thumb, toast, closeDialog, reduced, roster: ROSTER, isUnlocked, want,
    unlock(id) { unlocked.add(id); store.set(UNLOCK_KEY, [...unlocked].filter((x) => !STARTERS.includes(x))); renderRoster(); renderHot(); deck = []; },
    use(id) { pick(id); } }));
  track('unlock_open', { want: want || 'none' });
}
for (const b of [$('#unlockBtn'), $('#unlockBar')]) b.addEventListener('click', () => openUnlock());
function pick(id) {
  if (!isUnlocked(id)) { toast(`🔒 The ${lc(byId[id].short)} is locked. Tap the clicker and spin the wheel to unlock it!`); openUnlock(id); return; }
  const k = active;
  const nk = k === 'A' ? 'na' : 'nb';
  if (state[k === 'A' ? 'a' : 'b'] !== id) state[nk] = 1; // a new fighter starts as one: 50 chickens shouldn't become 50 elephants
  state[k === 'A' ? 'a' : 'b'] = id;
  state.call = null;
  Sound.play('pick');
  const t = tiles.get(id).b; t.classList.remove('picked'); void t.offsetWidth; t.classList.add('picked');
  refresh(k);
  track('pick', { side: k, id });
  if (k === 'A') setActive('B');
}
$('#swapBtn').addEventListener('click', () => {
  [state.a, state.b, state.na, state.nb] = [state.b, state.a, state.nb, state.na];
  Sound.play('pick'); refresh('both');
});
function setCount(k, n) {
  state[k === 'A' ? 'na' : 'nb'] = clampN(n);
  state.call = null; Sound.play('click');
  refresh(k);
}

// tests dock
const testsEl = $('#tests');
// each test's badge colour (hue)
const HUE = { brawl: 352, tug: 28, sumo: 8, arm: 285, lift: 205, truck: 45, charge: 18, sprint: 150, seesaw: 178, wall: 318 };
testsEl.append(...TESTS.map((t) => {
  const b = el('button', { type: 'button', class: 'test', role: 'radio', 'data-test': t.id, title: t.blurb, onclick: () => setTest(t.id) },
    el('span', { class: 'em', 'aria-hidden': 'true' }, el('span', { text: t.emoji })), el('span', { class: 'tn', text: t.short }), el('span', { class: 'fx', text: t.formula }));
  b.style.setProperty('--h', HUE[t.id] ?? 45);
  return b;
}));
testsEl.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  let i = TESTS.findIndex((t) => t.id === state.t), n;
  do { i = (i + d + TESTS.length) % TESTS.length; n = TESTS[i]; } while (noContest(n.id));
  setTest(n.id); $(`[data-test="${n.id}"]`).focus();
});
function renderTests() {
  for (const b of $$('.test')) {
    const on = b.dataset.test === state.t, nc = noContest(b.dataset.test);
    b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    b.classList.toggle('na', !!nc); b.setAttribute('aria-disabled', String(!!nc));
    b.title = nc || testById[b.dataset.test].blurb;
  }
  const t = testById[state.t];
  $('#lawName').textContent = t.law; $('#lawF').textContent = t.formula;
  $('#law').title = `What does ${t.formula} mean?`; $('#law').setAttribute('aria-label', `${t.law}: ${t.formula}. What does it mean?`);
  renderChallenge();
}
/** A friend's challenge link (?bet=A|B): show their call until this matchup is fought. */
function renderChallenge() {
  const c = $('#challenge');
  const f = state.friend;
  if (!f || !friendMatch || friendMatch !== matchKey()) {
    const ask = !seen.has(matchKey());
    c.hidden = !ask; c.className = 'challenge'; c.textContent = '🤔 Who wins? Tap your bet.';
    document.body.classList.toggle('challenged', ask);
    return;
  }
  const s = sideOf(f);
  c.hidden = false;
  c.className = 'challenge ' + (f === 'A' ? 'red' : 'blue');
  c.textContent = `🤝 Your friend bet on ${s.n === 1 ? 'the ' + lc(s.e.short) : fmtCount(s.n) + ' ' + lc(s.e.plural)}. What's your call?`;
  document.body.classList.add('challenged');
}
function matchKey() { return [state.a, state.na, state.b, state.nb, state.t].join('|'); }
const friendMatch = state.friend ? [state.a, state.na, state.b, state.nb, state.t].join('|') : null;
function setTest(id) {
  const nc = noContest(id);
  if (nc) { toast(nc + '.'); Sound.play('click'); return; }
  state.t = id; state.call = null; Sound.play('click'); refresh(); track('test_select', { test: id });
}

function syncUrl() {
  const q = new URLSearchParams(location.search);
  q.set('a', state.a); q.set('na', String(state.na)); q.set('b', state.b); q.set('nb', String(state.nb)); q.set('t', state.t);
  if (!state.friend || friendMatch !== matchKey()) q.delete('bet');
  q.delete('guess');
  history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`);
}
function refresh(changed) {
  const nc = noContest(state.t);
  if (nc) { state.t = 'tug'; toast(`${nc}, so it's tug of war instead.`); }
  hideResult();
  playing = false;
  document.body.classList.remove('fighting');
  $('#skipBtn').hidden = true;
  say('');
  renderCorners(changed === 'both' ? null : changed); renderCounter(); renderRoster(); renderTests();
  if (stage) stage.setMatch(sideOf('A'), sideOf('B'), state.t);
  Sound.warm({ ids: [sideOf('A').e.id, sideOf('B').e.id], test: state.t });
  syncUrl();
}

// ------------------------------------------------------------------ fight
function fight(call = null) {
  Sound.unlock(); loadText();
  state.call = call;
  const res = simulate(state.t, sideOf('A'), sideOf('B'));
  lastRes = res;
  Sound.play('prep', { ids: [res.sides.A.e.id, res.sides.B.e.id], test: state.t, res });
  hideResult();
  track('fight', { test: state.t, a: state.a, b: state.b, na: state.na, nb: state.nb, call: call || 'none' });
  if (!stage) { playing = true; showResult(res); playing = false; return; }
  playing = true;
  document.body.classList.add('fighting');
  $('#skipBtn').hidden = false;
  stage.play(res);
  if (innerWidth < 900) { const r = arenaEl.getBoundingClientRect(); if (r.top < 0 || r.top > 80) scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); }
}
$('#fightBtn').addEventListener('click', () => fight());
for (const b of $$('.bet')) b.addEventListener('click', () => { Sound.play('click'); fight(b.dataset.bet); });
$('#skipBtn').addEventListener('click', () => { if (stage) stage.skip(); track('skip', { test: state.t }); });
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'f' || e.key === 'F' || (e.key === 'Enter' && e.target === document.body)) { e.preventDefault(); fight(); }
  if (e.key === 'Escape' && !$('#result').hidden) hideResult();
});
const soundBtn = $('#soundBtn');
function renderSound() { const on = Sound.enabled; soundBtn.textContent = on ? '🔊' : '🔇'; soundBtn.setAttribute('aria-pressed', String(on)); soundBtn.setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); }
soundBtn.addEventListener('click', () => { Sound.enabled = !Sound.enabled; renderSound(); if (Sound.enabled) { Sound.unlock(); Sound.play('click'); } });
renderSound();

/** Unlocked fighters, the lighter as a crowd near its tipping point. */
function randomMatch() {
  const pool = openRoster(), any = () => pool[Math.floor(Math.random() * pool.length)];
  for (let i = 0; i < 40; i++) {
    const [x, y] = [any(), any()].sort((p, q) => p.mass - q.mass), t = TESTS[Math.floor(Math.random() * TESTS.length)];
    if (x.id === y.id || noContest(t.id, x, y)) continue;
    const tp = t.duel ? {} : tippingPoint(t.id, x, y, 1);
    const n = tp.n ? nice(tp.n * (0.7 + Math.random() * 0.6)) : 1;
    if (n > 1e6) continue;
    return { a: x.id, na: n, b: y.id, nb: 1, t: t.id, label: 'random' };
  }
  return null;
}
// surprise me: the open presets and as many random pairings of unlocked fighters, shuffled
let deck = [];
$('#diceBtn').addEventListener('click', () => {
  if (!deck.length) { const open = openPresets(); deck = [...open, ...Array(Math.max(6, open.length)).fill(null)].sort(() => Math.random() - 0.5); }
  let p = deck.pop() || randomMatch();
  if (p && p.a === state.a && p.b === state.b && p.t === state.t) p = randomMatch() || p;
  if (!p) return;
  Object.assign(state, { a: p.a, na: p.na, b: p.b, nb: p.nb, t: p.t, call: null });
  Sound.play('pick'); refresh('both'); setActive('A');
  track('dice', { label: p.label });
});

// ------------------------------------------------------------------ result
const resultEl = $('#result');
let resultCtx = null;
function tipFor(res) {
  const { A, B } = res.sides;
  if (res.winner !== 'A' && res.winner !== 'B') {
    if (res.winner === 'none') return null;
    const tp = tippingPoint(res.test, A.e, B.e, B.n);
    return tp.n ? { key: 'A', n: tp.n, line: X.tippingSentence(res.test, A.e, B.e, B.n, tp) } : null;
  }
  const [W, L, wk, lk] = res.winner === 'A' ? [A, B, 'A', 'B'] : [B, A, 'B', 'A'];
  // a crowd that won: how few would still win? otherwise: how many losers would it take?
  if (W.n > 1) {
    const tp = tippingPoint(res.test, W.e, L.e, L.n);
    if (tp.n && tp.n < W.n) return { key: wk, n: tp.n, line: `You only needed ${fmtInt(tp.n)} ${lc(tp.n === 1 ? W.e.short : W.e.plural)}.`, few: true };
  }
  const tp = tippingPoint(res.test, L.e, W.e, W.n);
  return { key: lk, n: tp.n, line: X.tippingSentence(res.test, L.e, W.e, W.n, tp) };
}
function showResult(res) {
  if (!X) { loadText().then(() => { if (lastRes === res) showResult(res); }); return; }
  const ex = X.explain(res);
  const tip = tipFor(res);
  const sc = scorecard(res.sides.A, res.sides.B);
  resultCtx = { res, ex, tip, sc };
  seen.add(matchKey()); store.set(SEEN_KEY, [...seen].slice(-300)); renderChallenge();
  const title = $('#rTitle');
  title.textContent = ex.headline + (res.winner === 'A' || res.winner === 'B' ? '!' : '');
  title.className = 'r-title ' + (res.winner === 'A' ? 'red' : res.winner === 'B' ? 'blue' : 'gold');
  $('#rLine').textContent = tip ? tip.line : ex.verdict;
  const law = testById[res.test];
  $('#rLaw').replaceChildren(el('span', { class: 'law-i', 'aria-hidden': 'true', text: '⚛' }), el('b', { text: law.law }), el('code', { text: law.formula }));
  // the user's bet
  const callEl = $('#rCall');
  callEl.hidden = true;
  if (state.call && (res.winner === 'A' || res.winner === 'B')) {
    const right = state.call === res.winner;
    const s = store.get('cl-calls', { n: 0, right: 0, streak: 0, best: 0 });
    if (!res._scored) {
      res._scored = true;
      s.n++; if (right) { s.right++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
      store.set('cl-calls', s);
      track('call_result', { right: right ? 1 : 0, test: res.test });
    }
    callEl.hidden = false;
    callEl.className = 'r-call ' + (right ? 'good' : 'bad');
    callEl.textContent = right ? `✅ You called it!${s.streak > 1 ? ` 🔥 ${s.streak} in a row` : ''}` : '❌ Physics disagrees with you';
  }
  if (state.friend && friendMatch === matchKey() && (res.winner === 'A' || res.winner === 'B')) {
    const fr = state.friend === res.winner, me = state.call ? state.call === res.winner : null;
    callEl.hidden = false;
    callEl.className = 'r-call ' + (me === false ? 'bad' : 'good');
    callEl.textContent = me === null ? (fr ? '🤝 Your friend called it.' : '🤝 Your friend got it wrong.')
      : me && !fr ? '🏆 You beat your friend!' : !me && fr ? '😬 Your friend was right. Rematch them?' : me ? '🤝 You both called it.' : '🤝 You were both wrong.';
    track('challenge_result', { me: me === null ? 'none' : me ? 1 : 0, friend: fr ? 1 : 0 });
    state.friend = null; renderChallenge(); syncUrl();
  }
  // actions
  const tryBtn = $('#tryBtn');
  if (tip && tip.n && tip.n !== res.sides[tip.key].n && tip.n <= MAX_N) {
    const e = res.sides[tip.key].e;
    tryBtn.hidden = false;
    tryBtn.textContent = `Try ${fmtCount(tip.n)} ${tip.n === 1 ? e.short : e.plural} →`;
    tryBtn.onclick = () => { state[tip.key === 'A' ? 'na' : 'nb'] = tip.n; refresh(tip.key); fight(); track('try_tipping', { test: res.test, n: tip.n }); };
  } else tryBtn.hidden = true;
  let i = TESTS.findIndex((t) => t.id === res.test), next;
  do { i = (i + 1) % TESTS.length; next = TESTS[i]; } while (noContest(next.id));
  $('#nextBtn').textContent = `${next.emoji} ${next.short} →`;
  $('#nextBtn').onclick = () => { state.t = next.id; refresh(); fight(); track('next_test', { test: next.id }); };
  $('#rScore').replaceChildren(...sc.map((r, j) => {
    const t = TESTS[j];
    const w = r.winner === 'A' ? res.sides.A : r.winner === 'B' ? res.sides.B : null;
    const b = el('button', { type: 'button', class: `sc ${r.winner} ${t.id === res.test ? 'current' : ''}`, 'data-tip': `${t.short}: ${w ? nameOf(w) : r.winner === 'draw' ? 'draw' : 'no contest'}`, 'aria-label': `Watch ${t.name}`, text: t.emoji,
      onclick: () => { if (noContest(t.id)) return; state.t = t.id; state.na = res.sides.A.n; state.nb = res.sides.B.n; refresh(); fight(); track('scorecard_watch', { test: t.id }); } });
    b.style.setProperty('--i', j);
    return b;
  }));
  $('#rWhy').replaceChildren(...ex.why.slice(0, 4).map((w) => el('li', { text: w })));
  $('#rWhy').hidden = true; $('#whyBtn').setAttribute('aria-expanded', 'false');
  resultEl.hidden = false;
  $('#skipBtn').hidden = true;
  document.body.classList.add('resulting');
  window.Site && window.Site.renderAds && window.Site.renderAds();
  track('result', { test: res.test, winner: res.winner, a: res.sides.A.e.id, b: res.sides.B.e.id });
}
function hideResult() { resultEl.hidden = true; document.body.classList.remove('resulting'); }
$('#rClose').addEventListener('click', () => {
  hideResult(); Sound.play('click');
  // the outro may still be playing: hand the controls back now instead of when it ends
  if (playing) { playing = false; document.body.classList.remove('fighting'); $('#skipBtn').hidden = true; }
});

// the formula chip: what each symbol means, worked through with the contestants on screen
function openLaw(tid = state.t) {
  if (!X) { loadText().then(() => openLaw(tid)); return; }
  const t = testById[tid];
  $('#lawTitle').textContent = `${t.emoji} ${t.name}`;
  $('#lawBigName').textContent = t.law; $('#lawBig').textContent = t.formula;
  $('#lawIdea').textContent = t.idea;
  $('#lawTerms').replaceChildren(...t.terms.map(([s, d]) => el('div', null, el('dt', null, el('code', { text: s })), el('dd', { text: d }))));
  const es = [crowdOf('A').e, crowdOf('B').e].filter((e, i, a) => a.indexOf(e) === i);
  $('#lawEx').replaceChildren(...es.map((e) => el('li', null, el('b', { text: `${e.short}: ` }), X.worked(tid, e))));
  $('#lawDuel').hidden = !t.duel;
  if (t.duel) $('#lawDuel').textContent = `A one-on-one test: ${t.solo}.`;
  $('#lawMore').href = `tests.html#${tid}`;
  Sound.play('click');
  $('#lawDlg').showModal();
  track('law_open', { test: tid });
}
$('#law').addEventListener('click', () => openLaw());
$('#rLaw').addEventListener('click', () => openLaw(resultCtx ? resultCtx.res.test : state.t));
$('#rematchBtn').addEventListener('click', () => { refresh(); fight(); track('rematch', { test: state.t }); });
$('#whyBtn').addEventListener('click', () => { const w = $('#rWhy'); w.hidden = !w.hidden; $('#whyBtn').setAttribute('aria-expanded', String(!w.hidden)); track('why_open', {}); });

// ------------------------------------------------------------------ sharing
function shareText() {
  const { res, ex, tip } = resultCtx;
  const t = testById[res.test];
  return `${sideTitle(res.sides.A)} vs ${sideTitle(res.sides.B)}, ${t.name}: ${ex.headline.toLowerCase().replace(/^./, (c) => c.toUpperCase())}. ${tip ? tip.line : ''} Who would win?`;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2600);
}
$('#shareLinkBtn').addEventListener('click', async () => {
  if (!resultCtx) return;
  const url = shareUrl(state);
  const text = shareText();
  if (navigator.share && coarse) {
    try { await navigator.share({ title: document.title, text, url }); track('share', { method: 'native', content: 'link' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copied. Paste it anywhere!'); }
  catch { prompt('Copy this link:', url); }
  track('share', { method: 'copy', content: 'link' });
});
$('#challengeBtn').addEventListener('click', async () => {
  if (!resultCtx) return;
  // the same matchup without the answer, with your call for your friend to beat
  const bet = state.call || resultCtx.res.winner;
  const url = shareUrl(state, { bet: bet === 'A' || bet === 'B' ? bet : null });
  const s = sideOf(bet === 'B' ? 'B' : 'A');
  const t = testById[state.t];
  const text = `${sideTitle(sideOf('A'))} vs ${sideTitle(sideOf('B'))} at ${t.name.toLowerCase()}. I say ${titleOf(s)} ${s.n === 1 ? 'wins' : 'win'}. Can you beat my call?`;
  if (navigator.share && coarse) {
    try { await navigator.share({ title: document.title, text, url }); track('share', { method: 'native', content: 'challenge' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Challenge copied. Send it to a friend!'); }
  catch { prompt('Copy this link:', url); }
  track('share', { method: 'copy', content: 'challenge' });
});
$('#cardBtn').addEventListener('click', async () => {
  if (!resultCtx) return;
  const btn = $('#cardBtn'); btn.disabled = true;
  try {
    const cv = await renderCard(resultCtx.res, { tipping: resultCtx.tip && resultCtx.tip.line, scorecard: resultCtx.sc });
    const blob = await canvasBlob(cv);
    const r = await deliver(blob, `${BRAND_NAME.toLowerCase()}-${state.a}-vs-${state.b}-${state.t}.png`, shareText() + ' ' + shareUrl(state));
    if (r === 'downloaded') toast('Image saved!');
    track('share', { method: r, content: 'image' });
  } finally { btn.disabled = false; }
});
const exporter = $('#exporter');
let exportBlob = null;
$('#videoBtn').addEventListener('click', async () => {
  if (!resultCtx) return;
  if (!videoSupported()) { toast("Your browser can't record video. Try Chrome or Safari."); return; }
  exportBlob = null;
  $('#exportTitle').textContent = 'Recording your clip…';
  $('#exportNote').textContent = 'Keep this tab open. It records in real time, about 12 seconds.';
  $('#exportBar').style.width = '0%';
  const v = $('#exportPreview'); v.hidden = true; v.removeAttribute('src');
  $('#exportSave').hidden = true;
  exporter.showModal();
  track('video_export_start', { test: state.t });
  if (stage) stage.paused = true;
  try {
    const { blob, ext } = await recordVideo(resultCtx.res, {
      onProgress: (k) => { $('#exportBar').style.width = Math.round(k * 100) + '%'; },
      tipping: resultCtx.tip && resultCtx.tip.line,
      endText: `Try yours at ${siteHost}`
    });
    exportBlob = { blob, ext };
    v.src = URL.createObjectURL(blob); v.hidden = false; v.muted = true; v.loop = true; v.play().catch(() => {});
    $('#exportTitle').textContent = 'Your clip is ready 🎬';
    $('#exportNote').textContent = ext === 'mp4' ? 'Vertical 1080×1920, ready for TikTok, Reels and Shorts.' : 'Vertical 1080×1920 (WebM). Most apps accept it. Convert to MP4 if one refuses.';
    $('#exportSave').hidden = false;
    track('video_export_done', { ext });
  } catch (e) {
    $('#exportTitle').textContent = 'Recording failed';
    $('#exportNote').textContent = "Your browser couldn't record this clip. Try Chrome on desktop or Android.";
    track('error', { where: 'video', msg: String(e && e.name || e).slice(0, 60) });
  } finally { if (stage) stage.paused = false; }
});
$('#exportSave').addEventListener('click', async () => {
  if (!exportBlob) return;
  const r = await deliver(exportBlob.blob, `${BRAND_NAME.toLowerCase()}-${state.a}-vs-${state.b}-${state.t}.${exportBlob.ext}`, shareText() + ' ' + shareUrl(state));
  if (r === 'downloaded') toast('Video saved!');
  track('share', { method: r, content: 'video' });
});
$('#exportClose').addEventListener('click', () => closeDialog(exporter));

function closeDialog(d) {
  if (!d.open) return;
  if (reduced) { d.close(); return; }
  d.classList.add('closing');
  setTimeout(() => { d.classList.remove('closing'); d.close(); }, 150);
}
for (const d of $$('dialog')) {
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(d); });
  d.addEventListener('click', (e) => { if (e.target === d) closeDialog(d); });
  for (const b of $$('[data-close]', d)) b.addEventListener('click', () => closeDialog(d));
}

// ------------------------------------------------------------------ hot matchups (below the fold)
// a matchup with a locked fighter shows a lock and opens the wheel on that fighter
const hotCards = PRESETS.map((p) => {
  const ia = el('img', { alt: '', width: 96, height: 96, loading: 'lazy' }), ib = el('img', { alt: '', width: 96, height: 96, loading: 'lazy' });
  thumb(byId[p.a], { size: 220 }).then((u) => { ia.src = u; });
  thumb(byId[p.b], { size: 220 }).then((u) => { ib.src = u; });
  const b = el('button', { type: 'button', class: 'hot-card', onclick: () => {
    const shut = [p.a, p.b].find((id) => !isUnlocked(id));
    if (shut) { toast(`🔒 Unlock the ${lc(byId[shut].short)} on the wheel to play this one!`); openUnlock(shut); return; }
    Object.assign(state, { a: p.a, na: p.na, b: p.b, nb: p.nb, t: p.t, call: null });
    refresh('both');
    scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    setTimeout(() => fight(), reduced ? 0 : 700);
    track('preset_click', { label: p.label });
  } }, ia, el('span', { class: 'vs', text: 'VS' }), ib, el('span', { class: 'lbl', text: p.label }), el('span', { class: 'em', text: `${testById[p.t].emoji} ${testById[p.t].name}` }),
  el('span', { class: 't-lock', 'aria-hidden': 'true', text: '🔒' }));
  return { p, b };
});
/** Open matchups first, locked ones after (greyed, with a lock). Runs again after every unlock. */
function renderHot() {
  const open = (c) => isUnlocked(c.p.a) && isUnlocked(c.p.b);
  for (const c of hotCards) { c.b.classList.toggle('lk', !open(c)); c.b.setAttribute('aria-label', open(c) ? c.p.label : `${c.p.label} (locked)`); }
  $('#hot').replaceChildren(...hotCards.filter(open).map((c) => c.b), ...hotCards.filter((c) => !open(c)).map((c) => c.b));
}
renderHot();

// ------------------------------------------------------------------ daily clash (dialog)
const DAY0 = Date.UTC(2026, 11, 1);
function dayNumber(d = new Date()) { return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - DAY0) / 864e5) + 1; }
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function nice(x) { if (x < 10) return Math.max(1, Math.round(x)); const p = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; }
/** The day's matchup among these fighters (seeded by the day). */
function dailyMatch(day, pool = ROSTER) {
  const rnd = mulberry32(day * 7919 + 17);
  let best = null;
  for (let i = 0; i < 120; i++) {
    const a = pool[Math.floor(rnd() * pool.length)], b = pool[Math.floor(rnd() * pool.length)];
    if (a.id === b.id) continue;
    const tp = tippingPoint('tug', a, b, 1);
    const na = tp.n ? nice(tp.n * (0.55 + rnd() * 1.1)) : 1;
    if (na > 1e8) continue;
    const cand = dailyFrom(a, na, b);
    if (!cand) continue;
    if (cand.winsA >= 2 && cand.winsA <= cand.sc.length - 2) return cand;
    if (!best) best = cand;
  }
  return best;
}
/** Only the tests both sides can enter and that have a winner; at least 6 of the 9, or null. */
function dailyFrom(a, na, b) {
  const A = { e: a, n: na }, B = { e: b, n: 1 };
  const sc = scorecard(A, B).filter((r) => !r.dq && (r.winner === 'A' || r.winner === 'B'));
  if (sc.length < 6) return null;
  return { A, B, sc, tests: sc.map((r) => testById[r.test]), winsA: sc.filter((r) => r.winner === 'A').length };
}
/** Today's matchup, kept for the whole day so an unlock mid-day doesn't change it. */
function todaysMatch(day, played) {
  const kept = store.get('cl-daily-match', null);
  if (kept && kept.day === day && byId[kept.a] && byId[kept.b]) { const m = dailyFrom(byId[kept.a], kept.na, byId[kept.b]); if (m) return m; }
  // played today before matchups followed the unlocks: that was the whole roster's match
  const m = played ? dailyMatch(day) : dailyMatch(day, openRoster()) || dailyMatch(day);
  if (m) store.set('cl-daily-match', { day, a: m.A.e.id, na: m.A.n, b: m.B.e.id });
  return m;
}
const DAILY_KEY = 'cl-daily-v5'; // v5: 10 tests with the wall run; v2–v4 still count for the streak
function dailyStreak(day) {
  const all = { ...store.get('cl-daily-v2', {}), ...store.get('cl-daily-v3', {}), ...store.get('cl-daily-v4', {}), ...store.get(DAILY_KEY, {}) };
  let s = 0;
  while (all[day - s]) s++;
  return s;
}
let dailyBuilt = false;
function buildDaily() {
  dailyBuilt = true;
  const day = dayNumber();
  const all = store.get(DAILY_KEY, {});
  const saved = all[day];
  const m = todaysMatch(day, !!saved);
  if (!m) { $('#dailyMatch').replaceChildren(el('p', { text: 'No Daily Clash today. Come back tomorrow!' })); return; }
  $('#dailyNum').textContent = '#' + day;
  const T = m.tests;
  const picks = saved ? saved.picks.slice() : Array(T.length).fill(null);
  const side = (s, cls) => { const img = el('img', { alt: '', width: 96, height: 96 }); thumb(s.e, { size: 220 }).then((u) => { img.src = u; }); return el('div', { class: `daily-side ${cls}` }, img, el('span', { text: sideTitle(s) })); };
  $('#dailyMatch').replaceChildren(side(m.A, 'red'), el('span', { class: 'vs', text: 'VS' }), side(m.B, 'blue'));
  const rows = T.map((t, i) => {
    const mk = (k, cls, s) => el('button', { type: 'button', class: `pickbtn ${cls}`, 'aria-pressed': String(picks[i] === k), text: s.n === 1 || t.duel ? s.e.short : `${fmtCount(s.n)} ${s.e.plural}`,
      onclick: () => { if (saved || locked) return; picks[i] = k; renderRows(); Sound.play('click'); } });
    return el('li', { class: 'daily-row' }, el('span', { class: 't', text: `${t.emoji} ${t.name}` }), mk('A', 'red', m.A), mk('B', 'blue', m.B), el('span', { class: 'mark', 'aria-hidden': 'true' }));
  });
  let locked = !!saved;
  $('#dailyRows').replaceChildren(...rows);
  function renderRows() {
    rows.forEach((li, i) => { const [, a, b] = li.children; a.setAttribute('aria-pressed', String(picks[i] === 'A')); b.setAttribute('aria-pressed', String(picks[i] === 'B')); a.disabled = b.disabled = locked; });
    $('#dailyLock').disabled = locked || picks.some((p) => !p);
  }
  function reveal(animate) {
    let score = 0;
    rows.forEach((li, i) => {
      const ok = picks[i] === m.sc[i].winner;
      if (ok) score++;
      const show = () => {
        li.classList.add('revealed');
        li.lastChild.textContent = ok ? '✅' : '❌';
        if (!li.querySelector('.watch')) li.append(el('button', { type: 'button', class: 'btn watch', text: '▶ Watch', onclick: () => {
          Object.assign(state, { a: m.A.e.id, na: m.A.n, b: m.B.e.id, nb: m.B.n, t: T[i].id, call: null });
          closeDialog($('#daily')); refresh('both'); setTimeout(() => fight(), 250); track('daily_watch', { test: T[i].id });
        } }));
        li.style.gridTemplateColumns = 'minmax(0,1fr) auto auto auto auto';
      };
      if (animate && !reduced) setTimeout(() => { show(); Sound.play(ok ? 'pick' : 'click'); }, 350 * i); else show();
    });
    const finish = () => {
      const s = dailyStreak(day);
      if (animate) Sound.play(score >= T.length / 2 ? 'win' : 'draw');
      $('#dailyResult').textContent = `${score}/${T.length} ${score === T.length ? '🧠 Perfect! You think like physics.' : score >= T.length - 2 ? '💪 Strong instincts.' : score >= T.length / 2 ? '🤔 Physics surprised you.' : '😵 Physics wins today.'}${s > 1 ? ` · 🔥 ${s}-day streak` : ''}`;
      $('#dailyShare').hidden = false;
      $('#dailyShare').onclick = async () => {
        const grid = T.map((t, i) => `${t.emoji}${picks[i] === m.sc[i].winner ? '🟩' : '🟥'}`).join(' ');
        const text = `${BRAND_NAME} Daily #${day}\n${sideTitle(m.A)} vs ${sideTitle(m.B)}\n${grid}\n${score}/${T.length}${s > 1 ? ` · 🔥 ${s}` : ''}\n${new URL('./#daily', SITE_ROOT).href}`;
        if (navigator.share && coarse) { try { await navigator.share({ text }); track('share', { method: 'native', content: 'daily' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(text); toast('Score copied. Paste it in your group chat!'); } catch { prompt('Copy your score:', text); }
        track('share', { method: 'copy', content: 'daily' });
      };
    };
    if (animate && !reduced) setTimeout(finish, 350 * T.length); else finish();
    return score;
  }
  $('#dailyLock').onclick = () => {
    locked = true;
    const score = reveal(true);
    const st = store.get(DAILY_KEY, {});
    st[day] = { picks, score };
    store.set(DAILY_KEY, st);
    renderRows();
    track('daily_lock', { day, score });
  };
  renderRows();
  if (saved) reveal(false);
}
function openDaily() { if (!dailyBuilt) buildDaily(); $('#daily').showModal(); track('daily_open', {}); }
for (const a of $$('[data-daily]')) a.addEventListener('click', (e) => { if (!$('#daily')) return; e.preventDefault(); openDaily(); });

// ------------------------------------------------------------------ guess how many (quiz)
const guessDlg = $('#guess');
let puzzle = null, guessed = null;
const toLog = (n) => Math.round(Math.log10(n) * 100);
const fromLog = (v) => { const x = Math.pow(10, v / 100); return x < 10 ? Math.round(x) : nice(x); };
function validPuzzle(e, opp, nOpp, t) {
  if (e.id === opp.id) return null;
  const tp = tippingPoint(t, e, opp, nOpp);
  return tp.n && tp.n >= 2 && tp.n <= MAX_N ? tp.n : null;
}
/** A matchup with a real tipping point: "how many X beat Y?" From a shared link it uses the matchup on screen. */
function pickPuzzle(fromLink) {
  if (fromLink) {
    const A = sideOf('A'), B = sideOf('B');
    const n = validPuzzle(A.e, B.e, B.n, state.t);
    if (n) return { e: A.e, opp: B.e, nOpp: B.n, t: state.t, n };
  }
  const seen = store.get('cl-guess', { n: 0, stars: 0, last: [] }), pool = openRoster();
  for (let i = 0; i < 160; i++) {
    const e = pool[Math.floor(Math.random() * pool.length)], opp = pool[Math.floor(Math.random() * pool.length)];
    const t = TESTS[Math.floor(Math.random() * TESTS.length)].id;
    if (e.mass >= opp.mass || seen.last.includes(`${e.id}|${opp.id}|${t}`)) continue;
    const n = validPuzzle(e, opp, 1, t);
    if (n) return { e, opp, nOpp: 1, t, n };
  }
  return { e: byId.chicken, opp: byId.wolf, nOpp: 1, t: 'tug', n: 64 };
}
function oppText(p) { return p.nOpp === 1 ? `1 ${lc(p.opp.short)}` : `${fmtInt(p.nOpp)} ${lc(p.opp.plural)}`; }
function openGuess(p) {
  puzzle = p; guessed = null;
  $('#gQ').textContent = `How many ${lc(p.e.plural)} does it take to beat ${oppText(p)} ${testById[p.t].at}?`;
  const side = (e, cls, label) => { const img = el('img', { alt: '', width: 96, height: 96 }); thumb(e, { size: 220 }).then((u) => { img.src = u; }); return el('div', { class: `daily-side ${cls}` }, img, el('span', { text: label })); };
  $('#gMatch').replaceChildren(side(p.e, 'red', `? ${p.e.plural}`), el('span', { class: 'vs', text: 'VS' }), side(p.opp, 'blue', sideTitle({ e: p.opp, n: p.nOpp })));
  const r = $('#gRange'); r.disabled = false; r.value = String(toLog(10)); showGuessVal();
  $('#gGo').hidden = false; $('#gWatch').hidden = true; $('#gShare').hidden = true; $('#gNext').hidden = true;
  $('#gLess').disabled = $('#gMore').disabled = false;
  $('#gResult').textContent = '';
  if (!guessDlg.open) guessDlg.showModal();
  track('guess_open', { test: p.t });
}
function guessN() { return clampN(fromLog(+$('#gRange').value)); }
function showGuessVal() { $('#gVal').textContent = `${fmtInt(guessN())} ${lc(guessN() === 1 ? puzzle.e.short : puzzle.e.plural)}`; }
$('#gRange').addEventListener('input', showGuessVal);
for (const [id, d] of [['#gLess', -10], ['#gMore', 10]]) $(id).addEventListener('click', () => { const r = $('#gRange'); r.value = String(Math.max(0, Math.min(900, +r.value + d))); showGuessVal(); Sound.play('click'); });
const starsOf = (g, n) => (g === n ? 5 : Math.max(0, Math.min(4, Math.round(4.4 - Math.abs(Math.log10(g / n)) * 2.5))));
$('#gGo').addEventListener('click', () => {
  const g = guessN(), n = puzzle.n, stars = starsOf(g, n);
  guessed = { g, stars };
  const ratio = Math.max(g / n, n / g);
  $('#gResult').textContent = `${g === n ? '🎯 Bullseye! ' : ''}Answer: ${fmtInt(n)}. You guessed ${fmtInt(g)}${g !== n ? ` (${g > n ? 'too many' : 'too few'}, off by ${ratio < 10 ? ratio.toFixed(1) : fmtInt(Math.round(ratio))}×)` : ''}. ${'⭐'.repeat(stars)}${'☆'.repeat(5 - stars)}`;
  $('#gRange').value = String(toLog(n)); $('#gRange').disabled = true; $('#gLess').disabled = $('#gMore').disabled = true;
  $('#gVal').textContent = `${fmtInt(n)} ${lc(puzzle.e.plural)}`;
  $('#gGo').hidden = true; $('#gWatch').hidden = false; $('#gShare').hidden = false; $('#gNext').hidden = false;
  const st = store.get('cl-guess', { n: 0, stars: 0, last: [] });
  st.n++; st.stars += stars; st.last = [`${puzzle.e.id}|${puzzle.opp.id}|${puzzle.t}`, ...st.last].slice(0, 30);
  store.set('cl-guess', st);
  Sound.play(stars >= 4 ? 'win' : stars <= 1 ? 'draw' : 'pick');
  track('guess_done', { test: puzzle.t, stars });
});
$('#gWatch').addEventListener('click', () => {
  const p = puzzle;
  Object.assign(state, { a: p.e.id, na: p.n, b: p.opp.id, nb: p.nOpp, t: p.t, call: null });
  closeDialog(guessDlg); refresh('both'); setTimeout(() => fight(), 250); track('guess_watch', { test: p.t });
});
$('#gShare').addEventListener('click', async () => {
  const p = puzzle;
  const url = shareUrl({ a: p.e.id, na: 1, b: p.opp.id, nb: p.nOpp, t: p.t }, { guess: 1 });
  const text = `🎯 ${BRAND_NAME} Guess\nHow many ${lc(p.e.plural)} beat ${oppText(p)} ${testById[p.t].at}?\nMy guess: ${'⭐'.repeat(guessed.stars)}${'☆'.repeat(5 - guessed.stars)}. Can you get closer?\n${url}`;
  if (navigator.share && coarse) { try { await navigator.share({ text }); track('share', { method: 'native', content: 'guess' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Copied. Dare a friend to beat your guess!'); } catch { prompt('Copy this:', text); }
  track('share', { method: 'copy', content: 'guess' });
});
$('#gNext').addEventListener('click', () => { Sound.play('click'); openGuess(pickPuzzle(false)); });
$('#guessBtn').addEventListener('click', () => { Sound.play('click'); openGuess(pickPuzzle(false)); });

// ------------------------------------------------------------------ boot
setActive('A');
refresh('both');
filterRoster();
if (location.hash === '#daily') openDaily();
else if (state.guess) openGuess(pickPuzzle(true));
// pause the arena while it's scrolled out of view (phones scroll the picker under it)
if (stage && 'IntersectionObserver' in window) new IntersectionObserver((es) => { for (const e of es) stage.offscreen = !e.isIntersecting; }).observe(canvas);
window.addEventListener('pageshow', (e) => { if (e.persisted) refresh('both'); });
window.addEventListener('load', () => { window.Site && window.Site.renderAds && window.Site.renderAds(); });

/*
 * Fighter unlocks: tap the clicker to charge the wheel (TAPS taps = 1 spin, no limit), spin it, win a locked
 * fighter. Loaded the first time the unlock dialog opens (with unlock.css). Progress lives in localStorage:
 * which fighters are unlocked (cl-unlock) and the charge (cl-taps). No server, nothing to sign up for.
 */
const TAPS = 20;
const SEGS = 8;
// the fighter the player clicked gets a slice this many times wider, and the same odds (30% on a full wheel)
const WANT_W = 3;
const COLS = ['#ff4757', '#2e9bff', '#ffd23f', '#9b5cff', '#2ed47a', '#ff8c1a', '#ff5fa8', '#26c6da'];
let api = null, ui = null, busy = false, rot = 0;

export function openUnlock(a) {
  api = a;
  if (!document.querySelector('link[data-unlock]')) document.head.append(api.el('link', { rel: 'stylesheet', href: new URL('../css/unlock.css', import.meta.url).href, 'data-unlock': '' }));
  if (!ui) build();
  render(true);
  const d = api.$('#unlockDlg');
  if (!d.open) d.showModal();
}

const charge = () => api.store.get('cl-taps', { taps: 0, spins: 0, total: 0 });
const locked = () => api.roster.filter((e) => !api.isUnlocked(e.id));

function build() {
  const { el } = api;
  const ring = el('span', { class: 'ck-ring', 'aria-hidden': 'true' });
  const pop = el('span', { class: 'ck-pop', 'aria-hidden': 'true' });
  const clicker = el('button', { type: 'button', class: 'clicker', 'aria-describedby': 'ckHelp', onclick: tap }, ring, el('span', { class: 'ck-bolt', 'aria-hidden': 'true', text: '⚡' }), el('span', { class: 'ck-n' }), pop);
  const face = el('div', { class: 'wh-face' });
  const wheel = el('div', { class: 'wheel' }, face, el('span', { class: 'wh-pin', 'aria-hidden': 'true' }), el('span', { class: 'wh-hub', 'aria-hidden': 'true', text: '?' }));
  const spin = el('button', { type: 'button', class: 'btn gold spin', onclick: go });
  const prize = el('div', { class: 'prize', hidden: true, 'aria-live': 'polite' });
  const left = el('p', { class: 'muted small ul-left' });
  api.$('#unlockBody').replaceChildren(
    el('p', { class: 'muted small', id: 'ckHelp', text: `Tap the bolt to charge the wheel: every ${TAPS} taps is one spin, and you can tap as much as you like. Each spin wins a fighter you haven't unlocked yet, and the one you tapped in the list gets a slice ${WANT_W}× as wide.${api.help ? ` ${api.help}` : ''}` }),
    el('div', { class: 'ul-grid' }, el('div', { class: 'ul-col' }, clicker, el('p', { class: 'ck-lbl' })), el('div', { class: 'ul-col' }, wheel, spin)),
    prize, left);
  ui = { clicker, ring, pop, face, wheel, spin, prize, left, segs: [] };
  face.addEventListener('transitionend', land);
}

/** A fresh wheel: up to 8 locked fighters (the one the player clicked, if any, is always on it). */
function fill() {
  const pool = locked();
  const want = api.want && pool.find((e) => e.id === api.want);
  const rest = pool.filter((e) => e !== want).sort(() => Math.random() - 0.5);
  ui.segs = [want, ...rest].filter(Boolean).slice(0, SEGS);
  const n = ui.segs.length, { el } = api;
  // each slice's share of the turn as [start, end] in 0..1; the wanted fighter's slice is WANT_W times wider
  const w = ui.segs.map((e) => (e === want && n > 1 ? WANT_W : 1)), sum = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  ui.arcs = w.map((x) => [acc / sum, (acc += x) / sum]);
  ui.face.style.background = n ? `conic-gradient(${ui.segs.map((e, i) => `${COLS[i % COLS.length]} ${ui.arcs[i][0] * 360}deg ${ui.arcs[i][1] * 360}deg`).join(', ')})` : '';
  ui.face.replaceChildren(...ui.segs.map((e, i) => {
    const img = el('img', { alt: '', width: 64, height: 64, decoding: 'async' });
    api.thumb(e, { size: 220 }).then((u) => { img.src = u; });
    const s = el('span', { class: e === want && n > 1 ? 'wh-seg want' : 'wh-seg', title: e.name }, img);
    s.style.transform = `rotate(${((ui.arcs[i][0] + ui.arcs[i][1]) / 2) * 360}deg)`;
    return s;
  }));
}

function render(fresh) {
  const c = charge(), pool = locked(), total = api.roster.length;
  if (fresh && !busy) fill();
  ui.ring.style.setProperty('--p', String((c.taps / TAPS) * 100));
  ui.clicker.querySelector('.ck-n').textContent = `${c.taps}/${TAPS}`;
  ui.clicker.setAttribute('aria-label', `Charge the wheel: ${c.taps} of ${TAPS} taps`);
  ui.clicker.parentNode.querySelector('.ck-lbl').textContent = c.spins ? `${c.spins} spin${c.spins === 1 ? '' : 's'} ready` : `${TAPS - c.taps} taps to a spin`;
  ui.spin.textContent = pool.length ? `🎰 Spin${c.spins ? ` (${c.spins})` : ''}` : '🎉 All unlocked';
  ui.spin.disabled = busy || !c.spins || !pool.length;
  ui.wheel.classList.toggle('empty', !pool.length);
  ui.left.textContent = pool.length ? `${total - pool.length} of ${total} fighters unlocked · ${pool.length} to go` : `All ${total} fighters unlocked. Keep tapping if you like: the bolt never runs out.`;
}

function tap() {
  const c = charge();
  c.taps++; c.total++;
  let got = false;
  if (c.taps >= TAPS) { c.taps = 0; c.spins++; got = true; }
  api.store.set('cl-taps', c);
  api.Sound.play(got ? 'charged' : 'tap', c.taps / TAPS);
  const p = ui.pop;
  p.textContent = got ? '+1 SPIN!' : '+1';
  p.classList.remove('go'); void p.offsetWidth; p.classList.add('go');
  ui.clicker.classList.remove('bump'); void ui.clicker.offsetWidth; ui.clicker.classList.add('bump');
  if (got) api.track('unlock_charge', { total: c.total });
  render(false);
}

function go() {
  const c = charge();
  if (busy || !c.spins || !ui.segs.length) return;
  busy = true;
  c.spins--; api.store.set('cl-taps', c);
  ui.prize.hidden = true;
  // weighted pick: a random point on the turn, so each fighter's odds are its slice's share
  const x = Math.random(), i = Math.max(0, ui.arcs.findIndex(([a, b]) => x >= a && x < b));
  ui.win = ui.segs[i];
  // land inside slice i under the pin at the top, after 5 full turns (a little off-centre, like a real wheel)
  const [a, b] = ui.arcs[i], centre = ((a + b) / 2 + (Math.random() - 0.5) * (b - a) * 0.6) * 360;
  rot += 360 * 5 + ((((-centre - rot) % 360) + 360) % 360);
  ui.face.style.transition = api.reduced ? 'transform 0.3s ease-out' : 'transform 3.4s cubic-bezier(0.15, 0.7, 0.12, 1)';
  ui.face.style.transform = `rotate(${rot}deg)`;
  api.Sound.play('spin');
  ticks();
  render(false);
  // fallback if transitionend never comes (tab hidden)
  clearTimeout(go.t); go.t = setTimeout(land, api.reduced ? 500 : 3700);
}

/** A tick each time a slice passes the pin, read off the wheel's real rotation, so the ticks slow down with it. */
function ticks() {
  if (api.reduced) return;
  let last = -1;
  const step = () => {
    if (!busy) return;
    const m = getComputedStyle(ui.face).transform.match(/matrix\(([^,]+),\s*([^,]+)/);
    if (m) {
      const top = ((-Math.atan2(+m[2], +m[1]) * 180 / Math.PI) % 360 + 360) % 360 / 360;
      const i = ui.arcs.findIndex(([a, b]) => top >= a && top < b);
      if (i !== last) { if (last !== -1) api.Sound.play('tick'); last = i; }
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function land() {
  if (!busy || !ui.win) return;
  clearTimeout(go.t);
  busy = false;
  const e = ui.win;
  ui.win = null;
  api.unlock(e.id);
  api.Sound.play('jackpot');
  api.track('unlock_win', { id: e.id });
  const { el } = api;
  const img = el('img', { alt: '', width: 96, height: 96 });
  api.thumb(e, { size: 220 }).then((u) => { img.src = u; });
  ui.prize.replaceChildren(el('div', { class: 'pz-img' }, img), el('div', { class: 'pz-txt' },
    el('p', { class: 'kicker', text: '🎉 Unlocked!' }), el('b', { text: e.name }), el('p', { class: 'muted small', text: e.fact })),
  el('button', { type: 'button', class: 'btn gold', text: 'Use it →', onclick: () => { api.closeDialog(api.$('#unlockDlg')); api.use(e.id); } }));
  ui.prize.hidden = false;
  ui.prize.classList.remove('pop'); void ui.prize.offsetWidth; ui.prize.classList.add('pop');
  ui.prize.scrollIntoView({ block: 'nearest' });
  if (api.want === e.id) api.want = null;
  render(true);
}

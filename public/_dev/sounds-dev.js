// Dev-only audition page for every sound (public/_dev is deleted on deploy).
import { Sound } from '../assets/js/audio.js';
import { ROSTER } from '../assets/js/data.js';
import { voiceOf } from '../assets/js/sfx.js';

const app = document.getElementById('app');
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'text') n.textContent = v; else if (k === 'onclick') n.addEventListener('click', v); else n.setAttribute(k, v); }
  n.append(...kids.filter(Boolean));
  return n;
}
// the first tap loads every clip (a fight loads only its own)
let loaded = false;
const play = (name, arg) => {
  Sound.unlock();
  if (!loaded) { loaded = true; Sound.play('prep', { ids: ROSTER.map((e) => e.id), test: 'brawl', res: { winner: 'draw', dq: true } }); }
  Sound.play(name, arg);
};
const btn = (text, fn, cls = '') => el('button', { type: 'button', class: cls, text, onclick: fn });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// a whole brawl in order, at the stage's timing: face-off, go, hits, a knock-down, the loser, the win
async function sequence(a, b) {
  const A = { id: a, n: 1 }, B = { id: b, n: 1 };
  play('ready', 1.25); play('call', { ...A, d: 0.05 }); play('call', { ...B, d: 0.6 });
  await wait(1300); play('go', { test: 'brawl', dur: 6.5 });
  for (let i = 0; i < 9; i++) { await wait(420 + Math.random() * 250); play('punch'); play('hurt', i % 2 ? A : B); }
  await wait(500); play('ko', B);
  await wait(1200); play('lose', B);
  await wait(700); play('win', A);
}

app.append(el('h2', { text: 'Signature and fight' }), el('div', { class: 'row' },
  btn('★ Sting (signature)', () => play('sting'), 'gold'),
  btn('▶ Whole fight: gorilla beats man', () => sequence('gorilla', 'man'), 'gold'),
  btn('▶ Whole fight: dog beats cat', () => sequence('dog', 'cat'), 'gold'),
  btn('Face-off', () => play('ready', 1.25)),
  btn('Go', () => play('go', { test: 'brawl', dur: 6.5 })),
  btn('Punch', () => play('punch')),
  btn('Knock-down', () => play('ko', { id: 'man', n: 1 })),
  btn('Impact', () => play('impact')),
  btn('Thud', () => play('thud')),
  btn('Over the wall', () => play('top')),
  btn('Win (gorilla)', () => play('win', { id: 'gorilla', n: 1 })),
  btn('Win (man)', () => play('win', { id: 'man', n: 1 })),
  btn('Draw', () => play('draw')),
  btn('Disqualified', () => play('dq')),
  btn('Stop all', () => play('stop'), 'alt')));

app.append(el('h2', { text: 'Unlock panel' }), el('div', { class: 'row' },
  btn('Clicker tap (start)', () => play('tap', 0)), btn('Clicker tap (almost full)', () => play('tap', 0.95)),
  btn('Charged', () => play('charged')), btn('Spin', () => play('spin')), btn('Tick', () => play('tick')), btn('Jackpot', () => play('jackpot'))));

// one card per fighter: the clip it uses and its pitch
app.append(el('h2', { text: 'Character voices' }));
const grid = el('div', { class: 'grid' });
for (const e of ROSTER) {
  const v = voiceOf(e.id), id = e.id;
  grid.append(el('div', { class: 'card' }, el('b', { text: e.name }), el('small', { text: v ? v[0] + (v[1] ? ' at ×' + v[1] : '') : 'silent' }),
    v ? el('div', { class: 'row' },
      btn('Call', () => play('call', { id, n: 1 })),
      btn('Hurt', () => play('call', { id, n: 1, mood: 'hurt' }), 'alt'),
      btn('Lose', () => play('call', { id, n: 1, mood: 'lose' }), 'alt'),
      btn('×50', () => play('call', { id, n: 50 }), 'alt')) : null));
}
app.append(grid);

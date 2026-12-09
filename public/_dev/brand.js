// Dev only: renders og.png and the PWA/apple icons. Saved with Playwright (see README).
import { byId } from '../assets/js/data.js';
import { Stage } from '../assets/js/stage.js';
import { simulate } from '../assets/js/physics.js';

const INK = '#0d0f24', GOLD = '#ffd23f', RED = '#ff4757', BLUE = '#2e9bff';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const FLASK = new Path2D('M24 10h16v4h-3v12l13 20c3 5 0 10-6 10H20c-6 0-9-5-6-10l13-20V14h-3z');
const BOLT = new Path2D('M33 26l-9 15h8l-3 11 11-16h-8l4-10z');

function make(id, w, h) {
  const cv = document.createElement('canvas');
  cv.id = id; cv.width = w; cv.height = h;
  document.body.append(cv);
  return cv.getContext('2d');
}
function mark(c, x, y, size, { rounded = true, inset = 0 } = {}) {
  c.save();
  c.fillStyle = GOLD;
  c.beginPath();
  if (rounded) c.roundRect(x, y, size, size, size * 0.25); else c.rect(x, y, size, size);
  c.fill();
  const inner = size * (1 - inset * 2);
  c.translate(x + size * inset, y + size * inset);
  c.scale(inner / 64, inner / 64);
  c.fillStyle = INK; c.fill(FLASK);
  c.fillStyle = GOLD; c.fill(BOLT);
  c.restore();
}
function outlined(c, text, x, y, col, size, align = 'left') {
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  c.lineWidth = size * 0.16; c.strokeStyle = INK; c.strokeText(text, x, y);
  c.fillStyle = col; c.fillText(text, x, y);
}

// icons
for (const [id, s] of [['icon-180', 180], ['icon-192', 192], ['icon-512', 512]]) mark(make(id, s, s), 0, 0, s, { rounded: id !== 'icon-180' });
mark(make('icon-maskable-512', 512, 512), 0, 0, 512, { rounded: false, inset: 0.14 });

// og image 1200×630: a real frame from the 3D arena, with the title on the left
{
  const W = 1200, H = 630;
  const c = make('og', W, H);
  const glc = document.createElement('canvas');
  const st = new Stage(glc, { manual: true, dpr: 1 });
  st.setSize(W, H);
  const A = { e: byId.man, n: 100 }, B = { e: byId.gorilla, n: 1 };
  st.setInset(0, 0);
  st.play(simulate('tug', A, B));
  for (let t = 0; t <= 3.1; t += 1 / 30) st.renderAt(t);
  // shift the scene right: render wider than needed and crop
  c.drawImage(glc, 0, 0);
  st.dispose();
  const g = c.createLinearGradient(0, 0, W * 0.62, 0);
  g.addColorStop(0, 'rgba(11,12,34,0.94)'); g.addColorStop(0.7, 'rgba(11,12,34,0.7)'); g.addColorStop(1, 'rgba(11,12,34,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  mark(c, 56, 48, 64);
  c.font = `900 40px ${FONT}`; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText('Clash', 136, 82);
  const cw = c.measureText('Clash').width;
  c.fillStyle = GOLD; c.fillText('Labs', 136 + cw, 82);
  outlined(c, 'WHO WOULD', 52, 250, GOLD, 92);
  outlined(c, 'WIN?', 52, 350, GOLD, 92);
  c.font = `800 34px ${FONT}`; c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  c.fillText('100 men vs 1 gorilla. 50 chickens', 56, 430);
  c.fillText('vs a wolf. Real physics decides.', 56, 474);
  c.font = `900 30px ${FONT}`;
  const pill = 'Pick fighters · Hit FIGHT';
  const pw = c.measureText(pill).width + 52;
  c.fillStyle = GOLD; c.beginPath(); c.roundRect(56, 516, pw, 60, 30); c.fill();
  c.fillStyle = INK; c.textBaseline = 'middle'; c.fillText(pill, 82, 547);
}
document.body.dataset.ready = '1';

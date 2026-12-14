/*
 * The arcade's cast, drawn in code as chunky 2D stickers: thick outline, googly eyes, a die-cut edge in the team colour.
 * Works on any device with a canvas: no WebGL, no image files, no emoji font (half the cast has no emoji on older phones).
 *
 *   sprite(e, { pose, side, px }) -> { cv, w, h, ox, oy }   a cached bitmap; (ox, oy) is the point between the feet
 *   portrait(canvas, e, opts)                               fills a small canvas with the fighter (picker tiles)
 *
 * Units: the fighter is 1 tall, its feet are at (0, 0), up is negative y, and it faces right.
 * Poses: idle, a and b (the two running steps), hurt (dizzy), win.
 */
const INK = '#17151f';
const LW = 0.034;
const TAU = Math.PI * 2;
export const TEAM = { A: '#ff3b4e', B: '#1f8bff' };

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** A tiny pen: every shape gets a fill and the ink outline. */
function pen(c) {
  const done = (fill, lw) => {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (lw !== 0) { c.lineWidth = lw || LW; c.strokeStyle = INK; c.stroke(); }
  };
  const P = {
    c,
    ell(x, y, rx, ry, fill, lw, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); done(fill, lw); },
    box(x, y, w, h, r, fill, lw) { rrect(c, x, y, w, h, r); done(fill, lw); },
    poly(pts, fill, lw) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); done(fill, lw); },
    path(f, fill, lw) { c.beginPath(); f(c); done(fill, lw); },
    /** A limb: a thick round line with an outline. pts: 2 or 3 points. */
    limb(pts, w, col) {
      for (const [lw, s] of [[w + LW * 2, INK], [w, col]]) {
        c.beginPath(); c.moveTo(...pts[0]);
        if (pts.length === 3) c.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); else c.lineTo(...pts[1]);
        c.lineWidth = lw; c.strokeStyle = s; c.stroke();
      }
    },
    line(pts, w = LW, col = INK) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = w; c.strokeStyle = col; c.stroke(); },
    /** Clip to an ellipse while f draws its markings. */
    inside(x, y, rx, ry, rot, f) { c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.clip(); f(); c.restore(); },
    /** Googly eyes at (x, y): r size, gap between them, looking right. */
    eyes(x, y, r, gap, pose, { angry = true, iris = null, one = false } = {}) {
      P.face = [x + gap / 2, y, r, gap];
      const xs = one ? [x] : [x - gap / 2, x + gap / 2];
      xs.forEach((ex, i) => {
        if (pose === 'hurt') { const k = r * 0.8; P.line([[ex - k, y - k], [ex + k, y + k]], LW * 1.1); P.line([[ex + k, y - k], [ex - k, y + k]], LW * 1.1); return; }
        if (pose === 'win') { c.beginPath(); c.arc(ex, y + r * 0.3, r * 0.85, Math.PI * 1.08, Math.PI * 1.92); c.lineWidth = LW * 1.25; c.strokeStyle = INK; c.stroke(); return; }
        P.ell(ex, y, r, r * 1.12, '#fff', LW * 0.75);
        if (iris) P.ell(ex + r * 0.25, y + r * 0.08, r * 0.66, r * 0.72, iris, 0);
        P.ell(ex + r * 0.3, y + r * 0.1, r * 0.46, r * 0.52, INK, 0);
        P.ell(ex + r * 0.42, y - r * 0.1, r * 0.15, r * 0.15, '#fff', 0);
        if (angry) { const right = one || i; P.line([[ex - r * 1.05, y - r * (right ? 0.7 : 1.55)], [ex + r * 1.05, y - r * (right ? 1.55 : 0.7)]], LW * 1.35); }
      });
    },
    mouth(x, y, w, pose) {
      if (pose === 'win') { P.path((k) => { k.arc(x, y, w, 0, Math.PI); k.closePath(); }, '#8c1f2f', LW * 0.8); P.ell(x, y + w * 0.62, w * 0.5, w * 0.26, '#ff8fa3', 0); }
      else if (pose === 'hurt') { c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w / 2, y - w * 0.8, x, y); c.quadraticCurveTo(x + w / 2, y + w * 0.8, x + w, y); c.lineWidth = LW; c.strokeStyle = INK; c.stroke(); }
      else P.box(x - w * 0.8, y - w * 0.3, w * 1.6, w * 0.75, w * 0.2, '#fff', LW * 0.8);
    }
  };
  c.lineJoin = c.lineCap = 'round';
  return P;
}
/** A rounded rectangle path without roundRect(), which older phones don't have. r: one radius, or [tl, tr, br, bl]. */
export function rrect(c, x, y, w, h, r) {
  const m = Math.min(Math.abs(w), Math.abs(h)) / 2, [a, b, d, e] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.min(v, m));
  c.beginPath();
  c.moveTo(x + a, y); c.arcTo(x + w, y, x + w, y + h, b); c.arcTo(x + w, y + h, x, y + h, d); c.arcTo(x, y + h, x, y, e); c.arcTo(x, y, x + w, y, a); c.closePath();
}
const legSwing = (pose) => (pose === 'a' ? 1 : pose === 'b' ? -1 : 0);

// ------------------------------------------------------------------ people
function human(P, L, pose) {
  const c = P.c, gear = new Set(L.gear || []), has = (g) => gear.has(g), kid = L.age === 'toddler' || L.age === 'kid';
  const bw = { slim: 0.86, avg: 1, athletic: 1.14, big: 1.28, huge: 1.62 }[L.build] || 1;
  const hr = L.age === 'toddler' ? 0.275 : L.age === 'kid' ? 0.25 : L.build === 'huge' ? 0.2 : 0.22;
  const hy = -1 + hr, sh = hy + hr * 0.86, hip = -0.2, tw = 0.17 * bw, s = legSwing(pose) * 0.1;
  const bare = L.topStyle === 'none', top = bare ? L.skin : L.top, bs = L.bottomStyle, bottom = bs === 'diaper' ? '#ffffff' : L.bottom || '#333a55';
  const steel = '#c3cad6', sleeve = has('plate') ? steel : has('cardigan') ? '#c98ad8' : L.topStyle === 'long' || L.topStyle === 'coat' ? top : L.skin;
  const glove = has('gloves') ? '#e63946' : has('mitts') ? '#2a2a30' : has('plate') ? steel : has('ninjamask') ? L.top : L.skin;
  const up = pose === 'win', flail = pose === 'hurt';
  const armW = 0.085 * Math.sqrt(bw), shY = sh + 0.07, fist = armW * (has('gloves') ? 1.05 : 0.74);
  const handB = up ? [-tw - 0.14, sh - 0.2] : flail ? [-tw - 0.2, sh - 0.06] : [-tw - 0.06 - s * 0.6, sh + 0.26];
  const undead = has('zombie') && !up && !flail, handF = up ? [tw + 0.16, sh - 0.22] : flail ? [tw + 0.2, sh - 0.08] : undead ? [tw + 0.3, sh + 0.02 + s * 0.3] : [tw + 0.17 + s * 0.5, sh + 0.12];
  if (has('sack')) { P.ell(-tw - 0.1, sh + 0.1, 0.2, 0.24, '#b9783f'); P.ell(-tw - 0.02, sh - 0.12, 0.07, 0.05, '#b9783f'); P.box(-tw - 0.17, sh + 0.06, 0.09, 0.09, 0.01, '#4ade94', LW * 0.7); }
  // back arm, then legs, body, head, front arm
  if (has('tank')) P.box(-tw - 0.12, sh + 0.02, 0.14, 0.3, 0.05, '#ffd23f');
  P.limb([[-tw * 0.8, shY], [-tw - 0.08, shY + 0.1], handB], armW, sleeve);
  P.ell(handB[0], handB[1], fist, fist, glove);
  if (bs === 'skirt') { for (const x of [-0.07 + s, 0.07 - s]) { P.limb([[x * 0.8, -0.14], [x, -0.04]], 0.06, L.skin); P.ell(x + 0.03, -0.028, 0.07, 0.036, L.shoes); } }
  else for (const x of [-0.085 * bw + s, 0.085 * bw - s]) {
    P.limb([[x * 0.8, hip], [x, -0.055]], 0.1 * Math.sqrt(bw), bs === 'shorts' || bs === 'diaper' || bs === 'mawashi' ? L.skin : bottom);
    P.ell(x + 0.03, -0.035, 0.085, 0.045, L.shoes || (has('plate') ? steel : '#333333'));
  }
  // torso
  const fat = L.build === 'huge' ? 1.4 : 1.12;
  P.path((k) => { k.moveTo(-tw, sh + 0.02); k.quadraticCurveTo(-tw * fat, (sh + hip) / 2, -tw * 0.92, hip + 0.05); k.lineTo(tw * 0.92, hip + 0.05); k.quadraticCurveTo(tw * fat, (sh + hip) / 2, tw, sh + 0.02); k.quadraticCurveTo(0, sh - 0.06, -tw, sh + 0.02); }, has('plate') ? steel : top);
  if (bs === 'skirt') P.poly([[-tw * 0.95, hip - 0.07], [tw * 0.95, hip - 0.07], [tw * 1.5, hip + 0.11], [-tw * 1.5, hip + 0.11]], bottom);
  else if (bs === 'diaper') P.box(-tw * 1.08, hip - 0.06, tw * 2.16, 0.15, 0.07, '#ffffff');
  else if (bs === 'mawashi') { P.box(-tw * 1.1, hip - 0.05, tw * 2.2, 0.09, 0.03, bottom); P.box(-0.05, hip - 0.02, 0.1, 0.14, 0.02, bottom); }
  else if (bs === 'shorts') P.box(-tw * 0.98, hip - 0.05, tw * 1.96, 0.14, 0.04, bottom);
  if (L.topStyle === 'tank') for (const d of [-1, 1]) P.ell(d * tw * 0.95, sh + 0.03, 0.05, 0.05, L.skin, 0);
  if (bare) { const m = shade(L.skin, 0.7); P.line([[-tw * 0.55, sh + 0.13], [-0.01, sh + 0.14]], LW * 0.6, m); P.line([[0.03, sh + 0.14], [tw * 0.6, sh + 0.13]], LW * 0.6, m); P.ell(0.02, hip - 0.09, 0.012, 0.012, m, 0); }
  if (has('pads')) { P.ell(-tw, sh + 0.05, 0.12, 0.09, L.helm); P.ell(tw, sh + 0.05, 0.12, 0.09, L.helm); P.box(-0.05, sh + 0.1, 0.1, 0.13, 0.02, '#fff', 0); }
  if (has('zombie')) { P.line([[-tw * 0.5, sh + 0.1], [-tw * 0.1, sh + 0.17]], LW * 0.8); P.ell(tw * 0.4, sh + 0.22, 0.05, 0.035, shade(L.top, 0.6), LW * 0.5); P.poly([[-tw * 0.9, hip + 0.04], [-tw * 0.4, hip + 0.12], [0, hip + 0.04], [tw * 0.4, hip + 0.12], [tw * 0.9, hip + 0.04]], top, LW * 0.8); }
  if (has('trim')) { P.line([[0.02, sh + 0.02], [0.02, hip]], 0.05, '#ffffff'); P.box(-tw * 1.12, hip - 0.0, tw * 2.24, 0.06, 0.03, '#ffffff'); }
  if (has('apron')) { P.box(-tw * 0.55, sh + 0.08, tw * 1.35, hip - sh + 0.02, 0.03, '#ffffff'); P.ell(tw * 0.1, sh + 0.2, 0.045, 0.045, '#e63946', LW * 0.5); }
  if (has('belt')) P.box(-tw, hip - 0.06, tw * 2, 0.06, 0.02, '#c98a2a');
  if (has('stripes')) for (const y of [0.14, 0.24]) P.box(-tw, sh + y, tw * 2, 0.045, 0, '#f7ff5c', LW * 0.5);
  if (has('straps')) P.line([[-tw * 0.8, sh + 0.03], [tw * 0.8, hip - 0.04]], 0.045, '#7a4a22');
  if (has('fur')) P.ell(0, sh + 0.04, tw * 1.25, 0.075, '#8a6a4a');
  if (has('plate')) { P.line([[0, sh], [0, hip]], LW * 0.6); P.line([[-tw * 0.9, hip - 0.08], [tw * 0.9, hip - 0.08]], LW * 0.6); }
  if (has('vest')) { P.poly([[-tw, sh], [-0.03, sh + 0.02], [-0.02, hip + 0.02], [-tw * 0.95, hip + 0.02]], '#2f3b52'); P.poly([[tw, sh], [0.07, sh + 0.02], [0.06, hip + 0.02], [tw * 0.95, hip + 0.02]], '#2f3b52'); P.box(tw * 0.5, sh + 0.1, 0.05, 0.035, 0.01, '#27d17f', 0); }
  if (has('tie')) P.poly([[0.02, sh + 0.02], [0.065, sh + 0.06], [0.045, sh + 0.22], [0.01, sh + 0.26], [-0.02, sh + 0.2], [-0.02, sh + 0.06]], '#e63946', LW * 0.7);
  // head: hair behind it first
  const hx = 0.03, style = L.hairStyle, covered = has('knighthelm') || has('footballhelm') || has('ninjamask');
  if (has('braids') || style === 'long') P.ell(hx - 0.06, hy + 0.06, hr * 1.12, hr * 1.2, L.hair);
  if (style === 'ponytail') P.ell(hx - hr * 1.15, hy + 0.06, 0.085, 0.16, L.hair, LW, 0.4);
  if (style === 'mullet') P.ell(hx - hr * 0.72, hy + hr * 0.75, hr * 0.5, hr * 0.8, L.hair, LW, 0.25);
  P.ell(hx, hy, hr, hr, has('ninjamask') ? L.top : L.skin);
  if (!covered) P.ell(hx - hr * 0.72, hy + hr * 0.18, hr * 0.19, hr * 0.24, L.skin, LW * 0.8);
  const hair = (a0, a1, f) => P.path((k) => { k.arc(hx, hy, hr * 1.03, Math.PI * a0, Math.PI * a1); f(k); k.closePath(); }, L.hair);
  if (['short', 'ponytail', 'long', 'mullet'].includes(style)) hair(0.92, 1.86, (k) => { k.quadraticCurveTo(hx + hr * 0.5, hy - hr * 0.5, hx + hr * 0.1, hy - hr * 0.42); k.quadraticCurveTo(hx - hr * 0.55, hy - hr * 0.35, hx - hr * 0.66, hy + hr * 0.1); });
  if (style === 'buzz') hair(1.04, 1.84, (k) => k.quadraticCurveTo(hx, hy - hr * 0.75, hx - hr * 0.95, hy - hr * 0.12));
  if (style === 'messy') P.path((k) => { k.moveTo(hx - hr * 1.05, hy + hr * 0.1); for (let i = 0; i <= 7; i++) { const a = Math.PI * (1 + i / 7.6), r = hr * (i % 2 ? 1.02 : 1.42); k.lineTo(hx + Math.cos(a) * r, hy + Math.sin(a) * r); } k.quadraticCurveTo(hx, hy - hr * 0.35, hx - hr * 1.05, hy + hr * 0.1); }, L.hair);
  if (style === 'curl') { P.path((k) => { k.moveTo(hx - 0.02, hy - hr * 0.96); k.quadraticCurveTo(hx + 0.12, hy - hr * 1.5, hx + 0.02, hy - hr * 1.42); k.quadraticCurveTo(hx - 0.08, hy - hr * 1.35, hx - 0.02, hy - hr * 0.96); }, L.hair, LW * 0.8); hair(1.2, 1.7, (k) => k.quadraticCurveTo(hx, hy - hr * 0.7, hx - hr * 0.82, hy - hr * 0.6)); }
  if (style === 'bun') { P.ell(hx - hr * 0.35, hy - hr * 1.12, hr * 0.45, hr * 0.4, L.hair); hair(0.85, 1.85, (k) => k.quadraticCurveTo(hx, hy - hr * 0.62, hx - hr * 0.72, hy + hr * 0.2)); }
  if (style === 'topknot') { P.ell(hx - hr * 0.1, hy - hr * 1.12, hr * 0.36, hr * 0.2, L.hair); hair(0.95, 1.8, (k) => k.quadraticCurveTo(hx, hy - hr * 0.7, hx - hr * 0.8, hy + hr * 0.1)); }
  const ex = hx + hr * 0.26, ey = hy + hr * 0.04;
  if (has('ninjamask')) {
    P.box(hx - hr * 0.42, hy - hr * 0.3, hr * 1.34, hr * 0.62, hr * 0.25, L.skin);
    P.poly([[hx - hr, hy - hr * 0.42], [hx - hr * 1.6, hy - hr * 0.7], [hx - hr * 1.5, hy - hr * 0.2]], L.accent);
    P.box(hx - hr * 0.98, hy - hr * 0.62, hr * 1.96, hr * 0.28, 0.02, L.accent);
  }
  if (has('beard')) P.path((k) => { k.arc(hx, hy + hr * 0.04, hr * 1.04, 0.05, Math.PI * 0.86); k.quadraticCurveTo(hx - hr * 0.1, hy + hr * 0.1, hx + hr * 0.5, hy + hr * 0.28); k.closePath(); }, L.hair || '#2a1d14');
  if (has('braids')) for (const x of [-hr * 0.1, hr * 0.5]) P.ell(hx + x, hy + hr * 1.15, 0.035, 0.08, L.hair, LW * 0.8);
  if (has('shades')) {
    P.box(ex - hr * 0.62, ey - hr * 0.28, hr * 0.62, hr * 0.46, 0.03, INK); P.box(ex + hr * 0.1, ey - hr * 0.28, hr * 0.58, hr * 0.46, 0.03, INK);
    for (const x of [-0.5, 0.2]) P.line([[ex + hr * x, ey - hr * 0.16], [ex + hr * (x + 0.18), ey - hr * 0.16]], LW * 0.5, '#fff');
    P.line([[ex - hr * 1.2, ey - hr * 0.14], [ex - hr * 0.6, ey - hr * 0.1]], LW * 0.8);
  } else if (!has('knighthelm')) P.eyes(ex, ey, hr * (has('wired') ? 0.37 : kid ? 0.28 : 0.25), hr * (has('wired') ? 0.82 : 0.68), pose, { angry: !has('wired') });
  if (has('wired')) for (const x of [-0.41, 0.41]) P.line([[ex + hr * (x - 0.2), ey + hr * 0.56], [ex + hr * (x + 0.2), ey + hr * 0.56]], LW * 0.6, '#8c5a44');
  if (has('glasses') && pose !== 'hurt') for (const x of [-0.34, 0.34]) { c.beginPath(); c.arc(ex + hr * x, ey, hr * 0.36, 0, TAU); c.lineWidth = LW * 0.8; c.strokeStyle = '#b5478f'; c.stroke(); }
  if (has('stache')) P.path((k) => { k.moveTo(ex - hr * 0.45, ey + hr * 0.58); k.quadraticCurveTo(ex, ey + hr * 0.2, ex + hr * 0.5, ey + hr * 0.58); k.quadraticCurveTo(ex, ey + hr * 0.48, ex - hr * 0.45, ey + hr * 0.58); }, shade(L.hair, 0.8), LW * 0.7);
  if (!has('ninjamask') && !has('knighthelm')) P.mouth(ex + hr * 0.06, hy + hr * 0.6, hr * 0.22, pose);
  if (has('tongue') && pose !== 'hurt') P.path((k) => { k.moveTo(ex - 0.02, hy + hr * 0.62); k.quadraticCurveTo(ex + 0.02, hy + hr * 1.7, ex + 0.1, hy + hr * 1.5); k.quadraticCurveTo(ex + 0.09, hy + hr * 1.1, ex + 0.06, hy + hr * 0.62); k.closePath(); }, '#ff4d6d', LW * 0.7);
  if (has('zombie')) { P.ell(ex + hr * 0.36, ey, hr * 0.34, hr * 0.36, '#fff3b0', LW * 0.7); P.ell(ex + hr * 0.3, ey + hr * 0.04, hr * 0.1, hr * 0.1, INK, 0); P.line([[hx - hr * 0.5, hy - hr * 0.5], [hx - hr * 0.1, hy - hr * 0.35]], LW * 0.7); }
  if (has('horns')) for (const d of [-1, 1]) P.path((k) => { k.moveTo(hx + d * hr * 0.35, hy - hr * 0.85); k.quadraticCurveTo(hx + d * hr * 0.9, hy - hr * 1.9, hx + d * hr * 1.5, hy - hr * 1.95); k.quadraticCurveTo(hx + d * hr * 1.35, hy - hr * 1.1, hx + d * hr * 0.85, hy - hr * 0.5); k.closePath(); }, '#5b5563');
  // headgear
  const dome = (y, r, col) => P.path((k) => { k.arc(hx, hy + hr * y, hr * r, Math.PI, 0); k.closePath(); }, col);
  if (has('cap')) { dome(-0.12, 1.06, L.accent); P.box(L.capBack ? hx - hr * 1.5 : hx + hr * 0.4, hy - hr * 0.3, hr * 1.1, hr * 0.2, 0.02, L.accent); }
  if (has('hood')) { P.path((k) => { k.arc(hx, hy, hr * 1.16, Math.PI * 0.62, Math.PI * 1.78); k.quadraticCurveTo(hx - hr * 0.35, hy - hr * 0.5, hx - hr * 0.42, hy + hr * 1.02); k.closePath(); }, '#7a5230'); P.poly([[hx - hr * 0.9, hy - hr * 0.7], [hx - hr * 1.75, hy - hr * 0.35], [hx - hr * 1.12, hy - hr * 0.05]], '#7a5230'); }
  if (has('santahat')) { P.path((k) => { k.moveTo(hx - hr * 1.02, hy - hr * 0.4); k.quadraticCurveTo(hx - hr * 0.3, hy - hr * 2.1, hx - hr * 1.5, hy - hr * 1.35); k.quadraticCurveTo(hx + hr * 0.2, hy - hr * 2.6, hx + hr * 0.98, hy - hr * 0.4); k.closePath(); }, '#e2273a'); P.ell(hx - hr * 1.5, hy - hr * 1.25, hr * 0.26, hr * 0.26, '#fff'); P.box(hx - hr * 1.15, hy - hr * 0.62, hr * 2.3, hr * 0.36, hr * 0.17, '#fff'); }
  if (has('footballhelm')) {
    P.path((k) => { k.arc(hx, hy, hr * 1.2, Math.PI * 0.75, Math.PI * 1.9); k.lineTo(hx + hr * 0.3, hy - hr * 0.35); k.lineTo(hx - hr * 0.15, hy + hr * 0.75); k.closePath(); }, L.helm);
    P.line([[hx + hr * 0.1, hy + hr * 0.5], [hx + hr * 1.25, hy + hr * 0.5], [hx + hr * 1.15, hy - hr * 0.1]], LW * 1.2, '#f2f2f2');
    P.line([[hx - hr * 0.5, hy - hr * 1.05], [hx + hr * 0.4, hy - hr * 1.12]], LW * 1.5, L.accent);
  }
  if (has('vikinghelm')) {
    for (const d of [-1, 1]) P.poly([[hx + d * hr * 0.95, hy - hr * 0.4], [hx + d * hr * 1.7, hy - hr * 1.25], [hx + d * hr * 0.55, hy - hr * 0.9]], '#f4ead2');
    dome(-0.2, 1.04, '#9aa3b2'); P.box(hx - hr * 1.08, hy - hr * 0.36, hr * 2.16, hr * 0.22, 0.02, '#c98a2a');
  }
  if (has('knighthelm')) {
    P.path((k) => { k.moveTo(hx, hy - hr * 0.9); k.quadraticCurveTo(hx - hr * 0.4, hy - hr * 1.9, hx - hr * 1.3, hy - hr * 1.1); k.quadraticCurveTo(hx - hr * 0.6, hy - hr * 1.2, hx, hy - hr * 0.9); }, L.accent);
    P.box(hx - hr * 1.02, hy - hr * 1.02, hr * 2.04, hr * 2.02, [hr, hr, hr * 0.4, hr * 0.4], steel); P.box(hx - hr * 0.3, hy - hr * 0.2, hr * 1.25, hr * 0.26, 0.02, INK, 0);
    if (pose !== 'hurt') for (const x of [0.12, 0.56]) P.ell(hx + hr * x, hy - hr * 0.07, 0.018, 0.018, '#fff', 0);
    for (const y of [0.3, 0.5, 0.7]) P.line([[hx + hr * 0.35, hy + hr * y], [hx + hr * 0.8, hy + hr * y]], LW * 0.5);
  }
  if (has('gladhelm')) {
    P.path((k) => { k.arc(hx, hy - hr * 0.5, hr * 1.1, Math.PI * 1.05, Math.PI * 1.95); k.arc(hx, hy - hr * 0.4, hr * 0.72, Math.PI * 1.95, Math.PI * 1.05, true); k.closePath(); }, L.accent);
    P.path((k) => { k.arc(hx, hy - hr * 0.12, hr * 1.06, Math.PI * 0.95, Math.PI * 1.98); k.closePath(); }, '#c9a24a');
  }
  if (has('firehelm')) { dome(-0.2, 1.04, '#e23b2e'); P.box(hx - hr * 1.4, hy - hr * 0.34, hr * 2.7, hr * 0.22, 0.03, '#e23b2e'); P.ell(hx + hr * 0.4, hy - hr * 0.7, 0.05, 0.06, '#ffd23f', LW * 0.7); }
  if (has('headset')) { c.beginPath(); c.arc(hx, hy, hr * 1.12, Math.PI * 1.05, Math.PI * 1.75); c.lineWidth = LW * 1.4; c.strokeStyle = INK; c.stroke(); P.ell(hx - hr * 0.8, hy + hr * 0.1, 0.05, 0.075, INK); P.line([[hx - hr * 0.8, hy + hr * 0.3], [hx - hr * 0.2, hy + hr * 0.92], [hx + hr * 0.3, hy + hr * 0.85]], LW * 0.7); }
  // front arm and what it holds
  const hold = (f) => { c.save(); c.translate(handF[0], handF[1]); c.rotate(up ? -0.5 : flail ? 0.9 : pose === 'a' ? 0.5 : pose === 'b' ? -0.2 : 0.1); f(); c.restore(); };
  if (has('sword')) hold(() => { P.poly([[-0.025, 0], [0.025, 0], [0.02, -0.42], [0, -0.48], [-0.02, -0.42]], '#e8edf5'); P.box(-0.08, -0.04, 0.16, 0.04, 0.01, '#c98a2a'); });
  if (has('axe')) hold(() => { P.limb([[0, 0.1], [0, -0.4]], 0.035, '#8a5a30'); P.path((k) => { k.moveTo(0, -0.42); k.quadraticCurveTo(0.2, -0.5, 0.2, -0.3); k.quadraticCurveTo(0.2, -0.2, 0, -0.26); k.closePath(); }, '#d5dbe6'); });
  if (has('stick')) hold(() => { P.limb([[0, 0.12], [0.03, -0.42]], 0.045, '#8a5a30'); P.limb([[0.02, -0.2], [0.12, -0.32]], 0.03, '#8a5a30'); P.ell(0.14, -0.35, 0.05, 0.03, '#5fbf4a', LW * 0.7, -0.7); });
  if (has('pitchfork')) hold(() => { P.limb([[0, 0.3], [0, -0.36]], 0.035, '#8a5a30'); P.line([[-0.09, -0.36], [0.09, -0.36]], LW * 1.3, '#8c93a3'); for (const x of [-0.09, 0, 0.09]) P.line([[x, -0.36], [x, -0.56]], LW * 1.3, '#6b7180'); });
  if (has('spatula')) hold(() => { P.limb([[0, 0.08], [0, -0.24]], 0.03, '#2a2a30'); P.box(-0.07, -0.44, 0.14, 0.2, 0.02, '#c3cad6'); for (const x of [-0.03, 0.03]) P.line([[x, -0.4], [x, -0.29]], LW * 0.7); });
  if (has('slipper')) hold(() => { P.box(-0.07, -0.36, 0.15, 0.36, 0.075, '#ff6bb5'); P.path((k) => { k.arc(0.005, -0.22, 0.085, 0, Math.PI); k.closePath(); }, '#ffd1ea', LW * 0.8); P.ell(0.005, -0.18, 0.03, 0.03, '#ffd23f', LW * 0.6); });
  if (has('phone')) hold(() => { P.box(-0.045, -0.16, 0.1, 0.17, 0.02, INK); P.box(-0.03, -0.145, 0.07, 0.125, 0.008, '#7ce8ff', 0); });
  if (has('mug')) hold(() => {
    c.beginPath(); c.arc(0.085, -0.08, 0.04, 0, TAU); c.lineWidth = LW * 1.1; c.strokeStyle = INK; c.stroke();
    P.box(-0.07, -0.16, 0.15, 0.17, 0.02, '#ffffff'); P.ell(0.005, -0.155, 0.065, 0.022, '#6b3f22', LW * 0.6);
    for (const x of [-0.03, 0.03]) P.path((k) => { k.moveTo(x, -0.21); k.quadraticCurveTo(x + 0.04, -0.25, x, -0.29); }, null, LW * 0.6);
  });
  P.limb([[tw * 0.8, shY], [tw + 0.12, shY + (up ? -0.02 : 0.1)], handF], armW, sleeve);
  P.ell(handF[0], handF[1], fist, fist, glove);
  if (has('shield')) {
    const x = -tw - 0.02, y = sh + 0.22;
    if (L.shieldShape === 'rect') { P.box(x - 0.13, y - 0.2, 0.26, 0.4, 0.06, L.accent); P.ell(x, y, 0.045, 0.045, '#ffd23f', LW * 0.7); }
    else { P.ell(x, y, 0.17, 0.17, L.accent); P.ell(x, y, 0.1, 0.1, '#f4ead2', LW * 0.6); P.ell(x, y, 0.04, 0.04, '#9aa3b2', LW * 0.7); }
  }
  return handF;
}

// ------------------------------------------------------------------ four legs
// body half-length, body half-height, leg length, leg width, head radius (shares of the height)
const BODY = {
  croc: [0.82, 0.2, 0.14, 0.1, 0.17], badger: [0.56, 0.23, 0.17, 0.1, 0.2], capy: [0.48, 0.26, 0.17, 0.085, 0.2], hippo: [0.56, 0.29, 0.17, 0.15, 0.25], rhino: [0.54, 0.27, 0.22, 0.14, 0.21],
  elephant: [0.46, 0.29, 0.3, 0.16, 0.24], horse: [0.36, 0.17, 0.4, 0.075, 0.14], deer: [0.35, 0.17, 0.4, 0.06, 0.135], bull: [0.5, 0.26, 0.26, 0.11, 0.2], bear: [0.46, 0.27, 0.24, 0.14, 0.22],
  raccoon: [0.42, 0.23, 0.2, 0.085, 0.23], bunny: [0.3, 0.23, 0.14, 0.1, 0.23], babyhippo: [0.44, 0.28, 0.15, 0.14, 0.31],
  cat: [0.43, 0.2, 0.3, 0.09, 0.215], dog: [0.4, 0.2, 0.3, 0.09, 0.215], wolf: [0.44, 0.2, 0.3, 0.09, 0.215]
};
function quad(P, L, pose) {
  const c = P.c, xs = new Set(L.extras || []), has = (x) => xs.has(x), kind = L.head, s = legSwing(pose);
  const [rx, ry, ll, lw, hr] = BODY[kind] || BODY.dog;
  const big = kind === 'elephant' || kind === 'hippo' || kind === 'babyhippo' || kind === 'rhino', tall = kind === 'horse' || kind === 'deer';
  const by = -ll - ry * 0.75;
  const hx = rx * (kind === 'croc' ? 0.98 : 0.92) + (tall ? 0.12 : 0.04);
  const hy = tall ? -1 + hr * 1.15 + (kind === 'deer' ? 0.12 : 0) : kind === 'croc' ? by - 0.05 : kind === 'elephant' ? by - 0.2 : kind === 'badger' || big ? by - 0.06 : by - ry * 0.9;
  const legCol = L.legCol || L.body;
  const leg = (x, d, back) => {
    const k = x + s * 0.09 * d;
    P.limb([[x * 0.95, by + ry * 0.3], [k, -lw * 0.5]], lw, back ? shade(legCol, 0.72) : legCol);
    if (has('hooves')) P.box(k - lw * 0.62, -0.06, lw * 1.25, 0.06, 0.012, L.dark);
    else if (big) for (const t of [-0.3, 0.1, 0.5]) P.ell(k + lw * t, -0.018, 0.018, 0.016, '#f4ead2', LW * 0.4);
  };
  leg(-rx * 0.5, -1, true); leg(rx * 0.75, 1, true);
  // tail
  const tx = -rx * 0.94, ty = by - ry * 0.25;
  if (L.tail === 'thin') P.limb([[tx, ty], [tx - 0.22, ty + 0.02], [tx - 0.2, ty - 0.25]], 0.045, kind === 'cat' ? L.body : L.dark);
  if (L.tail === 'bushy') P.ell(tx - 0.13, ty + 0.04, 0.17, 0.075, L.dark, LW, -0.5);
  if (L.tail === 'tuft') { P.limb([[tx, ty], [tx - 0.2, ty + 0.1], [tx - 0.2, ty - 0.14]], 0.04, L.body); P.ell(tx - 0.2, ty - 0.17, 0.055, 0.07, L.dark); }
  if (L.tail === 'puff') P.ell(tx - 0.04, ty, 0.09, 0.09, '#ffffff');
  if (L.tail === 'ringed') { const q = [[tx, ty], [tx - 0.2, ty + 0.06], [tx - 0.34, ty - 0.2]]; P.limb(q, 0.13, L.body); c.save(); c.setLineDash([0.045, 0.075]); c.lineCap = 'butt'; c.beginPath(); c.moveTo(...q[0]); c.quadraticCurveTo(...q[1], ...q[2]); c.lineWidth = 0.13; c.strokeStyle = L.dark; c.stroke(); c.restore(); }
  if (L.tail === 'stub') P.ell(tx - 0.03, ty, 0.06, 0.05, L.body);
  if (L.tail === 'horse') P.path((k) => { k.moveTo(tx, ty); k.quadraticCurveTo(tx - 0.24, ty, tx - 0.16, ty + 0.36); k.quadraticCurveTo(tx - 0.04, ty + 0.2, tx + 0.04, ty + 0.1); k.closePath(); }, L.mane || L.dark);
  if (L.tail === 'croc') P.poly([[tx + 0.12, by - ry * 0.75], [tx - 0.55, by + 0.06], [tx + 0.12, by + ry * 0.7]], L.body);
  if (has('hump')) P.ell(rx * 0.42, by - ry * 0.72, 0.2, 0.14, L.body);
  // neck and body
  if (tall) P.path((k) => { k.moveTo(rx * 0.35, by - ry * 0.5); k.lineTo(hx - hr * 0.9, hy); k.lineTo(hx + hr * 0.5, hy + hr * 0.6); k.lineTo(rx * 0.98, by + ry * 0.35); k.closePath(); }, L.body);
  else if (kind !== 'croc') P.ell(rx * 0.72, (by + hy) / 2, hr * 0.85, hr * 0.8, L.body);
  P.ell(0, by, rx, ry, L.body);
  P.inside(0, by, rx - LW / 2, ry - LW / 2, 0, () => {
    if (L.belly && L.belly !== L.body) P.ell(0.02, by + ry * 1.02, rx * 0.86, ry * 0.5, L.belly, 0);
    if (has('stripes') || has('tigerstripes')) for (let i = -3; i <= 3; i++) P.poly([[i * rx * 0.27 - 0.03, by - ry * 1.1], [i * rx * 0.27 + 0.035, by - ry * 1.1], [i * rx * 0.27 + 0.015, by + ry * (has('stripes') ? -0.1 : 0.35)]], L.dark, 0);
    if (has('spots')) {
      const ring = has('rosettes'), n = has('dense') ? 10 : 8, core = shade(L.body, 0.78);
      for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
        const x = -rx * 0.9 + (i + (r % 2) * 0.5) * (rx * 1.9 / n), y = by - ry * 0.68 + r * ry * 0.5;
        if (ring) { P.ell(x, y, 0.028, 0.026, core, 0); c.lineWidth = LW * 0.55; c.strokeStyle = L.dark; c.beginPath(); c.ellipse(x, y, 0.028, 0.026, 0, 0.4, 5.4); c.stroke(); } else P.ell(x, y, 0.017, 0.017, L.dark, 0);
      }
    }
    if (has('badgerback')) P.ell(-0.02, by - ry * 0.85, rx * 1.1, ry * 0.75, L.back, 0);
    if (has('panda')) P.ell(rx * 0.5, by, rx * 0.2, ry * 1.3, L.dark, 0);
    if (has('saddle')) P.ell(-0.02, by - ry * 0.7, rx * 0.36, ry * 0.8, L.accent, LW * 0.7);
    if (has('fur') && !has('badgerback')) for (let i = 0; i < 6; i++) { const x = -rx * 0.7 + i * rx * 0.27, y = by + (i % 2 ? -0.02 : 0.05); P.line([[x, y], [x + 0.02, y + 0.05], [x + 0.045, y]], LW * 0.45, shade(L.body, 0.8)); }
  });
  if (has('scutes')) for (let i = -4; i <= 3; i++) { const d = Math.abs(i) * 0.016; P.poly([[i * 0.17, by - ry * 0.92 + d], [i * 0.17 + 0.06, by - ry * 1.3 + d], [i * 0.17 + 0.12, by - ry * 0.9 + d]], L.dark, LW * 0.7); }
  if (has('woolly')) for (let i = -3; i <= 3; i++) P.poly([[i * 0.12 - 0.07, by + ry * 0.75], [i * 0.12 + 0.07, by + ry * 0.75], [i * 0.12, by + ry * 1.35]], L.body, LW * 0.7);
  leg(-rx * 0.72, 1, false); leg(rx * 0.52, -1, false);
  if (has('collar')) P.box(hx - hr * 1.05, hy + hr * 0.62, hr * 1.3, 0.055, 0.025, L.accent);
  if (has('bells')) { P.line([[rx * 0.55, by - ry * 0.6], [rx * 0.98, by + ry * 0.2]], 0.045, L.accent); P.ell(rx * 0.95, by + ry * 0.3, 0.03, 0.03, '#ffd23f', LW * 0.6); }
  HEAD[kind](P, L, pose, { hx, hy, hr, rx, by, ry, has });
  return [hx + hr * 1.1, hy + hr * 0.7];
}
const ears = (f) => { f(-1); f(1); };
const tooth = (P, x, y, w, h) => P.poly([[x, y], [x + w, y], [x + w / 2, y + h]], '#fff', LW * 0.5);
const canine = (P, L, pose, { hx, hy, hr }, wolf) => {
  const floppy = L.ears === 'floppy';
  if (floppy) P.ell(hx - hr * 0.85, hy + hr * 0.05, hr * 0.3, hr * 0.62, L.dark, LW, 0.25);
  else ears((d) => P.poly([[hx + d * hr * 0.85 - 0.02, hy - hr * 0.35], [hx + d * hr * 0.62, hy - hr * 1.6], [hx + d * hr * 0.05, hy - hr * 0.85]], d < 0 ? L.body : L.dark));
  P.ell(hx, hy, hr, hr * 0.95, L.body);
  P.ell(hx + hr * 0.72, hy + hr * 0.35, hr * 0.62, hr * 0.4, L.belly);
  P.ell(hx + hr * 1.18, hy + hr * 0.16, hr * 0.17, hr * 0.14, INK, 0);
  P.eyes(hx + hr * 0.28, hy - hr * 0.2, hr * 0.26, hr * 0.66, pose, { iris: L.eye });
  if (floppy) P.ell(hx + hr * 0.02, hy - hr * 0.72, hr * 0.34, hr * 0.28, L.dark, LW, -0.3);
  if (wolf && pose !== 'win') for (const x of [0.6, 0.85]) tooth(P, hx + hr * x, hy + hr * 0.6, hr * 0.16, hr * 0.25);
  else P.mouth(hx + hr * 0.75, hy + hr * 0.56, hr * 0.2, pose);
};
const bearish = (kind) => (P, L, pose, { hx, hy, hr, has }) => {
  const capy = kind === 'capy', badger = kind === 'badger', er = hr * (capy ? 0.2 : 0.32);
  ears((d) => P.ell(hx + d * hr * 0.7 - 0.02, hy - hr * 0.8, er, er, has('panda') || badger ? L.dark : L.body));
  if (capy) P.box(hx - hr * 0.95, hy - hr * 0.85, hr * 2.2, hr * 1.7, hr * 0.6, L.body); else P.ell(hx, hy, hr * 1.05, hr * 0.95, L.body);
  if (badger) P.path((k) => { k.arc(hx, hy, hr, Math.PI * 0.95, Math.PI * 1.88); k.quadraticCurveTo(hx + hr * 0.2, hy - hr * 0.42, hx - hr * 0.95, hy - hr * 0.1); k.closePath(); }, L.back, LW * 0.6);
  if (has('panda')) for (const x of [-0.12, 0.58]) P.ell(hx + hr * x, hy - hr * 0.02, hr * 0.34, hr * 0.42, L.dark, 0, 0.3);
  if (!capy) P.ell(hx + hr * 0.55, hy + hr * 0.38, hr * 0.5, hr * 0.36, badger ? '#3a3640' : L.muzzle || L.belly, LW * 0.8);
  P.ell(hx + hr * (capy ? 1.05 : 0.78), hy + hr * (capy ? -0.2 : 0.2), hr * 0.17, hr * 0.13, L.nose || INK, LW * 0.5);
  P.eyes(hx + hr * 0.22, hy - hr * (capy ? 0.35 : 0.06), hr * 0.23, hr * 0.7, pose, { iris: L.eye, angry: !capy });
  if (badger && pose !== 'win') for (const x of [0.38, 0.62]) tooth(P, hx + hr * x, hy + hr * 0.42, hr * 0.14, hr * 0.24);
  else P.mouth(hx + hr * (capy ? 0.85 : 0.56), hy + hr * 0.5, hr * 0.22, pose);
};
const HEAD = {
  cat(P, L, pose, { hx, hy, hr, has }) {
    if (L.mane) P.path((k) => { for (let i = 0; i <= 22; i++) { const a = i / 22 * TAU, r = hr * (i % 2 ? 1.75 : 1.45); k.lineTo(hx - hr * 0.1 + Math.cos(a) * r, hy + Math.sin(a) * r); } k.closePath(); }, L.mane);
    ears((d) => (L.earR || L.mane ? P.ell(hx + d * hr * 0.72 - 0.02, hy - hr * 0.78, hr * 0.33, hr * 0.33, L.body) : P.poly([[hx + d * hr * 0.9 - 0.01, hy - hr * 0.3], [hx + d * hr * 0.82, hy - hr * 1.45], [hx + d * hr * 0.18, hy - hr * 0.85]], L.body)));
    P.ell(hx, hy, hr * 1.06, hr * 0.95, L.body);
    if (has('tigerstripes') || has('stripes')) for (const x of [-0.25, 0, 0.25]) P.poly([[hx + hr * (x - 0.07), hy - hr * 0.92], [hx + hr * (x + 0.07), hy - hr * 0.92], [hx + hr * x, hy - hr * 0.5]], L.dark, 0);
    P.ell(hx + hr * 0.3, hy + hr * 0.48, hr * 0.52, hr * 0.36, L.belly, LW * 0.7);
    P.eyes(hx + hr * 0.24, hy - hr * 0.08, hr * 0.27, hr * 0.78, pose, { iris: L.eye });
    if (has('tears')) for (const x of [-0.12, 0.62]) P.line([[hx + hr * x, hy + hr * 0.18], [hx + hr * (x + 0.02), hy + hr * 0.6]], LW * 0.8, L.dark);
    P.ell(hx + hr * 0.4, hy + hr * 0.3, hr * 0.15, hr * 0.1, L.nose, LW * 0.6);
    P.mouth(hx + hr * 0.38, hy + hr * 0.58, hr * 0.2, pose);
    if (has('whiskers')) for (const d of [-1, 1]) for (const y of [0.4, 0.58]) P.line([[hx + hr * (0.38 + d * 0.5), hy + hr * y], [hx + hr * (0.38 + d * 1.05), hy + hr * (2 * y - 0.48)]], LW * 0.4);
  },
  dog: (P, L, pose, h) => canine(P, L, pose, h, false),
  wolf: (P, L, pose, h) => canine(P, L, pose, h, true),
  bear: bearish('bear'), badger: bearish('badger'), capy: bearish('capy'),
  raccoon(P, L, pose, { hx, hy, hr }) {
    ears((d) => P.poly([[hx + d * hr * 0.95 - 0.01, hy - hr * 0.35], [hx + d * hr * 0.8, hy - hr * 1.3], [hx + d * hr * 0.2, hy - hr * 0.85]], d < 0 ? L.body : L.muzzle));
    P.ell(hx, hy, hr * 1.1, hr * 0.92, L.body);
    P.ell(hx + hr * 0.5, hy + hr * 0.42, hr * 0.5, hr * 0.36, L.muzzle, LW * 0.7);
    for (const [x, r] of [[-0.22, -0.35], [0.72, 0.35]]) P.ell(hx + hr * x, hy - hr * 0.04, hr * 0.42, hr * 0.3, L.dark, 0, r);
    P.eyes(hx + hr * 0.24, hy - hr * 0.08, hr * 0.23, hr * 0.8, pose);
    P.ell(hx + hr * 0.72, hy + hr * 0.26, hr * 0.15, hr * 0.12, INK, 0); P.mouth(hx + hr * 0.52, hy + hr * 0.54, hr * 0.18, pose);
  },
  bunny(P, L, pose, { hx, hy, hr }) {
    ears((d) => { const a = pose === 'hurt' ? d * 0.9 : d * 0.22 - 0.1; P.ell(hx + d * hr * 0.4 - 0.01, hy - hr * 1.65, hr * 0.27, hr * 0.95, L.body, LW, a); P.ell(hx + d * hr * 0.4, hy - hr * 1.6, hr * 0.12, hr * 0.66, L.dark, 0, a); });
    P.ell(hx, hy, hr * 1.05, hr * 0.95, L.body);
    P.eyes(hx + hr * 0.26, hy - hr * 0.08, hr * 0.28, hr * 0.8, pose, { iris: '#e8364f' });
    P.ell(hx + hr * 0.5, hy + hr * 0.3, hr * 0.13, hr * 0.1, L.nose, LW * 0.5);
    if (pose === 'hurt' || pose === 'win') P.mouth(hx + hr * 0.48, hy + hr * 0.52, hr * 0.2, pose); else P.box(hx + hr * 0.34, hy + hr * 0.46, hr * 0.32, hr * 0.42, 0.01, '#fff', LW * 0.7);
    for (const d of [-1, 1]) P.line([[hx + hr * (0.48 + d * 0.5), hy + hr * 0.42], [hx + hr * (0.48 + d * 0.98), hy + hr * 0.36]], LW * 0.4);
  },
  babyhippo(P, L, pose, h) { HEAD.hippo(P, L, pose, h); for (const x of [-0.45, 1.1]) P.ell(h.hx + h.hr * x, h.hy + h.hr * 0.28, h.hr * 0.16, h.hr * 0.1, '#ff9db4', 0); P.path((k) => { k.moveTo(h.hx - h.hr * 0.75, h.hy - h.hr * 0.55); k.quadraticCurveTo(h.hx - h.hr * 0.6, h.hy - h.hr * 0.85, h.hx - h.hr * 0.3, h.hy - h.hr * 0.88); }, null, LW * 1.4); P.c.strokeStyle = 'rgba(255,255,255,0.75)'; P.c.lineWidth = LW * 1.1; P.c.stroke(); },
  croc(P, L, pose, { hx, hy }) {
    const open = pose === 'win' || pose === 'a' ? 0.16 : pose === 'hurt' ? 0.1 : 0.05;
    P.poly([[hx - 0.16, hy + 0.06], [hx + 0.56, hy + 0.12 + open], [hx + 0.5, hy + 0.18 + open], [hx - 0.12, hy + 0.19]], L.belly);
    for (let i = 0; i < 6; i++) tooth(P, hx + 0.02 + i * 0.085, hy + 0.08, 0.05, 0.09);
    P.path((k) => { k.moveTo(hx - 0.24, hy + 0.1); k.quadraticCurveTo(hx - 0.2, hy - 0.16, hx + 0.02, hy - 0.11); k.lineTo(hx + 0.52, hy - 0.02); k.quadraticCurveTo(hx + 0.62, hy + 0.04, hx + 0.54, hy + 0.09); k.lineTo(hx - 0.1, hy + 0.12); k.closePath(); }, L.body);
    P.ell(hx + 0.5, hy - 0.005, 0.025, 0.018, L.nose, 0);
    P.ell(hx - 0.04, hy - 0.13, 0.085, 0.08, L.body); P.eyes(hx - 0.03, hy - 0.15, 0.058, 0, pose, { one: true, iris: '#d9c020' });
  },
  horse: (P, L, pose, h) => equine(P, L, pose, h, false),
  deer: (P, L, pose, h) => equine(P, L, pose, h, true),
  bull(P, L, pose, { hx, hy, hr }) {
    ears((d) => P.path((k) => { k.moveTo(hx + d * hr * 0.55, hy - hr * 0.6); k.quadraticCurveTo(hx + d * hr * 1.6, hy - hr * 0.6, hx + d * hr * 1.45, hy - hr * 1.6); k.quadraticCurveTo(hx + d * hr * 1.1, hy - hr * 0.95, hx + d * hr * 0.3, hy - hr * 0.9); k.closePath(); }, '#f4ead2'));
    P.ell(hx, hy, hr * 1.02, hr * 1.02, L.body);
    P.ell(hx + hr * 0.45, hy + hr * 0.55, hr * 0.68, hr * 0.45, L.muzzle);
    for (const x of [0.28, 0.75]) P.ell(hx + hr * x, hy + hr * 0.5, 0.02, 0.026, L.nose, 0);
    P.c.beginPath(); P.c.arc(hx + hr * 0.52, hy + hr * 0.74, hr * 0.22, 0, Math.PI); P.c.lineWidth = LW * 0.9; P.c.strokeStyle = '#ffd23f'; P.c.stroke();
    P.eyes(hx + hr * 0.25, hy - hr * 0.2, hr * 0.26, hr * 0.8, pose);
  },
  hippo(P, L, pose, { hx, hy, hr }) {
    ears((d) => P.ell(hx + d * hr * 0.5 - 0.06, hy - hr * 0.95, hr * 0.2, hr * 0.22, L.body));
    P.ell(hx - hr * 0.1, hy - hr * 0.1, hr * 0.95, hr * 0.9, L.body);
    if (pose === 'win' || pose === 'a') { P.ell(hx + hr * 0.6, hy + hr * 0.75 + 0.06, hr * 0.8, hr * 0.42, '#8c1f2f'); for (const x of [0.2, 0.95]) P.box(hx + hr * x, hy + hr * 0.78, 0.05, 0.08, 0.015, '#fff', LW * 0.6); }
    P.ell(hx + hr * 0.62, hy + hr * 0.36, hr * 0.92, hr * 0.56, L.body);
    for (const x of [0.5, 1.0]) P.ell(hx + hr * x, hy + hr * 0.12, 0.026, 0.02, L.dark, 0);
    P.eyes(hx + hr * 0.12, hy - hr * 0.5, hr * 0.23, hr * 0.72, pose);
  },
  rhino(P, L, pose, { hx, hy, hr }) {
    ears((d) => P.ell(hx + d * hr * 0.3 - 0.1, hy - hr, hr * 0.18, hr * 0.32, L.body, LW, d * 0.3));
    P.ell(hx - hr * 0.1, hy, hr, hr * 0.92, L.body);
    P.ell(hx + hr * 0.8, hy + hr * 0.35, hr * 0.75, hr * 0.5, L.body);
    P.path((k) => { k.moveTo(hx + hr * 0.95, hy - hr * 0.02); k.quadraticCurveTo(hx + hr * 1.35, hy - hr * 0.5, hx + hr * 1.75, hy - hr * 1.35); k.quadraticCurveTo(hx + hr * 1.75, hy - hr * 0.3, hx + hr * 1.45, hy + hr * 0.2); k.closePath(); }, '#f4ead2');
    P.poly([[hx + hr * 0.5, hy - hr * 0.3], [hx + hr * 0.75, hy - hr * 0.95], [hx + hr * 0.9, hy - hr * 0.12]], '#f4ead2');
    P.eyes(hx + hr * 0.12, hy - hr * 0.15, hr * 0.24, hr * 0.64, pose); P.mouth(hx + hr * 0.95, hy + hr * 0.62, hr * 0.2, pose);
  },
  elephant(P, L, pose, { hx, hy, hr, has }) {
    const wool = has('woolly'), tusk = wool ? 1.5 : 1, x0 = hx + hr * 0.8;
    if (wool) P.ell(hx - 0.02, hy - hr * 0.92, hr * 0.62, hr * 0.45, shade(L.body, 0.85));
    P.ell(hx, hy, hr, hr, L.body);
    P.limb([[hx + hr * 0.5, hy + hr * 0.6], [hx + hr * 0.9, hy + hr * (0.6 + 0.6 * tusk)], [hx + hr * (0.9 + 0.6 * tusk), hy + hr * 0.7]], 0.045, '#fff6e0');
    P.limb(pose === 'win' ? [[x0, hy + 0.1], [hx + hr * 2.1, hy + 0.2], [hx + hr * 1.9, hy - 0.28]] : pose === 'a' ? [[x0, hy + 0.1], [hx + hr * 1.9, hy + 0.3], [hx + hr * 2.1, hy + 0.02]] : [[x0, hy + 0.1], [hx + hr * 1.5, hy + 0.34], [hx + hr * 1.15, -0.1]], 0.1, L.body);
    P.eyes(hx + hr * 0.42, hy - hr * 0.22, hr * 0.22, hr * 0.62, pose);
    P.ell(hx - hr * 0.62, hy + 0.02, hr * (wool ? 0.42 : 0.72), hr * (wool ? 0.55 : 0.98), L.belly, LW, 0.15);
  }
};
function equine(P, L, pose, { hx, hy, hr, rx, by, ry }, deer) {
  if (deer) ears((d) => { const x = hx - 0.02 + d * 0.05; P.limb([[x, hy - hr * 0.7], [x + d * 0.14, hy - hr * 1.4], [x + d * 0.1, hy - hr * 2.4]], 0.03, '#d9b98a'); P.limb([[x + d * 0.1, hy - hr * 1.5], [x + d * 0.2, hy - hr * 2]], 0.026, '#d9b98a'); });
  else P.path((k) => { k.moveTo(hx - 0.02, hy - hr * 1.2); k.quadraticCurveTo(hx - 0.3, hy - 0.04, rx * 0.32, by - ry * 0.7); k.lineTo(rx * 0.5, by - ry * 0.9); k.quadraticCurveTo(hx - 0.14, hy + 0.06, hx + 0.02, hy - hr * 0.5); k.closePath(); }, L.mane);
  P.poly([[hx - hr * 0.6, hy - hr * 0.5], [hx - hr * 0.5, hy - hr * 1.35], [hx - hr * 0.02, hy - hr * 0.75]], L.body);
  P.ell(hx, hy, hr, hr * 0.9, L.body);
  P.ell(hx + hr * 1.05, hy + hr * 0.48, hr * 0.85, hr * 0.55, L.muzzle, LW, 0.32);
  if (deer) P.ell(hx + hr * 1.75, hy + hr * 0.52, 0.045, 0.045, '#e63946'); else P.ell(hx + hr * 1.55, hy + hr * 0.5, 0.02, 0.016, INK, 0);
  P.eyes(hx + hr * 0.22, hy - hr * 0.12, hr * 0.34, hr * 0.7, pose);
  P.mouth(hx + hr * 1.1, hy + hr * 0.78, hr * 0.22, pose);
}

// ------------------------------------------------------------------ birds
// leg length, body half-length, body half-height, head radius, head x, head drop, beak length, beak depth
const BIRD = {
  chicken: [0.18, 0.34, 0.27, 0.19, 0.2, 0.1, 0.15, 0.055], goose: [0.16, 0.36, 0.2, 0.135, 0.3, 0.02, 0.2, 0.055], ostrich: [0.42, 0.3, 0.19, 0.1, 0.22, 0.02, 0.16, 0.055],
  gull: [0.2, 0.37, 0.19, 0.155, 0.24, 0.14, 0.17, 0.05], shoebill: [0.34, 0.3, 0.19, 0.15, 0.22, 0.02, 0.3, 0.11], cassowary: [0.34, 0.3, 0.22, 0.1, 0.22, 0.13, 0.16, 0.055]
};
function bird(P, L, pose) {
  const c = P.c;
  const sp = L.species, s = legSwing(pose), [ll, brx, bry, hr, hx, drop, bl, bh] = BIRD[sp];
  const ostrich = sp === 'ostrich', cass = sp === 'cassowary', goose = sp === 'goose' || sp === 'gull', hen = sp === 'chicken', shoe = sp === 'shoebill';
  const bx = -0.05, by = -ll - bry * 0.85, hy = -1 + hr + drop;
  for (const [x, d] of [[-0.07, 1], [0.07, -1]]) {
    const k = bx + x + s * 0.1 * d;
    if (ostrich || cass) P.ell(bx + x, by + bry * 0.7, 0.07, 0.12, cass ? L.body : L.legs);
    P.limb([[bx + x, by + bry * 0.8], [k, -0.03]], 0.035, L.legs);
    P.poly([[k - 0.05, 0], [k + 0.1, 0], [k + 0.01, -0.06]], L.legs, LW * 0.8);
    if (cass) P.poly([[k + 0.02, -0.03], [k + 0.16, -0.075], [k + 0.06, 0]], '#f4ead2', LW * 0.6);
  }
  // tail, neck, body, wing
  if (ostrich) P.ell(bx - brx * 0.95, by - 0.05, 0.14, 0.12, L.tail);
  else if (hen) P.path((k) => { k.moveTo(bx - 0.2, by - 0.1); k.quadraticCurveTo(bx - 0.5, by - 0.42, bx - 0.38, by - 0.02); k.closePath(); }, L.wing);
  else if (!cass) P.poly([[bx - brx * 0.8, by - 0.08], [bx - brx * 1.4, by - 0.14], [bx - brx * 0.85, by + 0.08]], L.wing);
  if (!hen) P.limb([[bx + brx * 0.55, by - bry * 0.3], [hx - (goose ? 0.1 : 0.06), (by + hy) / 2 + 0.03], [hx - 0.01, hy + hr * 0.4]], goose ? 0.12 : shoe ? 0.09 : 0.075, L.neckCol || L.body);
  P.ell(bx, by, brx, bry, L.body);
  if (cass) for (let i = -3; i <= 2; i++) P.poly([[bx + i * 0.09 - 0.05, by + bry * 0.62], [bx + i * 0.09 + 0.06, by + bry * 0.62], [bx + i * 0.09 - 0.03, by + bry * 1.35]], L.body, LW * 0.5);
  const wy = by - 0.01, wc = ostrich || cass ? '#4d4858' : L.wing;
  if (pose === 'win' || pose === 'a' || (L.angry && pose !== 'hurt')) P.path((k) => { k.moveTo(bx + brx * 0.3, wy + 0.04); k.quadraticCurveTo(bx - brx * 0.1, wy - 0.46, bx - brx * 1.15, wy - 0.42); k.quadraticCurveTo(bx - brx * 0.75, wy - 0.26, bx - brx * 0.9, wy - 0.2); k.quadraticCurveTo(bx - brx * 0.5, wy - 0.1, bx - brx * 0.5, wy + 0.08); k.closePath(); }, wc);
  else P.ell(bx - 0.04, wy, brx * 0.6, bry * 0.55, wc, LW, pose === 'b' ? 0.35 : 0.1);
  // head
  if (hen) for (const [x, y, r] of [[-0.07, -1, 0.06], [0.02, -1.15, 0.07], [0.1, -1.0, 0.06]]) P.ell(hx + x, hy + hr * y, r, r * 1.1, L.comb);
  if (L.casque) P.path((k) => { k.moveTo(hx - hr, hy - hr * 0.3); k.quadraticCurveTo(hx - hr * 0.9, hy - hr * 2.4, hx + hr * 0.4, hy - hr * 2); k.quadraticCurveTo(hx + hr * 0.95, hy - hr * 1.2, hx + hr * 0.9, hy - hr * 0.2); k.closePath(); }, L.casque);
  if (L.wattle) for (const x of [-0.01, 0.05]) P.ell(hx + x, hy + hr * 1.45, 0.032, 0.08, L.wattle, LW * 0.8);
  if (shoe) P.poly([[hx - hr * 0.9, hy - hr * 0.5], [hx - hr * 1.5, hy - hr * 1.1], [hx - hr * 0.3, hy - hr * 0.95]], L.body);
  const open = pose === 'win' || pose === 'a' || pose === 'hurt' || L.angry ? 0.05 : 0.012, b0 = hx + hr * 0.7;
  P.path((k) => { k.moveTo(b0 - 0.02, hy + 0.02 + open * 0.6); k.lineTo(b0 + bl * 0.82, hy + open + 0.035); k.quadraticCurveTo(b0 + bl * 0.5, hy + open + bh * 1.1, b0 - 0.02, hy + open + bh * 1.1); k.closePath(); }, shade(L.beak, 0.85), LW * 0.9);
  if (open > 0.02) P.poly([[b0 - 0.02, hy + 0.02], [b0 + bl * 0.6, hy + 0.03], [b0, hy + open + 0.03]], '#c22d3d', LW * 0.5);
  P.path((k) => { k.moveTo(b0 - 0.03, hy - bh); k.quadraticCurveTo(b0 + bl * 0.8, hy - bh * 0.9, b0 + bl, hy + (shoe ? 0.06 : 0.025)); k.lineTo(b0 - 0.03, hy + 0.035); k.closePath(); }, L.beak, LW * 0.9);
  P.ell(hx, hy, hr, hr, L.neckCol || L.body);
  if (L.fry) for (const [x, r] of [[0.55, -0.5], [0.8, 0.35]]) { c.save(); c.translate(b0 + bl * x, hy + 0.03); c.rotate(r); P.box(-0.025, -0.11, 0.05, 0.24, 0.008, '#ffd23f', LW * 0.8); c.restore(); }
  if (hen) P.ell(hx + hr * 0.85, hy + hr * 0.72, 0.04, 0.06, L.comb, LW * 0.8);
  P.eyes(hx + hr * 0.22, hy - hr * 0.22, hr * (goose ? 0.36 : hen ? 0.28 : 0.42), hr * 0.8, pose, { iris: shoe ? '#ffe27a' : null });
  return [hx + hr + bl * 0.6, hy + 0.08];
}
function penguin(P, L, pose) {
  const s = legSwing(pose), up = pose === 'win';
  for (const x of [-0.1 + s * 0.6, 0.1 - s * 0.6]) P.ell(x + 0.03, -0.035, 0.1, 0.04, L.legs);
  P.limb([[-0.2, -0.55], [-0.34, up ? -0.7 : -0.4], [-0.36, up ? -0.86 : -0.26]], 0.07, L.body);
  P.ell(0, -0.5, 0.27, 0.48, L.body);
  P.ell(0.05, -0.36, 0.19, 0.3, L.belly, 0);
  P.ell(-0.12, -0.7, 0.07, 0.09, L.accent, 0);
  P.limb([[0.2, -0.55], [0.36, up ? -0.7 : -0.42], [0.38, up ? -0.88 : -0.28]], 0.07, L.body);
  P.eyes(0.1, -0.8, 0.055, 0.15, pose);
  P.poly([[0.15, -0.76], [0.36, -0.7], [0.15, -0.67]], L.beak);
  return [0.38, up ? -0.85 : -0.3];
}

// ------------------------------------------------------------------ apes, kangaroo, rex, ant, vacuum
function ape(P, L, pose) {
  const s = legSwing(pose), g = L.species === 'gorilla', w = g ? 1.2 : 0.86, up = pose === 'win', hy = -0.75, hr = 0.22;
  for (const [x, d] of [[-0.14 * w, 1], [0.13 * w, -1]]) { const k = x + s * 0.1 * d; P.limb([[x, -0.26], [k, -0.06]], 0.15 * w, L.fur); P.ell(k + 0.03, -0.035, 0.1, 0.042, L.face); }
  const bh = up ? [-0.42 * w, -0.92] : [-0.42 * w - s * 0.08, -0.1], fh = up ? [0.46 * w, -0.92] : pose === 'a' ? [0.6 * w, -0.5] : [0.46 * w + s * 0.08, -0.1];
  P.limb([[-0.22 * w, -0.56], [-0.5 * w, -0.46], bh], 0.15 * w, L.fur); P.ell(bh[0], bh[1], 0.085, 0.075, L.face);
  P.ell(0, -0.42, 0.31 * w, 0.28, L.fur);
  if (L.back) P.inside(0, -0.42, 0.31 * w - LW / 2, 0.28 - LW / 2, 0, () => P.ell(-0.22 * w, -0.42, 0.2 * w, 0.3, L.back, 0));
  P.ell(0.09 * w, -0.38, 0.16 * w, 0.17, L.face, LW * 0.6);
  if (g) P.ell(0.07, hy - hr * 0.8, hr * 0.62, hr * 0.5, L.fur);
  else for (const d of [-1, 1]) P.ell(0.08 + d * hr * 1.05, hy, hr * 0.36, hr * 0.4, L.face);
  P.ell(0.08, hy, hr * 1.02, hr, L.fur);
  P.ell(0.12, hy + hr * 0.3, hr * 0.74, hr * 0.62, L.face, LW * 0.7);
  P.ell(0.12, hy - hr * 0.14, hr * 0.68, hr * 0.36, L.face, 0);
  P.eyes(0.13, hy - hr * 0.08, hr * 0.24, hr * 0.68, pose);
  for (const x of [0.12, 0.18]) P.ell(x, hy + hr * 0.3, 0.015, 0.014, INK, 0);
  P.mouth(0.15, hy + hr * 0.58, hr * 0.28, pose);
  P.limb([[0.22 * w, -0.56], [0.5 * w, up ? -0.62 : -0.46], fh], 0.15 * w, L.fur); P.ell(fh[0], fh[1], 0.09, 0.08, L.face);
  return fh;
}
function roo(P, L, pose) {
  const s = legSwing(pose), up = pose === 'win', hx = 0.14, hy = -0.78;
  P.limb([[-0.12, -0.2], [-0.4, -0.02], [-0.62, -0.05]], 0.1, L.body);
  for (const [x, d] of [[-0.12, 1], [0.04, -1]]) { const col = d > 0 ? L.dark : L.body; P.ell(x + s * 0.05 * d, -0.18, 0.12, 0.15, col); P.ell(x + 0.1 + s * 0.08 * d, -0.035, 0.15, 0.04, col); }
  P.ell(-0.02, -0.4, 0.18, 0.28, L.body, LW, 0.2);
  P.ell(0.05, -0.36, 0.1, 0.2, L.belly, 0, 0.2);
  const b = up ? [-0.15, -0.93] : [0.26, -0.6];
  P.limb([[0.02, -0.55], [0.16, -0.5], b], 0.06, L.dark); P.ell(b[0], b[1], 0.095, 0.09, L.gloves);
  ears((d) => P.ell(hx - 0.04 + d * 0.065, hy - 0.2, 0.048, 0.14, L.body, LW, d * 0.2));
  P.ell(hx, hy, 0.135, 0.12, L.body); P.ell(hx + 0.13, hy + 0.04, 0.09, 0.065, L.belly); P.ell(hx + 0.2, hy + 0.015, 0.025, 0.022, INK, 0);
  P.eyes(hx + 0.04, hy - 0.035, 0.045, 0.1, pose); P.mouth(hx + 0.13, hy + 0.075, 0.03, pose);
  const f = up ? [0.42, -0.95] : pose === 'a' ? [0.52, -0.5] : [0.38, -0.44];
  P.limb([[0.08, -0.5], [0.26, -0.4], f], 0.065, L.body); P.ell(f[0], f[1], 0.105, 0.1, L.gloves);
  return f;
}
function rex(P, L, pose) {
  const s = legSwing(pose), hx = 0.3, hy = -0.79, open = pose === 'win' || pose === 'a' ? 0.13 : 0.05;
  if (L.wing) { const f = pose === 'a' || pose === 'win' ? -0.16 : pose === 'hurt' ? 0.22 : 0; P.path((k) => { k.moveTo(0.02, -0.6); k.quadraticCurveTo(-0.16, -1.05 + f, -0.5, -1.12 + f); k.quadraticCurveTo(-0.5, -0.94 + f, -0.64, -0.86 + f); k.quadraticCurveTo(-0.46, -0.8 + f / 2, -0.5, -0.64 + f / 2); k.quadraticCurveTo(-0.28, -0.66, -0.2, -0.5); k.closePath(); }, L.wing); P.line([[0.0, -0.6], [-0.5, -1.1 + f]], LW * 1.4); }
  if (L.fire && (pose === 'a' || pose === 'win')) for (const [k, col] of [[1, '#ff7a1a'], [0.6, '#ffe27a']]) P.path((q) => { const x = hx + 0.36, y = hy + 0.1; q.moveTo(x, y - 0.03); q.quadraticCurveTo(x + 0.22 * k, y - 0.14 * k, x + 0.46 * k, y - 0.06 * k); q.quadraticCurveTo(x + 0.34 * k, y + 0.01, x + 0.5 * k, y + 0.07 * k); q.quadraticCurveTo(x + 0.3 * k, y + 0.07 * k, x + 0.34 * k, y + 0.16 * k); q.quadraticCurveTo(x + 0.14 * k, y + 0.14 * k, x, y + 0.06); q.closePath(); }, col, k === 1 ? LW : 0);
  P.path((k) => { k.moveTo(-0.1, -0.62); k.quadraticCurveTo(-0.55, -0.56, -0.92, -0.72); k.quadraticCurveTo(-0.6, -0.3, -0.05, -0.28); k.closePath(); }, L.body);
  const leg = (x, d, col) => { const k = x + s * 0.09 * d; P.ell(x, -0.3, 0.14, 0.18, col, LW, 0.2); P.limb([[x - 0.02, -0.18], [k, -0.05]], 0.09, col); P.ell(k + 0.05, -0.035, 0.12, 0.042, col); };
  leg(0.08, -1, L.dark);
  P.ell(-0.02, -0.48, 0.28, 0.2, L.body, LW, -0.35);
  P.limb([[0.1, -0.58], [hx - 0.08, hy + 0.06]], 0.2, L.body);
  P.inside(-0.02, -0.48, 0.265, 0.185, -0.35, () => P.ell(0.12, -0.36, 0.2, 0.12, L.belly, 0, -0.5));
  for (let i = 0; i < 5; i++) { const x = -0.34 + i * 0.095, y = -0.6 - i * 0.02; P.poly([[x, y], [x + 0.06, y - 0.11], [x + 0.1, y - 0.02]], L.dark, LW * 0.7); }
  P.poly([[hx - 0.06, hy + 0.04], [hx + 0.34, hy + 0.08 + open], [hx + 0.28, hy + 0.15 + open], [hx - 0.06, hy + 0.17]], L.body);
  P.poly([[hx, hy + 0.06], [hx + 0.3, hy + 0.07], [hx + 0.28, hy + 0.08 + open], [hx, hy + 0.1]], '#8c1f2f', 0);
  for (let i = 0; i < 5; i++) tooth(P, hx + 0.06 + i * 0.065, hy + 0.04, 0.05, 0.08);
  P.path((k) => { k.moveTo(hx - 0.2, hy + 0.1); k.quadraticCurveTo(hx - 0.2, hy - 0.2, hx + 0.02, hy - 0.2); k.quadraticCurveTo(hx + 0.4, hy - 0.16, hx + 0.4, hy + 0.04); k.lineTo(hx - 0.02, hy + 0.08); k.closePath(); }, L.body);
  P.ell(hx + 0.33, hy - 0.06, 0.018, 0.013, INK, 0);
  if (L.horn) for (const x of [-0.06, 0.06]) P.path((k) => { k.moveTo(hx + x - 0.06, hy - 0.16); k.quadraticCurveTo(hx + x - 0.16, hy - 0.26, hx + x - 0.28, hy - 0.26); k.quadraticCurveTo(hx + x - 0.14, hy - 0.36, hx + x + 0.03, hy - 0.2); k.closePath(); }, L.horn);
  if (L.crest) for (let i = 0; i < 4; i++) P.ell(hx - 0.06 - i * 0.07, hy - 0.2 + i * 0.05, 0.03, 0.1, L.crest, LW * 0.8, -0.6 - i * 0.25);
  P.eyes(hx + 0.07, hy - 0.11, 0.055, 0.13, pose);
  leg(-0.08, 1, L.body);
  P.limb([[0.17, -0.5], [0.27, -0.48], [0.29, pose === 'win' ? -0.58 : -0.42]], 0.045, L.body);
  return [0.29, pose === 'win' ? -0.6 : -0.42];
}
function insect(P, L, pose) {
  const s = legSwing(pose);
  for (const [x, d] of [[-0.18, 1], [0.0, -1], [0.16, 1]]) for (const b of [0, 1]) P.line([[x, -0.34], [x + (b ? -0.16 : 0.1) + s * 0.06 * d, -0.42], [x + (b ? -0.24 : 0.2) + s * 0.1 * d, 0]], LW * 1.3, L.leg);
  P.ell(-0.42, -0.42, 0.28, 0.22, L.body, LW, 0.2); P.ell(-0.5, -0.5, 0.09, 0.05, shade(L.body, 1.5), 0, 0.3);
  P.ell(0, -0.36, 0.17, 0.13, L.body); P.ell(0.34, -0.5, 0.24, 0.22, L.body);
  for (const d of [0, 1]) P.line([[0.36 + d * 0.1, -0.7], [0.42 + d * 0.16, -0.9], [0.58 + d * 0.14, -0.92 + d * 0.06]], LW * 1.1);
  P.eyes(0.4, -0.53, 0.075, 0.18, pose); P.mouth(0.46, -0.38, 0.05, pose);
  return [0.62, -0.4];
}
function vacuum(P, L, pose) {
  P.ell(-0.3, -0.06, 0.12, 0.07, INK); P.ell(0.3, -0.06, 0.12, 0.07, INK);
  for (let i = 0; i < 4; i++) P.line([[0.62, -0.1 + i * 0.02], [0.9 - i * 0.03, -0.12 + i * 0.045]], LW * 0.6);
  P.box(-0.72, -0.42, 1.44, 0.36, 0.16, L.body);
  P.ell(0, -0.42, 0.72, 0.24, L.top);
  P.ell(-0.26, -0.46, 0.2, 0.08, '#c7cedb', LW * 0.7); P.ell(-0.26, -0.5, 0.2, 0.08, L.body, LW * 0.7);
  P.ell(-0.5, -0.24, 0.035, 0.035, pose === 'hurt' ? '#ff3b4e' : L.light, LW * 0.5);
  P.eyes(0.28, -0.52, 0.14, 0.32, pose); P.mouth(0.34, -0.2, 0.07, pose);
  return [0.6, -0.4];
}

const KIND = { human, quad, bird, penguin, ape, roo, rex, insect, vacuum };
/** Draw a fighter at the origin of c's current transform (1 unit = its height), with its modifier's props. */
export function drawFighter(c, e, pose = 'idle') {
  const P = pen(c);
  if (e.mod === 'jacked') c.scale(1.24, 1);
  if (e.mod === 'jetpack') {
    for (const x of [-0.36, -0.22]) {
      if (pose !== 'idle') { P.poly([[x - 0.05, -0.4], [x + 0.05, -0.4], [x, pose === 'b' ? -0.14 : -0.08]], '#ff7a1a', LW * 0.8); P.poly([[x - 0.025, -0.4], [x + 0.025, -0.4], [x, -0.24]], '#ffe27a', 0); }
      P.box(x - 0.065, -0.76, 0.13, 0.36, 0.06, '#c3cad6'); P.poly([[x - 0.065, -0.72], [x + 0.065, -0.72], [x, -0.86]], '#ff3b4e');
    }
  }
  if (e.mod === 'skates') for (const x of [-0.16, 0.16]) { for (const d of [-0.06, 0.08]) P.ell(x + d, 0.045, 0.04, 0.04, '#ffd23f', LW * 0.8); P.box(x - 0.12, -0.02, 0.26, 0.04, 0.015, '#ff6bb5', LW * 0.7); }
  const hand = (KIND[e.look.type] || human)(P, e.look, pose), [fx, fy, fr, fg] = P.face || [0.2, -0.8, 0.05, 0.1];
  if (e.mod === 'laser' && pose !== 'hurt') for (const x of fg ? [fx - fg, fx] : [fx]) { const len = pose === 'idle' ? 0.34 : 0.95, w = fr * 0.9; for (const [k, col] of [[1, '#ff3b4e'], [0.4, '#ffd9dd']]) P.line([[x + fr * 0.3, fy], [x + len, fy + len * 0.16]], w * k, col); P.ell(x + fr * 0.3, fy, fr * 0.7, fr * 0.7, '#ff3b4e', LW * 0.6); }
  if (e.mod === 'sleepy' && pose !== 'hurt') { for (const x of fg ? [fx - fg, fx] : [fx]) P.path((k) => { k.arc(x, fy, fr * 1.1, Math.PI, 0); k.closePath(); }, '#b7a6e8', LW * 0.8); for (const [x, y, s] of [[0.14, -0.2, 0.07], [0.27, -0.33, 0.1]]) { const X0 = fx + x, Y = fy + y; P.line([[X0, Y], [X0 + s, Y], [X0, Y + s], [X0 + s, Y + s]], LW * 1.2, '#6c5ce7'); } }
  if (e.mod === 'armor') { // a dustbin of a breastplate: bolted on over whatever is under it
    const x = Math.max(-0.3, hand[0] - 0.42); P.path((k) => { k.moveTo(x - 0.17, -0.56); k.quadraticCurveTo(x, -0.62, x + 0.17, -0.56); k.quadraticCurveTo(x + 0.2, -0.3, x, -0.2); k.quadraticCurveTo(x - 0.2, -0.3, x - 0.17, -0.56); k.closePath(); }, '#c3cad6');
    P.line([[x, -0.58], [x, -0.23]], LW * 0.7); for (const d of [-1, 1]) P.ell(x + d * 0.11, -0.5, 0.014, 0.014, INK, 0);
    P.path((k) => { k.arc(fx - fg / 2, fy - fr * 1.1, fr * 3, Math.PI * 1.02, Math.PI * 1.98); k.closePath(); }, '#c3cad6'); P.box(fx - fg / 2 - fr * 3.3, fy - fr * 1.5, fr * 6.6, fr * 0.7, 0.01, '#8c93a3', LW * 0.8);
  }
  if (e.mod === 'pan') {
    c.save(); c.translate(hand[0], hand[1]); c.rotate(pose === 'a' ? 0.7 : pose === 'win' ? -0.35 : 0.2);
    P.limb([[0, 0.08], [0, -0.22]], 0.05, '#8a5a30'); P.ell(0, -0.4, 0.2, 0.19, '#3a3d48'); P.ell(0, -0.4, 0.14, 0.13, '#555a69', LW * 0.5);
    P.ell(0.01, -0.39, 0.1, 0.08, '#fff', LW * 0.5); P.ell(0.02, -0.4, 0.04, 0.036, '#ffb627', 0);
    c.restore();
  }
  if (e.mod === 'caffeinated') for (const [x, y, a] of [[-0.5, -0.9, 0.6], [-0.62, -0.6, 0.2], [0.62, -1.02, -0.6]]) P.line([[x, y], [x + Math.cos(a) * 0.07, y + 0.05], [x + Math.cos(a) * 0.02, y + 0.08], [x + Math.cos(a) * 0.1, y + 0.15]], LW * 1.1, '#c47a2c');
}

const cache = new Map();
/** [x, y, width, height] of the pixels that are drawn. */
function bounds(c, W, T) {
  const d = new Uint32Array(c.getImageData(0, 0, W, T).data.buffer);
  let x0 = W, x1 = 0, y0 = T, y1 = 0;
  for (let y = 0; y < T; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (d[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 >= x0 ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : [0, 0, W, T];
}
/** The sticker bitmap. px: the fighter's height in device pixels (rounded up to a step, so few sizes are cached). */
export function sprite(e, { pose = 'idle', side = null, px = 120, keep = true } = {}) {
  const H = [40, 72, 120, 200, 320].find((v) => px <= v) || 460;
  const key = `${e.id}|${e.mod || ''}|${pose}|${side || ''}|${H}`;
  let s = cache.get(key);
  if (s) return s;
  const W = Math.ceil(H * 2.9), T = Math.ceil(H * 1.62), ox = W * 0.48, oy = T - H * 0.14;
  const layer = () => { const v = document.createElement('canvas'); v.width = W; v.height = T; return [v, v.getContext('2d')]; };
  const [art, a] = layer(), [cv, c] = layer();
  a.translate(ox, oy); a.scale(H, H);
  drawFighter(a, e, pose);
  if (side) {
    // the die-cut edge: the silhouette, tinted, stamped around the figure
    const [sil, k] = layer(), r = Math.max(1.5, H * 0.036);
    k.drawImage(art, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = TEAM[side]; k.fillRect(0, 0, W, T);
    for (let i = 0; i < 12; i++) c.drawImage(sil, Math.cos(i / 12 * TAU) * r, Math.sin(i / 12 * TAU) * r);
    if (e.mod === 'invisible') { c.globalCompositeOperation = 'destination-out'; c.drawImage(art, 0, 0); c.globalCompositeOperation = 'source-over'; } // only the outline is left
  }
  c.globalAlpha = e.mod === 'invisible' ? 0.22 : 1;
  c.drawImage(art, 0, 0);
  // crop to what is drawn: a crowd of mostly empty bitmaps is what slows a cheap phone down
  const [x, y, w, h] = bounds(c, W, T), cut = document.createElement('canvas');
  cut.width = w; cut.height = h; cut.getContext('2d').drawImage(cv, -x, -y);
  s = { cv: cut, w: w / H, h: h / H, ox: (ox - x) / H, oy: (oy - y) / H };
  if (keep) { if (cache.size > 160) cache.clear(); cache.set(key, s); } // a long session with many fighters starts over
  return s;
}

/** Fill a canvas with a fighter, framed by what is actually drawn. */
export function portrait(cv, e, { pose = 'idle', side = null, pad = 0.06 } = {}) {
  const s = sprite(e, { pose, side, px: Math.min(320, cv.height * 1.1), keep: false }), bw = s.cv.width, bh = s.cv.height;
  const c = cv.getContext('2d'), m = cv.width * pad, k = Math.min((cv.width - 2 * m) / bw, (cv.height - 2 * m) / bh);
  c.clearRect(0, 0, cv.width, cv.height);
  c.drawImage(s.cv, (cv.width - bw * k) / 2, cv.height - m - bh * k, bw * k, bh * k);
}

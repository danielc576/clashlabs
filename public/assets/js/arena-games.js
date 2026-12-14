/*
 * How the arena acts out the contests without punches: the tug of war, the seesaw, the race and the wall run. arena2d.js owns the units,
 * the camera and the clock; these functions only place the units. leadAt(), runAt() and climbAt() (clash.js) say who is ahead.
 * Called at the arena's fixed 60 Hz with its seeded noise, so a replay and a clip show the same thing.
 */
import { FACE, KO, climbAt, hangs, leadAt, runAt } from './clash.js';
import { WALL_H } from './physics.js';
import { rrect, TEAM } from './sprites.js';

const INK = '#17151f', TAU = Math.PI * 2;
const PLANK = 92, TILT = 0.2; // the seesaw: pivot height and the angle (rad) at which one end touches the ground
const START = -0.4, FINISH = 0.28;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/*
 * The wall: one tower with a curved wall on each side, so the two run at each other and meet at the top. It takes the
 * height between the ground and the bars, whatever the screen: H (the wall), top (half the deck), cx (the curve's width),
 * x0 (the start), size (per side; the smallest climber is drawn bigger than life, or an ant would be a dot on a phone).
 */
function tower(a) {
  const gy = a.groundY(0.5), room = gy - (a.hook ? a.H * 0.36 : 62 * a.hud / a.k), U = a.U;
  const size = {}, big = Math.max(a.S.A.vis, a.S.B.vis), unit = 0.32 * room / Math.max(big, 0.9);
  for (const k of ['A', 'B']) size[k] = Math.min(Math.max(a.S[k].vis * unit, 0.15 * room), U * 0.13 / a.S[k].hw);
  const top = U * 0.07, H = room - Math.max(size.A, size.B), cx = Math.min(H * 0.6, U * 0.24);
  return { gy, H, top, cx, size, x0: (k) => Math.min(U * 0.43, U * 0.485 - size[k] * (a.S[k].hw + 0.1)) };
}
/** A point on the curve, h of the way up: x from the middle, y above the ground, the slope in radians. */
function curve(g, h) {
  const th = Math.acos(1 - Math.max(0, Math.min(1, h)));
  return { x: g.top + g.cx * (1 - Math.sin(th)), y: g.H * (1 - Math.cos(th)), a: Math.atan2(g.H * Math.sin(th), g.cx * Math.cos(th)) };
}
const FLAT = new Set(['quad', 'insect', 'vacuum']); // bodies that lie along the wall; the rest lean into it
const mix = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: p.a + (q.a - p.a) * k });
function climb(a, u, t, dt) {
  const f = a.f, g = tower(a), k = u.k, d = k === 'A' ? -1 : 1, s = a.S[k], m = f.base.climb[k], flat = FLAT.has(s.e.look.type);
  s.size = g.size[k];
  const hang = hangs(f, k), edge = flat ? { x: g.top, y: g.H - s.size * s.hw * 0.8, a: Math.PI / 2 } : { x: g.top + s.size * 0.24, y: g.H - s.size * 0.9, a: 0 };
  const best = hang ? edge.y / g.H : m.feet / WALL_H, lean = flat ? 1 : 0.6;
  const { run, p } = climbAt(f, k, t), start = g.top + g.cx;
  const on = (h) => { const c = curve(g, h); c.a *= lean; return c; };
  let q = run < 1 ? { x: g.x0(k) + (start - g.x0(k)) * run, y: 0, a: 0 } : on(p * best);
  if (hang && p > 0.9) q = mix(q, edge, Math.min(1, (p - 0.9) / 0.1));
  const held = p >= 1, fell = t - KO - (f.winner === k ? 0.35 : 0);
  u.pose = held && t < KO ? (hang && !flat ? 'win' : Math.sin(a.t * 30) > 0 ? 'a' : 'b') : Math.sin(u.ph) > 0 ? 'a' : 'b';
  if (held && t < KO) q.y += Math.sin(t * 34) * 2.5;
  if (t >= KO && m.made && f.winner === k) { // over the edge and onto the deck
    const w = Math.min(1, (t - KO) / 0.28); q = mix(q, { x: 0, y: g.H, a: 0 }, w); q.y += Math.sin(w * Math.PI) * 46;
    if (w >= 1 && !a.reduced) q.y += Math.abs(Math.sin((t - KO) * 8)) * 16;
    u.pose = 'win';
  } else if (fell >= 0 && !m.made && f.winner !== 'draw' || (f.winner === 'draw' && t >= KO && !m.made)) { // back down on its behind
    const w = Math.min(1, fell / 0.5) ** 1.7, h = best * (1 - w);
    q = hang ? mix(edge, on(h), Math.min(1, w * 5)) : on(h); u.pose = w < 1 ? 'hurt' : f.winner === k ? 'win' : 'idle';
    if (w < 1) { if (a.R() < 0.4) a.part('puff', d * q.x, 0.5, q.y, 60, 0.3, 13, '#fff', 0); }
    else { q.x += g.cx * 0.12; if (!u.down) { u.down = true; u.sq = 0.4; a.trauma = Math.max(a.trauma, 0.45); for (let i = 0; i < 6; i++) a.part(i % 2 ? 'star' : 'puff', d * q.x, 0.5, 10, 240, 0.45, 15, i % 2 ? '#ffd23f' : '#fff', i % 2 ? 900 : 0); } if (f.winner === k && !a.reduced) q.y += Math.abs(Math.sin((t - KO) * 8)) * 16; }
  }
  u.foot = true; u.vy = 0; u.x = d * q.x; u.y = q.y; u.rot = d * q.a;
  u.ph += dt * 17;
  if (held && t < KO && a.R() < 0.08) a.part('sweat', u.x, 0.5, u.y + s.size * 0.7, 200, 0.5, 12, '#5cc8ff');
  return held;
}

/** Where everybody stands before the start. */
export function arrange(a) {
  for (const u of a.units) {
    const s = a.S[u.k], d = u.k === 'A' ? -1 : 1;
    if (a.test === 'tug') u.x0 = u.x = d * (a.U * 0.1 + Math.abs(u.x) * 0.78);
    if (a.test === 'seesaw') { u.x0 = u.x = d * Math.min(a.U * 0.42, a.U * 0.13 + Math.abs(u.x) * 0.62); u.z = 0.42 + u.z * 0.16; u.y = PLANK + 8; }
    if (a.test === 'wall') { const g = tower(a); s.size = g.size[u.k]; u.z = 0.5; u.x0 = u.x = d * g.x0(u.k); u.foot = true; }
    if (a.test === 'sprint') { u.face = 1; u.z = u.k === 'A' ? 0.12 : 0.82; u.x0 = u.x = a.U * START; s.size = Math.min(s.size * 0.9, a.U * 0.15 / s.hw); }
  }
}
const tiltOf = (a) => {
  if (!a.f || a.mode !== 'fight' || a.t < FACE) return 0;
  const lead = leadAt(a.f, a.t), wob = a.t < KO ? Math.sin(a.t * 7) * 0.12 : 0;
  return -TILT * Math.max(-1, Math.min(1, lead + wob)); // side A sits on the left: ahead means its end is down
};

export function step(a, dt, t) {
  const f = a.f, over = t >= KO, lead = leadAt(f, t);
  a.beat = (a.beat || 0) - dt;
  const beat = a.beat <= 0;
  if (beat) a.beat = a.test === 'sprint' || a.test === 'wall' ? 0.16 : 0.5;
  for (const u of a.units) {
    if (u.dead) continue;
    u.sq *= Math.exp(-dt * 9); u.hurt -= dt;
    if (a.test === 'tug') {
      if (!over) {
        u.x = u.x0 - lead * a.U * 0.17 + Math.sin(t * 13 + u.ph) * 2.5; u.y = 0; u.vy = 0;
        u.face = u.k === 'A' ? 1 : -1; u.ph += dt * 7; u.rot = -u.face * (0.3 + 0.08 * Math.sin(t * 6 + u.i)); // leaning back
        if (beat) { u.sq = 0.16; if (a.R() < 0.3) a.part('puff', u.x, u.z, 4, 60, 0.3, 12, '#fff', 0); }
      } else party(a, u);
    } else if (a.test === 'seesaw') {
      const tilt = tiltOf(a);
      if (!over) { u.x = u.x0 * Math.cos(tilt); u.y = PLANK + Math.sin(tilt) * u.x0 * -1 + 8; u.vy = 0; u.rot = tilt; u.hurt = (u.k === 'A' ? lead : -lead) < -0.35 ? 0.2 : 0; }
      else { u.x = u.x0 * Math.cos(tilt); u.y = Math.max(0, PLANK + Math.sin(tilt) * u.x0 * -1 + 8); u.vy = 0; u.rot = 0; u.sq += Math.sin(t * 16 + u.ph) * 0.03; }
      if (beat && !over && a.R() < 0.2) a.part('sweat', u.x, u.z, u.y + a.S[u.k].size * 0.8, 200, 0.5, 11, '#5cc8ff');
    } else if (a.test === 'wall') {
      const held = climb(a, u, t, dt);
      if (beat && !over && !held && t > FACE) a.part('puff', u.x, 0.5, u.y, 70, 0.28, 11, '#fff', 0);
    } else {
      const p = runAt(f, u.k, t);
      u.x = a.U * (START + (FINISH - START) * p); u.y = 0; u.vy = 0; u.rot = 0; u.ph += dt * (9 + 14 * Math.min(1, f.base.run[u.k] / 60));
      if (beat && !over && t > FACE) a.part('puff', u.x - a.S[u.k].size * 0.3, u.z, 6, 70, 0.28, 11, '#fff', 0);
      if (over && u.k === f.winner) party(a, u);
    }
  }
  if (beat && !over && t > FACE) a.onEvent(a.test === 'sprint' || a.test === 'wall' ? 'step' : 'heave', {});
}
/** The winners jump about. */
function party(a, u) { u.rot = 0; if (u.y <= 0 && a.R() < 0.04) { u.vy = 170 + a.R() * 190; u.sq = -0.2; } }

/** The last moment: true when the losers are sent flying by the arena, false when they stay to be sad. */
export function finish(a) {
  const f = a.f, L = f.loser, left = a.units.filter((u) => !u.dead && (!L || u.k === L));
  if (!left.length) return;
  if (a.test === 'sprint' || a.test === 'wall') {
    const w = a.units.find((u) => u.k === f.winner); if (w) { a.koAt = w; a.burst(w, 26, 2); }
    if (a.test === 'wall' && ['A', 'B'].some((k) => !f.base.climb[k].made)) a.onEvent('yeet', {});
    return;
  }
  a.koAt = left[0]; a.ring = { x: left[0].x, z: left[0].z, t: 0 };
  for (const u of left) {
    const d = u.k === 'A' ? -1 : 1;
    u.dead = true; u.hurt = 9; a.S[u.k].alive--;
    if (a.test === 'tug') { u.vx = -d * (500 + a.R() * 500); u.vy = 420 + a.R() * 420; u.vr = -d * (8 + a.R() * 8); } // yanked over to the other side
    else { u.vx = d * (40 + a.R() * 200); u.vy = 1150 + a.R() * 500; u.vr = (a.R() - 0.5) * 16; }
  }
  a.burst(left[0], 22, 2); a.onEvent('yeet', {});
}

/** Drawn behind the fighters. */
export function under(a, c) {
  if (a.test === 'sprint') {
    const x0 = a.U * START, x1 = a.U * FINISH, g = (z) => a.groundY(z), top = g(-0.12), low = g(1);
    c.fillStyle = '#d9734e'; c.fillRect(-a.U, top, a.U * 2, low - top);
    c.fillStyle = '#fff'; for (const z of [-0.12, 0.44, 1]) c.fillRect(-a.U, g(z) - 2.5, a.U * 2, 5);
    c.fillRect(x0 + 34, top, 7, low - top);
    for (let i = 0; i < 2; i++) for (let j = 0, n = 10; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : INK; c.fillRect(x1 + 40 + i * 13, top + j * (low - top) / n, 13, (low - top) / n + 1); }
    if (!a.f || a.t < KO || a.f.winner === 'draw') { c.lineWidth = 9; c.strokeStyle = INK; line(c, [[x1 + 40, top - 46], [x1 + 40, low - 46]]); c.lineWidth = 4; c.strokeStyle = '#ff3b4e'; line(c, [[x1 + 40, top - 46], [x1 + 40, low - 46]]); }
  }
  if (a.test === 'wall') {
    const g = tower(a), y = g.gy, f = a.f, ko = f && a.t >= KO, px = a.hud / a.k, side = (d, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const p = curve(g, 1 - Math.cos(i / n * Math.PI / 2)); return [d * p.x, y - p.y]; });
    c.lineJoin = c.lineCap = 'round';
    // the flag everybody wants
    const ph = Math.min(g.size.A, g.size.B, 90 * px) * 0.5 + 40 * px, fy = y - g.H - ph, won = ko && f.winner !== 'draw' && f.base.climb[f.winner].made;
    c.lineWidth = 9; c.strokeStyle = INK; line(c, [[0, y - g.H], [0, fy]]);
    c.beginPath(); c.moveTo(0, fy); c.quadraticCurveTo(17 * px, fy + (2 + Math.sin(a.clock * 7) * 3) * px, 32 * px, fy + 3 * px); c.lineTo(32 * px, fy + 18 * px); c.quadraticCurveTo(17 * px, fy + (17 + Math.sin(a.clock * 7) * 3) * px, 0, fy + 17 * px); c.closePath();
    c.fillStyle = won ? TEAM[f.winner] : '#ffd23f'; c.fill(); c.lineWidth = 5; c.stroke();
    // the tower, then a wall in each side's colour
    const L = side(-1), Rt = side(1).reverse();
    c.beginPath(); c.moveTo(L[0][0], y + 8); for (const p of [...L, ...Rt]) c.lineTo(...p); c.lineTo(Rt[Rt.length - 1][0], y + 8); c.closePath(); c.fillStyle = '#8f7be8'; c.fill(); c.lineWidth = 7; c.stroke();
    c.save(); c.clip(); c.lineWidth = 4; c.strokeStyle = 'rgba(23,21,31,0.2)';
    for (let i = 1; i <= 4; i++) { const ly = y - g.H * i / WALL_H; line(c, [[-a.U, ly], [a.U, ly]]); } // a line per metre
    c.restore();
    for (const [pts, k] of [[L, 'A'], [Rt, 'B']]) { c.lineWidth = 24; c.strokeStyle = INK; line(c, pts); c.lineWidth = 13; c.strokeStyle = TEAM[k]; line(c, pts); }
    rrect(c, -g.top - 10, y - g.H - 9, g.top * 2 + 20, 20, 8); c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
    tag(c, `${WALL_H} m`, 0, y - g.H + 24 * px, 12 * px, '#fff');
  }
  if (a.test === 'seesaw') {
    const y = a.groundY(0.5), w = a.U * 0.455, t = tiltOf(a);
    c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(-56, y + 6); c.lineTo(0, y - PLANK); c.lineTo(56, y + 6); c.closePath(); c.fillStyle = '#ff5fa8'; c.fill(); c.stroke();
    c.save(); c.translate(0, y - PLANK); c.rotate(t); rrect(c, -w, -9, w * 2, 22, 9); c.fillStyle = '#b9783f'; c.fill(); c.stroke(); c.restore();
    c.beginPath(); c.arc(0, y - PLANK + 2, 9, 0, TAU); c.fillStyle = '#ffd23f'; c.fill(); c.stroke();
  }
  if (a.test === 'tug') { c.fillStyle = 'rgba(23,21,31,0.5)'; c.fillRect(-4, a.groundY(-0.05), 8, a.groundY(1) - a.groundY(-0.05)); }
}
/** Drawn over the fighters: the rope they all hold, or how high each one's feet got when nobody made it over the wall. */
export function over(a, c) {
  if (a.test === 'wall' && a.f && a.t >= KO && !a.f.base.climb.A.made && !a.f.base.climb.B.made) {
    const g = tower(a), px = a.hud / a.k;
    for (const k of ['A', 'B']) {
      const m = a.f.base.climb[k], p = curve(g, m.feet / WALL_H), d = k === 'A' ? -1 : 1, y = g.gy - p.y;
      const x = p.y < g.size[k] * 0.9 ? Math.max(p.x - 36 * px, 31 * px) : Math.max(p.x + 42 * px, Math.min(142 * px, a.U * 0.47 - 34 * px)); // inside the tower when the climber sits in front of the mark, else clear of the big words
      c.lineCap = 'round'; c.lineWidth = 12; c.strokeStyle = '#fff'; line(c, [[d * p.x, y], [d * x, y]]);
      tag(c, `${m.feet.toFixed(2)} m`, d * x, y, 14 * px, a.f.winner === k ? '#ffd23f' : '#fff');
    }
    return;
  }
  if (a.test !== 'tug' || (a.f && a.t >= KO + 0.5)) return;
  const end = (k) => { const l = a.units.filter((u) => u.k === k && !u.dead); return l.length ? { x: l.reduce((m, u) => (Math.abs(u.x) > Math.abs(m) ? u.x : m), 0), h: a.S[k].size * 0.4 } : null; };
  const A = end('A'), B = end('B'), y = a.groundY(0.5), lead = a.f ? leadAt(a.f, a.t) : 0, mid = -lead * a.U * 0.17;
  const pts = [A && [A.x - 16, y - A.h], [mid - a.U * 0.07, y - (A || B).h], [mid + a.U * 0.07, y - (B || A).h], B && [B.x + 16, y - B.h]].filter(Boolean);
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = 15; c.strokeStyle = INK; line(c, pts); c.lineWidth = 8; c.strokeStyle = '#e8c98a'; line(c, pts);
  c.setLineDash([3, 13]); c.lineWidth = 8; c.strokeStyle = '#b98a4a'; line(c, pts); c.setLineDash([]);
  const fy = (pts[A ? 1 : 0][1] + pts[A ? 2 : 1][1]) / 2;
  c.beginPath(); c.moveTo(mid - 15, fy); c.lineTo(mid + 15, fy); c.lineTo(mid, fy + 46); c.closePath(); c.fillStyle = '#ff3b4e'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
}
/** A small label. */
function tag(c, text, x, y, s, col) {
  c.font = `900 ${s}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + s;
  rrect(c, x - w / 2, y - s * 0.8, w, s * 1.6, s * 0.4); c.fillStyle = col; c.fill(); c.lineWidth = s * 0.2; c.strokeStyle = INK; c.stroke();
  c.fillStyle = INK; c.fillText(text, x, y + s * 0.05);
}
function line(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }

/*
 * Avatars: every ClashLabs fighter as a rigged vinyl-toy figure, built from code (no model files).
 *
 *   const av = makeAvatar(entity, { seed, tint, hat })   // hat: a Santa hat, in the festive season
 *   av.root      Node the stage moves (position, yaw, falls). Origin = between the feet, facing +Z.
 *   av.pose({ mode, t, k, face, phase })   modes: idle ready pull push run lift arm win lose cheer scared
 *   av.anchor(name) -> Node   'grab' (where a rope is held), 'top' (where a platform rests), 'head'
 *   av.H         display height in world units; av.L / av.W footprint
 */
import { Node, MAT, blob, cyl, torus, lin, mixc, shade } from './gl.js';

const SPH = blob(1, 1, 30, 20);
const SPHL = blob(1, 1, 14, 10);
const SOFT = blob(0.62, 0.62, 28, 18);
const RBOX = blob(0.32, 0.32, 24, 14);
const CYL = cyl(1, 20);
const CONE = cyl(0, 20);
const TAPER = cyl(0.6, 20);
const RING = torus(0.16, 32, 10);
const THIN = torus(0.08, 32, 8);

const WHITE = lin('#ffffff');
const EYEW = lin('#fbfbff');
const PUPIL = lin('#17131f');
const MOUTH = lin('#5a1f2a');
const TEETH = lin('#fffdf5');
const BLUSH = lin('#ff8f9a');
const METAL = lin('#8f9aab');
const GOLDC = lin('#ffc933');

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);

function P(geo, col, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const n = new Node(geo, col, mat);
  n.at(x, y, z); n.scl(sx, sy ?? sx, sz ?? sx); n.rot(rx, ry, rz);
  return n;
}
const J = (x = 0, y = 0, z = 0) => new Node().at(x, y, z);

/** Compressed display height: big things stay big, tiny things stay visible. */
export function displayHeight(e) {
  return Math.max(0.2, 1.75 * Math.pow(e.h / 1.75, 0.58));
}

// ------------------------------------------------------------------ faces
function makeFace(head, o) {
  // o: { r, y, z, sp, size, brow, skin, eye, lashes, noBrow, noMouth }
  const r = o.r;
  const eyes = [];
  for (const s of [-1, 1]) {
    const x = s * o.sp * r, y = o.y * r;
    const z = Math.sqrt(Math.max(0, r * r - x * x - y * y)) * (o.zk || 0.93);
    const g = J(x, y, z);
    g.r[1] = s * 0.25 * (o.wrap ?? 1);
    const sz = o.size * r;
    g.add(P(SPH, EYEW, MAT.eye, 0, 0, 0, sz, sz * 1.12, sz * 0.55));
    const pupil = P(SPH, o.eye || PUPIL, MAT.eye, 0, 0, sz * 0.42, sz * 0.62, sz * 0.7, sz * 0.32);
    const shine = P(SPHL, WHITE, MAT.unlit, sz * 0.22, sz * 0.28, sz * 0.62, sz * 0.18);
    g.add(pupil, shine);
    head.add(g);
    eyes.push({ g, pupil, shine, s, sz });
  }
  const brows = [];
  if (!o.noBrow) for (const s of [-1, 1]) {
    const b = P(RBOX, o.brow || shade(o.skin, 0.45), MAT.vinyl, s * o.sp * r, o.y * r + o.size * r * 1.45, Math.sqrt(Math.max(0, r * r - (o.sp * r) ** 2 - (o.y * r + o.size * r * 1.45) ** 2)) * 0.97,
      o.size * r * 0.95, o.size * r * 0.24, o.size * r * 0.3, 0, s * 0.25, 0);
    head.add(b); brows.push({ b, s, base: [...b.p] });
  }
  let mouth = null;
  if (!o.noMouth) {
    const my = (o.my ?? -0.42) * r;
    const mz = Math.sqrt(Math.max(0, r * r - my * my)) * 0.96;
    mouth = P(SPH, MOUTH, MAT.vinyl, 0, my, mz, r * 0.2, r * 0.07, r * 0.06);
    head.add(mouth);
  }
  return { eyes, brows, mouth, r, o };
}
function setFace(f, face, t, seed) {
  if (!f) return;
  const blinkT = (t + seed * 3.7) % 3.6;
  const blink = blinkT < 0.13 ? 0.12 : 1;
  for (const e of f.eyes) {
    let sy = blink, ps = 1, px = 0, py = 0;
    if (face === 'happy') sy = Math.min(sy, 0.55);
    if (face === 'scared') ps = 0.55;
    if (face === 'grit') sy = Math.min(sy, 0.7);
    if (face === 'dizzy') { const a = t * 9 + e.s; px = Math.cos(a) * 0.35; py = Math.sin(a) * 0.35; ps = 0.8; }
    if (face === 'sleepy') sy = Math.min(sy, 0.45);
    if (face === 'sad') { sy = Math.min(sy, 0.6); py = -0.3; }
    e.g.s[1] = sy;
    e.pupil.p[0] = px * e.sz; e.pupil.p[1] = py * e.sz;
    e.pupil.s[0] = e.sz * 0.62 * ps; e.pupil.s[1] = e.sz * 0.7 * ps;
  }
  for (const b of f.brows) {
    let rz = 0, dy = 0;
    if (face === 'grit') { rz = -0.45 * b.s; dy = -0.05; }
    if (face === 'scared') { rz = 0.4 * b.s; dy = 0.06; }
    if (face === 'sad') { rz = 0.32 * b.s; dy = 0.02; }
    if (face === 'happy') dy = 0.05;
    b.b.r[2] = rz; b.b.p[1] = b.base[1] + dy * f.r;
  }
  if (f.mouth) {
    const m = f.mouth, r = f.r;
    let sx = 0.2, sy = 0.07, col = MOUTH;
    if (face === 'happy') { sx = 0.26; sy = 0.16; }
    if (face === 'grit') { sx = 0.28; sy = 0.075; col = TEETH; }
    if (face === 'scared') { sx = 0.12; sy = 0.15; }
    if (face === 'sad') { sx = 0.13; sy = 0.045; }
    if (face === 'dizzy') { sx = 0.16; sy = 0.05 + Math.abs(Math.sin(t * 6)) * 0.04; }
    m.s[0] = r * sx; m.s[1] = r * sy; m.color = col;
  }
}

// ------------------------------------------------------------------ humans
const BUILD = { slim: 0.86, avg: 1, athletic: 1.06, big: 1.2, huge: 1.42 };

function human(e, L) {
  const age = L.age || 'adult';
  const bw = BUILD[L.build || 'avg'];
  const skin = lin(L.skin);
  const top = L.top ? lin(L.top) : skin;
  const bottom = L.bottom ? lin(L.bottom) : skin;
  const shoe = lin(L.shoes || '#2a2a36');
  const hair = L.hair ? lin(L.hair) : null;
  const gear = new Set(L.gear || []);
  const armor = gear.has('plate');
  const headR = { toddler: 0.2, kid: 0.165, adult: 0.135, senior: 0.135 }[age];
  const headY = 1 - headR * 1.02;
  const neckY = headY - headR * 0.92;
  const hipY = { toddler: 0.3, kid: 0.39, adult: 0.45, senior: 0.44 }[age];
  const shoulderY = neckY - 0.015;
  const torsoH = shoulderY - hipY;
  const legL = hipY - 0.035;
  const thigh = legL * 0.52, shin = legL * 0.48;
  const armL = torsoH * 1.25 + 0.04;
  const upper = armL * 0.5, fore = armL * 0.47;
  const tw = 0.115 * bw * (age === 'toddler' ? 0.95 : 1), td = 0.08 * bw * (L.build === 'huge' ? 1.3 : 1);
  const limbR = 0.04 * bw * (age === 'toddler' ? 1.1 : 1), legR = 0.048 * bw;
  const clothMat = armor ? MAT.metal : MAT.cloth;
  const topMat = L.topStyle === 'none' ? MAT.vinyl : clothMat;

  const root = new Node(), body = new Node();
  root.add(body);
  const hips = J(0, hipY, 0);
  body.add(hips);
  // pelvis / bottoms
  const bStyle = L.bottomStyle || 'pants';
  if (bStyle === 'mawashi') {
    hips.add(P(SOFT, bottom, MAT.cloth, 0, 0.01, 0, tw * 1.02, 0.065, td * 1.02));
  } else if (bStyle === 'diaper') {
    hips.add(P(SOFT, WHITE, MAT.cloth, 0, 0, 0, tw * 1.12, 0.08, td * 1.15));
  } else if (bStyle === 'skirt') {
    hips.add(P(TAPER, bottom, MAT.cloth, 0, -0.06, 0, tw * 1.45, 0.2, td * 1.5, Math.PI, 0, 0));
  } else hips.add(P(SOFT, bottom, armor ? MAT.metal : MAT.cloth, 0, 0, 0, tw * 0.96, 0.07, td * 0.96));
  if (gear.has('tunic')) hips.add(P(TAPER, lin(L.accent || '#8a3b2a'), MAT.cloth, 0, -0.06, 0, tw * 1.35, 0.17, td * 1.4, Math.PI, 0, 0));

  const spine = J(0, 0.02, 0);
  hips.add(spine);
  spine.add(P(SOFT, top, topMat, 0, torsoH * 0.52, 0, tw, torsoH * 0.56, td));
  if (L.build === 'huge') spine.add(P(SPH, top, topMat, 0, torsoH * 0.3, td * 0.45, tw * 0.92, torsoH * 0.42, td * 0.85));
  if (L.topStyle === 'none' && (L.build === 'big' || L.build === 'athletic' || L.build === 'huge')) {
    for (const s of [-1, 1]) spine.add(P(SPH, shade(skin, 1.03), MAT.vinyl, s * tw * 0.42, torsoH * 0.74, td * 0.62, tw * 0.42, torsoH * 0.2, td * 0.4));
  }
  // gear on the torso
  if (gear.has('belt')) spine.add(P(CYL, lin('#3a2416'), MAT.vinyl, 0, torsoH * 0.12, 0, tw * 1.06, 0.045, td * 1.08), P(RBOX, GOLDC, MAT.metal, 0, torsoH * 0.12, td * 1.06, 0.035, 0.03, 0.012));
  if (gear.has('stripes')) for (const y of [0.35, 0.62]) spine.add(P(CYL, lin('#e8ff4a'), MAT.unlit, 0, torsoH * y, 0, tw * 1.03, 0.018, td * 1.04));
  if (gear.has('tank')) { spine.add(P(CYL, METAL, MAT.metal, 0, torsoH * 0.55, -td * 1.35, 0.045, torsoH * 0.62, 0.045)); spine.add(P(SPH, METAL, MAT.metal, 0, torsoH * 0.88, -td * 1.35, 0.045)); }
  if (gear.has('fur')) spine.add(P(SOFT, lin('#8b6a48'), MAT.cloth, 0, torsoH * 0.86, 0, tw * 1.12, torsoH * 0.2, td * 1.15));
  if (gear.has('straps')) spine.add(P(CYL, lin('#6b3f22'), MAT.vinyl, 0, torsoH * 0.55, 0, tw * 1.03, 0.025, td * 1.04, 0, 0, 0.7));
  if (gear.has('cardigan')) for (const s of [-1, 1]) spine.add(P(RBOX, lin('#f4efe6'), MAT.unlit, s * 0.012, torsoH * 0.45, td * 0.98, 0.006, torsoH * 0.35, 0.004));
  if (gear.has('pads')) {
    for (const sd of [-1, 1]) spine.add(P(SOFT, top, MAT.vinyl, sd * tw * 0.62, torsoH * 0.9, 0, tw * 0.72, torsoH * 0.16, td * 1.35, 0, 0, sd * 0.25));
    spine.add(P(RBOX, WHITE, MAT.unlit, 0, torsoH * 0.55, td * 1.02, tw * 0.32, torsoH * 0.2, 0.006));
    spine.add(P(RBOX, lin(L.accent || '#ffd23f'), MAT.unlit, 0, torsoH * 0.55, td * 1.025, tw * 0.2, torsoH * 0.13, 0.006));
  }
  if (gear.has('shieldBack')) spine.add(P(CYL, lin(L.accent || '#b43a2a'), MAT.vinyl, 0, torsoH * 0.55, -td * 1.25, 0.16, 0.02, 0.16, Math.PI / 2, 0, 0), P(SPH, METAL, MAT.metal, 0, torsoH * 0.55, -td * 1.25 - 0.012, 0.035));

  // head
  const neck = J(0, torsoH + 0.005, 0);
  spine.add(neck);
  neck.add(P(CYL, skin, MAT.vinyl, 0, 0.015, 0, limbR * 0.9, 0.05, limbR * 0.9));
  const head = J(0, headY - shoulderY - 0.01, 0);
  neck.add(head);
  head.add(P(SPH, skin, MAT.vinyl, 0, 0, 0, headR, headR * 1.02, headR * 0.98));
  for (const s of [-1, 1]) head.add(P(SPH, shade(skin, 0.96), MAT.vinyl, s * headR * 0.95, -headR * 0.05, 0, headR * 0.2, headR * 0.26, headR * 0.14));
  head.add(P(SPH, shade(skin, 1.0), MAT.vinyl, 0, -headR * 0.16, headR * 0.96, headR * 0.13, headR * 0.12, headR * 0.12));
  for (const s of [-1, 1]) head.add(P(SPH, mixc(skin, BLUSH, 0.45), MAT.vinyl, s * headR * 0.52, -headR * 0.3, headR * 0.8, headR * 0.15, headR * 0.09, headR * 0.06));
  const face = makeFace(head, { r: headR, y: 0.08, sp: 0.36, size: age === 'adult' || age === 'senior' ? 0.235 : 0.27, skin, brow: hair ? shade(hair, 0.9) : shade(skin, 0.5), my: -0.45 });
  hairFor(head, headR, L.hairStyle, hair, L);
  gearHead(head, headR, gear, L, skin);

  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = J(s * (tw * 0.98 + limbR * 0.3), torsoH * 0.88, 0);
    spine.add(sh);
    const sleeve = L.topStyle === 'tee' || L.topStyle === 'long' || L.topStyle === 'coat' || armor ? top : skin;
    sh.add(P(SPH, sleeve, sleeve === skin ? MAT.vinyl : topMat, 0, 0, 0, limbR * 1.25));
    sh.add(P(SPH, sleeve, sleeve === skin ? MAT.vinyl : topMat, 0, -upper / 2, 0, limbR * (L.build === 'big' || L.build === 'huge' ? 1.25 : 1.05), upper * 0.56, limbR * 1.05));
    const el = J(0, -upper, 0);
    sh.add(el);
    const foreCol = L.topStyle === 'long' || L.topStyle === 'coat' || armor ? top : skin;
    el.add(P(SPH, foreCol, foreCol === skin ? MAT.vinyl : topMat, 0, -fore / 2, 0, limbR * 0.98, fore * 0.56, limbR * 0.98));
    const hand = J(0, -fore, 0);
    el.add(hand);
    const glove = gear.has('gloves') ? lin(L.accent || '#d62f3a') : gear.has('mitts') ? lin('#3a3a3a') : armor ? METAL : skin;
    hand.add(P(SPH, glove, gear.has('gloves') || armor ? MAT.metal : MAT.vinyl, 0, -limbR * 0.6, 0, limbR * (gear.has('gloves') ? 1.7 : 1.3)));
    if (gear.has('shield') && s === -1) hand.add(P(L.shieldShape === 'rect' ? RBOX : CYL, lin(L.accent || '#b43a2a'), MAT.vinyl, s * 0.03, -0.02, 0.05, L.shieldShape === 'rect' ? 0.02 : 0.15, L.shieldShape === 'rect' ? 0.2 : 0.02, L.shieldShape === 'rect' ? 0.13 : 0.15, 0, 0, L.shieldShape === 'rect' ? 0 : Math.PI / 2));
    if (gear.has('axe') && s === 1) { hand.add(P(CYL, lin('#7a4a22'), MAT.vinyl, 0, -0.02, 0.06, 0.012, 0.32, 0.012, Math.PI / 2, 0, 0)); hand.add(P(RBOX, METAL, MAT.metal, 0, 0.03, 0.2, 0.012, 0.06, 0.045)); }
    if (gear.has('sword') && s === 1) { hand.add(P(RBOX, METAL, MAT.metal, 0, -0.02, 0.2, 0.012, 0.012, 0.18)); hand.add(P(RBOX, GOLDC, MAT.metal, 0, -0.02, 0.04, 0.05, 0.012, 0.012)); }
    arms.push({ s, sh, el, hand });
  }
  // legs
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = J(s * tw * 0.5, -0.02, 0);
    hips.add(hip);
    const thighCol = bStyle === 'mawashi' || bStyle === 'diaper' || bStyle === 'skirt' ? skin : bottom;
    const thighMat = thighCol === skin ? MAT.vinyl : clothMat;
    hip.add(P(SPH, thighCol, thighMat, 0, -thigh / 2, 0, legR * (L.build === 'huge' ? 1.5 : 1.1), thigh * 0.58, legR * (L.build === 'huge' ? 1.45 : 1.1)));
    const kn = J(0, -thigh, 0);
    hip.add(kn);
    const shinCol = bStyle === 'shorts' || bStyle === 'mawashi' || bStyle === 'diaper' || bStyle === 'skirt' ? skin : bottom;
    kn.add(P(SPH, shinCol, shinCol === skin ? MAT.vinyl : clothMat, 0, -shin / 2, 0, legR * 0.95, shin * 0.58, legR * 0.95));
    const foot = J(0, -shin, 0);
    kn.add(foot);
    foot.add(P(RBOX, armor ? METAL : shoe, armor ? MAT.metal : MAT.vinyl, 0, -0.0, legR * 0.7, legR * 1.15, 0.032, legR * 2.0));
    legs.push({ s, hip, kn, foot });
  }
  const grab = J(0, 0, 0); // updated in pose: between the hands
  body.add(grab);
  return { kind: 'human', root, body, hips, spine, neck, head, arms, legs, face, grab, top: grab, geom: { hipY, torsoH, upper, fore, thigh, shin, headR, tw, td }, skin, mainCol: top };
}

function hairFor(head, r, style, hair, L) {
  if (!hair || !style || style === 'bald') return;
  const m = MAT.vinyl;
  switch (style) {
    case 'short': head.add(P(SPH, hair, m, 0, r * 0.25, -r * 0.08, r * 1.04, r * 0.82, r * 1.02)); head.add(P(SPH, hair, m, 0, r * 0.62, r * 0.42, r * 0.62, r * 0.32, r * 0.5, -0.4, 0, 0)); break;
    case 'buzz': head.add(P(SPH, hair, m, 0, r * 0.18, -r * 0.05, r * 1.015, r * 0.86, r * 1.0)); break;
    case 'messy': head.add(P(SPH, hair, m, 0, r * 0.3, -r * 0.06, r * 1.06, r * 0.8, r * 1.04)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; head.add(P(SPHL, hair, m, Math.cos(a) * r * 0.6, r * 0.78, Math.sin(a) * r * 0.55, r * 0.3)); } break;
    case 'curl': for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; head.add(P(SPH, hair, m, Math.cos(a) * r * 0.55, r * 0.62 + Math.sin(i) * r * 0.05, Math.sin(a) * r * 0.5 - r * 0.1, r * 0.36)); } break;
    case 'bun': head.add(P(SPH, hair, m, 0, r * 0.25, -r * 0.08, r * 1.05, r * 0.85, r * 1.03)); head.add(P(SPH, hair, m, 0, r * 0.98, -r * 0.35, r * 0.42)); break;
    case 'ponytail': head.add(P(SPH, hair, m, 0, r * 0.25, -r * 0.08, r * 1.05, r * 0.85, r * 1.03)); head.add(P(SPH, hair, m, 0, -r * 0.15, -r * 1.05, r * 0.28, r * 0.6, r * 0.3, 0.4, 0, 0)); break;
    case 'long': head.add(P(SPH, hair, m, 0, r * 0.2, -r * 0.1, r * 1.08, r * 0.9, r * 1.06)); head.add(P(SOFT, hair, m, 0, -r * 0.55, -r * 0.55, r * 0.95, r * 0.75, r * 0.45)); break;
    case 'topknot': head.add(P(SPH, hair, m, 0, r * 0.22, -r * 0.08, r * 1.03, r * 0.84, r * 1.02)); head.add(P(SPH, hair, m, 0, r * 1.02, -r * 0.05, r * 0.25, r * 0.18, r * 0.42)); break;
    case 'gray': head.add(P(SPH, hair, m, 0, r * 0.32, -r * 0.12, r * 1.06, r * 0.75, r * 1.04)); break;
  }
}
function gearHead(head, r, gear, L, skin) {
  const acc = lin(L.accent || '#d62f3a');
  if (gear.has('beard')) head.add(P(SPH, lin(L.hair || '#3a2416'), MAT.vinyl, 0, -r * 0.62, r * 0.42, r * 0.72, r * 0.5, r * 0.6));
  if (gear.has('braids')) for (const s of [-1, 1]) head.add(P(SPH, lin(L.hair || '#d89a3a'), MAT.vinyl, s * r * 0.3, -r * 1.05, r * 0.55, r * 0.14, r * 0.32, r * 0.14));
  if (gear.has('glasses')) for (const s of [-1, 1]) head.add(P(THIN, lin('#2b2433'), MAT.metal, s * r * 0.36, r * 0.08, r * 0.97, r * 0.26, r * 0.26, r * 0.26, Math.PI / 2, 0, 0));
  if (gear.has('headband')) head.add(P(RING, acc, MAT.cloth, 0, r * 0.42, 0, r * 1.0, r * 1.2, r * 1.0, 0.15, 0, 0));
  if (gear.has('cap')) { head.add(P(SPH, acc, MAT.cloth, 0, r * 0.35, 0, r * 1.06, r * 0.72, r * 1.06)); head.add(P(CYL, acc, MAT.cloth, 0, r * 0.38, (L.capBack ? -1 : 1) * r * 0.95, r * 0.6, r * 0.06, r * 0.45)); }
  if (gear.has('vikinghelm')) {
    head.add(P(SPH, METAL, MAT.metal, 0, r * 0.32, 0, r * 1.08, r * 0.82, r * 1.08));
    head.add(P(RBOX, METAL, MAT.metal, 0, r * 0.05, r * 1.02, r * 0.07, r * 0.32, r * 0.06));
    for (const s of [-1, 1]) { const h = J(s * r * 0.95, r * 0.45, 0); h.r[2] = -s * 0.9; h.add(P(CONE, lin('#f4ead2'), MAT.vinyl, 0, r * 0.32, 0, r * 0.2, r * 0.7, r * 0.2)); head.add(h); }
  }
  if (gear.has('knighthelm')) {
    head.add(P(SPH, METAL, MAT.metal, 0, r * 0.06, 0, r * 1.14, r * 1.16, r * 1.14));
    head.add(P(RBOX, lin('#22252e'), MAT.vinyl, 0, r * 0.1, r * 1.04, r * 0.72, r * 0.2, r * 0.12));
    head.add(P(SPH, acc, MAT.cloth, 0, r * 1.25, -r * 0.2, r * 0.25, r * 0.55, r * 0.6, -0.4, 0, 0));
  }
  if (gear.has('ninjamask')) {
    head.add(P(SPH, lin('#1c1d26'), MAT.cloth, 0, r * 0.05, -r * 0.02, r * 1.06, r * 1.06, r * 1.04));
    head.add(P(RBOX, skin, MAT.vinyl, 0, r * 0.1, r * 0.98, r * 0.74, r * 0.22, r * 0.08));
    head.add(P(RING, acc, MAT.cloth, 0, r * 0.4, 0, r * 1.06, r * 1.3, r * 1.06, 0.12, 0, 0));
    head.add(P(SPH, acc, MAT.cloth, 0, r * 0.45, -r * 1.15, r * 0.12, r * 0.12, r * 0.4, 0.6, 0, 0));
  }
  if (gear.has('gladhelm')) {
    const bronze = lin('#d39a3c');
    head.add(P(SPH, bronze, MAT.metal, 0, r * 0.25, 0, r * 1.1, r * 0.9, r * 1.1));
    head.add(P(CYL, bronze, MAT.metal, 0, r * 0.12, 0, r * 1.28, r * 0.05, r * 1.28));
    for (let i = 0; i < 7; i++) head.add(P(SPH, acc, MAT.cloth, 0, r * (1.05 + Math.sin((i / 6) * Math.PI) * 0.22), r * (0.6 - i * 0.2), r * 0.13, r * 0.2, r * 0.16));
  }
  if (gear.has('footballhelm')) {
    const hc = lin(L.helm || L.accent || '#d62f3a'), cage = lin('#eef0f6');
    head.add(P(SPH, hc, MAT.metal, 0, r * 0.28, -r * 0.22, r * 1.18, r * 1.06, r * 1.08));
    head.add(P(RBOX, WHITE, MAT.unlit, 0, r * 1.2, -r * 0.2, r * 0.14, r * 0.12, r * 0.9));
    for (const y of [-0.2, -0.5]) head.add(P(THIN, cage, MAT.metal, 0, r * y, r * 0.15, r * 0.98, r * 0.6, r * 0.98));
    head.add(P(RBOX, cage, MAT.metal, 0, -r * 0.35, r * 1.12, r * 0.05, r * 0.2, r * 0.05));
    for (const sd of [-1, 1]) head.add(P(SPH, hc, MAT.metal, sd * r * 1.0, -r * 0.2, r * 0.25, r * 0.16, r * 0.38, r * 0.3));
  }
  if (gear.has('firehelm')) {
    const y = lin('#ffcc1a');
    head.add(P(SPH, y, MAT.vinyl, 0, r * 0.35, 0, r * 1.1, r * 0.82, r * 1.12));
    head.add(P(CYL, y, MAT.vinyl, 0, r * 0.22, -r * 0.15, r * 1.32, r * 0.05, r * 1.42));
    head.add(P(RBOX, lin('#1d4fae'), MAT.vinyl, 0, r * 0.72, r * 0.95, r * 0.3, r * 0.26, r * 0.06));
  }
}

// ------------------------------------------------------------------ quadrupeds
function quad(e, L) {
  const body = lin(L.body), belly = lin(L.belly || L.body), dark = lin(L.dark || L.body);
  const nose = lin(L.nose || '#2a1d22');
  const kind = L.head;
  const ex = new Set(L.extras || []);
  const legLen = L.legLen ?? 0.42;          // fraction of total height
  // toy proportions: chunkier bodies, bigger heads, thicker legs than the raw anatomy
  const bl = (L.bodyL ?? 1.3) * 0.8;          // body length / height
  const bwid = (L.bodyW ?? 0.34) * 1.15;      // half width / height
  const bh = (L.bodyH ?? 0.25) * 1.2;         // half height of torso / height
  const by = legLen + bh * 0.85;             // torso centre height
  const headR = (L.headR ?? 0.2) * 1.28;

  const root = new Node(), bodyN = new Node();
  root.add(bodyN);
  const torso = J(0, by, 0);
  bodyN.add(torso);
  const torsoMat = ex.has('fur') ? MAT.cloth : MAT.vinyl;
  torso.add(P(SPH, body, torsoMat, 0, 0, 0, bwid, bh, bl / 2));
  torso.add(P(SPH, belly, torsoMat, 0, -bh * 0.32, bl * 0.04, bwid * 0.86, bh * 0.72, bl * 0.42));
  if (ex.has('hump')) torso.add(P(SPH, body, torsoMat, 0, bh * 0.7, bl * 0.28, bwid * 0.7, bh * 0.5, bl * 0.22));
  if (ex.has('badgerback')) torso.add(P(SPH, lin(L.back || '#e9e7e2'), MAT.cloth, 0, bh * 0.55, 0, bwid * 0.75, bh * 0.5, bl * 0.47));
  if (ex.has('stripes') || ex.has('tigerstripes')) {
    const n = ex.has('tigerstripes') ? 6 : 4;
    for (let i = 0; i < n; i++) { const z = -bl * 0.38 + (i / (n - 1)) * bl * 0.66; torso.add(P(THIN, dark, MAT.vinyl, 0, bh * 0.1, z, bwid * 1.0, bh * 1.04, bh * 0.4, Math.PI / 2, 0, 0)); }
  }
  if (ex.has('scutes')) for (let i = 0; i < 7; i++) torso.add(P(RBOX, dark, MAT.vinyl, 0, bh * 0.95, -bl * 0.4 + i * bl * 0.13, bwid * 0.5, bh * 0.15, bl * 0.05));
  if (ex.has('spots')) {
    // golden-angle scatter over the upper body: deterministic, even coverage
    const ns = ex.has('dense') ? 40 : 26, rs = ex.has('dense') ? 0.72 : 1;
    for (let i = 0; i < ns; i++) {
      const v = 0.08 + (i / ns) * 0.84, a = i * 2.39996;
      const z = (v * 2 - 1) * bl * 0.44, ring = Math.sqrt(Math.max(0, 1 - (z / (bl / 2)) ** 2));
      const ang = Math.PI * (0.12 + 0.76 * ((Math.sin(a) + 1) / 2));
      const x = Math.cos(ang) * bwid * ring * 1.0, y = Math.sin(ang) * bh * ring * 1.0;
      const r = rs * bh * (0.11 + 0.05 * ((i * 7) % 3) / 2);
      torso.add(P(SPHL, dark, MAT.vinyl, x, y, z, r, r, r * 0.5, 0, 0, 0));
      if (ex.has('rosettes')) torso.add(P(SPHL, ex.has('dense') ? body : shade(body, 0.82), MAT.vinyl, x * 1.03, y * 1.03, z, r * 0.55, r * 0.55, r * 0.5, 0, 0, 0));
    }
  }
  if (ex.has('panda')) torso.add(P(SPH, dark, MAT.cloth, 0, 0.0, bl * 0.12, bwid * 1.04, bh * 1.04, bl * 0.16));
  if (ex.has('woolly')) for (const s of [-1, 0, 1]) torso.add(P(SPH, dark, MAT.cloth, s * bwid * 0.55, -bh * 0.62, s * bl * 0.05, bwid * 0.55, bh * 0.5, bl * 0.42));
  if (ex.has('ruff')) torso.add(P(SPH, belly, MAT.cloth, 0, -bh * 0.12, bl * 0.4, bwid * 0.66, bh * 0.58, bl * 0.12));
  if (ex.has('saddle')) torso.add(P(SOFT, lin(L.accent || '#c0392b'), MAT.cloth, 0, bh * 0.85, 0, bwid * 1.05, bh * 0.25, bl * 0.18));
  // legs
  const legs = [];
  const lx = bwid * (L.legSpread ?? 0.62), lz = bl * 0.33;
  const legR = (L.legR ?? 0.075) * 1.35;
  const hoof = ex.has('hooves') ? lin('#2a2220') : shade(dark, 0.9);
  const legCol = L.legCol ? lin(L.legCol) : body;
  for (const [s, f] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const hip = J(s * lx, -bh * 0.45, f * lz);
    torso.add(hip);
    const up = legLen * 0.5 + bh * 0.1, dn = legLen * 0.52;
    hip.add(P(SPH, legCol, torsoMat, 0, -up * 0.42, 0, legR * (f < 0 ? 1.45 : 1.25), up * 0.62, legR * (f < 0 ? 1.6 : 1.3)));
    const kn = J(0, -up, 0);
    hip.add(kn);
    kn.add(P(SPH, ex.has('socks') ? belly : legCol, torsoMat, 0, -dn * 0.45, 0, legR * 0.95, dn * 0.58, legR * 0.95));
    const foot = J(0, -dn * 0.92, 0);
    kn.add(foot);
    foot.add(P(SPH, hoof, MAT.vinyl, 0, -0.005, legR * 0.25, legR * 1.15, legR * 0.6, legR * 1.4));
    if (ex.has('feathering')) foot.add(P(SPH, lin('#f1ebe0'), MAT.cloth, 0, legR * 0.7, 0, legR * 1.3, legR * 0.8, legR * 1.3));
    legs.push({ s, f, hip, kn, foot });
  }
  // neck + head
  const neckLen = L.neck ?? 0.12;
  const neck = J(0, bh * 0.35, bl * 0.44);
  torso.add(neck);
  neck.r[0] = -(L.neckTilt ?? 0.6);
  neck.add(P(SPH, body, torsoMat, 0, neckLen * 0.5, 0, bwid * 0.5, neckLen * 0.7 + 0.04, bwid * 0.5));
  const head = J(0, neckLen + headR * 0.4, headR * 0.15);
  neck.add(head);
  const headHolder = J(0, 0, 0);
  head.add(headHolder);
  headHolder.r[0] = (L.neckTilt ?? 0.6);
  const H = headHolder;
  const hr = headR;
  let face, grab = J(0, -hr * 0.3, hr * 1.2), snoutZ = hr * 0.9, grabAdded = false;
  const headShape = { cat: [1, 0.92, 0.95], dog: [0.92, 0.9, 1.0], wolf: [0.9, 0.86, 1.05], bear: [1.05, 0.95, 1.0], horse: [0.68, 0.75, 1.0], deer: [0.72, 0.78, 1.0], bull: [1.05, 0.9, 1.0], elephant: [1.0, 1.05, 1.0], hippo: [1.1, 0.85, 1.0], rhino: [0.85, 0.8, 1.05], croc: [0.8, 0.5, 1.1], capy: [0.85, 0.85, 1.05], badger: [0.85, 0.75, 1.0] }[kind] || [1, 1, 1];
  H.add(P(SPH, body, torsoMat, 0, 0, 0, hr * headShape[0], hr * headShape[1], hr * headShape[2]));
  const muzzleCol = L.muzzle ? lin(L.muzzle) : belly;
  switch (kind) {
    case 'cat': {
      H.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.3, hr * 0.72, hr * 0.48, hr * 0.32, hr * 0.32));
      H.add(P(SPH, lin(L.nose || '#ff8fa3'), MAT.vinyl, 0, -hr * 0.12, hr * 0.98, hr * 0.12, hr * 0.08, hr * 0.06));
      for (const s of [-1, 1]) {
        const ear = J(s * hr * 0.55, hr * 0.62, 0);
        ear.r[2] = -s * 0.25;
        ear.add(P(CONE, body, MAT.vinyl, 0, hr * 0.18, 0, hr * (L.earR ?? 0.3), hr * 0.42, hr * 0.18));
        H.add(ear);
      }
      if (ex.has('mane')) { H.add(P(SPH, lin(L.mane), MAT.cloth, 0, hr * 0.05, -hr * 0.3, hr * 1.55, hr * 1.5, hr * 0.9)); }
      if (ex.has('tears')) for (const s of [-1, 1]) H.add(P(SPH, dark, MAT.vinyl, s * hr * 0.27, -hr * 0.08, hr * 0.9, hr * 0.045, hr * 0.22, hr * 0.04, 0, 0, s * 0.18));
      if (ex.has('whiskers')) for (const s of [-1, 1]) for (const k of [-1, 1]) H.add(P(CYL, WHITE, MAT.unlit, s * hr * 0.6, -hr * 0.28 + k * hr * 0.06, hr * 0.8, hr * 0.008, hr * 0.5, hr * 0.008, 0, 0, s * (Math.PI / 2 + k * 0.15)));
      face = makeFace(H, { r: hr, y: 0.18, sp: 0.38, size: 0.26, skin: body, noBrow: true, noMouth: true, eye: lin(L.eye || '#3bbf6a') });
      break;
    }
    case 'dog': case 'wolf': {
      const long = kind === 'wolf' ? 1.25 : 1;
      H.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.28, hr * 0.78 * long, hr * 0.42, hr * 0.32, hr * 0.5 * long));
      H.add(P(SPH, nose, MAT.eye, 0, -hr * 0.16, hr * (1.1 + (long - 1) * 1.2), hr * 0.15, hr * 0.11, hr * 0.1));
      snoutZ = hr * 1.1 * long;
      for (const s of [-1, 1]) {
        const ear = J(s * hr * 0.55, hr * 0.58, -hr * 0.05);
        if (L.ears === 'floppy') { ear.r[2] = -s * 2.6; ear.add(P(SPH, dark, MAT.vinyl, 0, hr * 0.3, 0, hr * 0.22, hr * 0.42, hr * 0.12)); }
        else { ear.r[2] = -s * (L.ears === 'big' ? 0.55 : 0.2); ear.add(P(CONE, body, MAT.vinyl, 0, hr * 0.22, 0, hr * (L.ears === 'big' ? 0.38 : 0.26), hr * (L.ears === 'big' ? 0.7 : 0.48), hr * 0.14)); }
        H.add(ear);
      }
      face = makeFace(H, { r: hr, y: 0.2, sp: 0.38, size: L.ears === 'big' ? 0.32 : 0.24, skin: body, noMouth: true, brow: dark, eye: lin(L.eye || '#3a2418') });
      grab = J(0, -hr * 0.4, snoutZ * 0.95);
      break;
    }
    case 'bear': {
      H.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.28, hr * 0.75, hr * 0.45, hr * 0.36, hr * 0.42));
      H.add(P(SPH, nose, MAT.eye, 0, -hr * 0.1, hr * 1.1, hr * 0.17, hr * 0.12, hr * 0.1));
      for (const s of [-1, 1]) H.add(P(SPH, ex.has('panda') ? dark : body, MAT.vinyl, s * hr * 0.65, hr * 0.62, -hr * 0.05, hr * 0.24, hr * 0.24, hr * 0.14));
      if (ex.has('panda')) for (const s of [-1, 1]) H.add(P(SPH, dark, MAT.vinyl, s * hr * 0.37, hr * 0.14, hr * 0.84, hr * 0.2, hr * 0.27, hr * 0.12, 0, s * 0.35, -s * 0.5));
      face = makeFace(H, { r: hr, y: 0.2, sp: 0.36, size: ex.has('panda') ? 0.24 : 0.2, skin: body, noMouth: true, noBrow: ex.has('panda'), brow: dark });
      grab = J(0, -hr * 0.45, hr * 1.05);
      break;
    }
    case 'horse': {
      const snout = J(0, -hr * 0.35, hr * 0.55);
      snout.r[0] = 0.5;
      snout.add(P(SPH, body, torsoMat, 0, 0, hr * 0.4, hr * 0.55, hr * 0.55, hr * 0.95));
      snout.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.05, hr * 1.2, hr * 0.5, hr * 0.48, hr * 0.32));
      H.add(snout);
      for (const s of [-1, 1]) { const ear = J(s * hr * 0.35, hr * 0.72, -hr * 0.1); ear.r[2] = -s * 0.15; ear.add(P(CONE, body, MAT.vinyl, 0, hr * 0.2, 0, hr * 0.16, hr * 0.42, hr * 0.12)); H.add(ear); }
      if (L.mane) { const mane = lin(L.mane); for (let i = 0; i < 5; i++) neck.add(P(SPH, mane, MAT.cloth, 0, neckLen * (0.1 + i * 0.22), -bwid * 0.42, bwid * 0.16, neckLen * 0.18, bwid * 0.22)); H.add(P(SPH, mane, MAT.cloth, 0, hr * 0.78, hr * 0.25, hr * 0.2, hr * 0.2, hr * 0.32)); }
      face = makeFace(H, { r: hr * 0.72, y: 0.32, sp: 0.62, size: 0.24, wrap: 2.2, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.85, hr * 1.35);
      break;
    }
    case 'deer': {
      // a short snout, ears out to the sides, branching antlers
      const snout = J(0, -hr * 0.32, hr * 0.5);
      snout.r[0] = 0.4;
      snout.add(P(SPH, body, torsoMat, 0, 0, hr * 0.3, hr * 0.5, hr * 0.5, hr * 0.75));
      snout.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.05, hr * 0.92, hr * 0.44, hr * 0.42, hr * 0.3));
      snout.add(P(SPH, nose, MAT.eye, 0, hr * 0.12, hr * 1.12, hr * 0.17, hr * 0.12, hr * 0.1));
      H.add(snout);
      for (const s of [-1, 1]) { const ear = J(s * hr * 0.55, hr * 0.3, -hr * 0.15); ear.r[2] = -s * 1.15; ear.add(P(CONE, body, MAT.vinyl, 0, hr * 0.2, 0, hr * 0.16, hr * 0.45, hr * 0.1)); H.add(ear); }
      const ant = lin(L.antler || '#dcc7a0'), len = hr * 1.25, rad = hr * 0.07;
      const seg = (parent, x, y, z, rx, rz, l, r) => { const j = J(x, y, z); j.r[0] = rx; j.r[2] = rz; j.add(P(CYL, ant, MAT.vinyl, 0, l / 2, 0, r, l, r)); parent.add(j); return j; };
      for (const s of [-1, 1]) {
        const beam = seg(H, s * hr * 0.3, hr * 0.68, -hr * 0.12, -0.45, -s * 0.5, len, rad);
        const top = seg(beam, 0, len * 0.98, 0, 0.75, -s * 0.15, len * 0.75, rad * 0.85);
        seg(beam, 0, len * 0.15, 0, 1.45, 0, len * 0.45, rad * 0.8); // brow tine, forward over the face
        seg(beam, 0, len * 0.6, 0, 1.05, s * 0.2, len * 0.42, rad * 0.75);
        seg(top, 0, len * 0.4, 0, 0.9, -s * 0.35, len * 0.32, rad * 0.7);
        seg(top, 0, len * 0.72, 0, -0.6, s * 0.3, len * 0.3, rad * 0.65);
      }
      face = makeFace(H, { r: hr * 0.8, y: 0.3, sp: 0.55, size: 0.26, wrap: 2, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.75, hr * 1.2);
      break;
    }
    case 'bull': {
      H.add(P(SPH, muzzleCol, MAT.vinyl, 0, -hr * 0.4, hr * 0.7, hr * 0.62, hr * 0.42, hr * 0.42));
      for (const s of [-1, 1]) H.add(P(SPH, nose, MAT.eye, s * hr * 0.2, -hr * 0.4, hr * 1.08, hr * 0.07));
      H.add(P(RING, GOLDC, MAT.metal, 0, -hr * 0.62, hr * 1.06, hr * 0.14, hr * 0.14, hr * 0.14, Math.PI / 2, 0, 0));
      for (const s of [-1, 1]) {
        const horn = J(s * hr * 0.85, hr * 0.45, 0);
        horn.r[2] = -s * 1.2;
        horn.add(P(CONE, lin('#efe4c8'), MAT.vinyl, 0, hr * 0.35, 0, hr * 0.15, hr * 0.7, hr * 0.15));
        H.add(horn);
        H.add(P(SPH, body, MAT.vinyl, s * hr * 0.95, hr * 0.1, -hr * 0.1, hr * 0.28, hr * 0.14, hr * 0.12));
      }
      face = makeFace(H, { r: hr, y: 0.18, sp: 0.45, size: 0.2, skin: body, noMouth: true, brow: shade(body, 0.6) });
      grab = J(0, -hr * 0.6, hr * 1.05);
      break;
    }
    case 'elephant': {
      const wool = ex.has('woolly'); // the mammoth: small furry ears, a domed head, long curved tusks
      for (const s of [-1, 1]) H.add(P(SPH, shade(body, 0.95), torsoMat, s * hr * (wool ? 0.85 : 1.05), hr * (wool ? 0.15 : 0.05), -hr * 0.2, hr * 0.12, hr * (wool ? 0.42 : 1.05), hr * (wool ? 0.36 : 0.85), 0, s * 0.35, 0));
      if (wool) H.add(P(SPH, body, torsoMat, 0, hr * 0.7, -hr * 0.25, hr * 0.55, hr * 0.5, hr * 0.6, -0.5, 0, 0));
      const trunk = [];
      let parent = H;
      let tr = hr * 0.36;
      for (let i = 0; i < 5; i++) {
        const seg = J(0, i === 0 ? -hr * 0.25 : -hr * 0.32, i === 0 ? hr * 0.82 : 0);
        seg.add(P(SPH, body, torsoMat, 0, -hr * 0.16, 0, tr, hr * 0.24, tr));
        parent.add(seg); parent = seg; trunk.push(seg); tr *= 0.84;
      }
      const ivory = lin('#f6efdc');
      if (!wool) for (const s of [-1, 1]) H.add(P(CONE, ivory, MAT.vinyl, s * hr * 0.42, -hr * 0.55, hr * 0.72, hr * 0.09, hr * 0.55, hr * 0.09, 2.5, 0, -s * 0.2));
      else for (const s of [-1, 1]) {
        // a tusk in three segments, sweeping down, out, then up and in
        let j = J(s * hr * 0.38, -hr * 0.5, hr * 0.72), r = hr * 0.17;
        H.add(j);
        [[2.0, s * 0.3], [-0.85, 0], [-0.95, -s * 0.2], [-0.7, -s * 0.3]].forEach(([rx, rz], i) => {
          const k = J(0, i ? hr * 0.5 : 0, 0); k.r[0] = rx; k.r[2] = rz;
          k.add(P(TAPER, ivory, MAT.vinyl, 0, hr * 0.26, 0, r, hr * 0.58, r), P(SPH, ivory, MAT.vinyl, 0, 0, 0, r));
          j.add(k); j = k; r *= 0.8;
        });
      }
      face = makeFace(H, { r: hr, y: 0.25, sp: 0.42, size: 0.15, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.3, 0); parent.add(grab); grabAdded = true;
      L._trunk = trunk;
      break;
    }
    case 'hippo': {
      H.add(P(RBOX, body, MAT.vinyl, 0, -hr * 0.25, hr * 0.7, hr * 0.9, hr * 0.55, hr * 0.62));
      H.add(P(RBOX, belly, MAT.vinyl, 0, -hr * 0.55, hr * 0.75, hr * 0.82, hr * 0.22, hr * 0.58));
      for (const s of [-1, 1]) { H.add(P(SPH, dark, MAT.eye, s * hr * 0.4, hr * 0.2, hr * 1.25, hr * 0.08)); H.add(P(SPH, body, MAT.vinyl, s * hr * 0.55, hr * 0.75, -hr * 0.15, hr * 0.15, hr * 0.12, hr * 0.1)); H.add(P(CONE, TEETH, MAT.vinyl, s * hr * 0.55, -hr * 0.45, hr * 1.25, hr * 0.07, hr * 0.18, hr * 0.07)); }
      face = makeFace(H, { r: hr, y: 0.55, sp: 0.42, size: 0.2, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.4, hr * 1.3);
      break;
    }
    case 'rhino': {
      H.add(P(SPH, body, MAT.vinyl, 0, -hr * 0.25, hr * 0.75, hr * 0.62, hr * 0.5, hr * 0.7));
      H.add(P(CONE, lin('#e8e0cf'), MAT.vinyl, 0, hr * 0.35, hr * 1.25, hr * 0.2, hr * 0.85, hr * 0.2, 0.35, 0, 0));
      H.add(P(CONE, lin('#e8e0cf'), MAT.vinyl, 0, hr * 0.2, hr * 0.62, hr * 0.13, hr * 0.42, hr * 0.13, 0.2, 0, 0));
      for (const s of [-1, 1]) { const ear = J(s * hr * 0.5, hr * 0.62, -hr * 0.3); ear.r[2] = -s * 0.3; ear.add(P(CONE, body, MAT.vinyl, 0, hr * 0.2, 0, hr * 0.17, hr * 0.42, hr * 0.12)); H.add(ear); }
      face = makeFace(H, { r: hr, y: 0.15, sp: 0.55, size: 0.15, wrap: 1.8, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.5, hr * 1.4);
      break;
    }
    case 'croc': {
      const jaw = J(0, -hr * 0.1, hr * 0.5);
      jaw.add(P(SPH, body, MAT.vinyl, 0, 0, hr * 1.1, hr * 0.55, hr * 0.26, hr * 1.3));
      jaw.add(P(SPH, belly, MAT.vinyl, 0, -hr * 0.12, hr * 1.05, hr * 0.5, hr * 0.14, hr * 1.2));
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) jaw.add(P(CONE, TEETH, MAT.vinyl, s * hr * 0.48, -hr * 0.18, hr * (0.4 + i * 0.3), hr * 0.05, hr * 0.12, hr * 0.05, Math.PI, 0, 0));
      for (const s of [-1, 1]) jaw.add(P(SPH, nose, MAT.eye, s * hr * 0.15, hr * 0.2, hr * 2.25, hr * 0.06));
      H.add(jaw);
      for (const s of [-1, 1]) H.add(P(SPH, body, MAT.vinyl, s * hr * 0.35, hr * 0.38, hr * 0.1, hr * 0.28));
      face = makeFace(H, { r: hr * 0.55, y: 0.15, sp: 0.0, size: 0.42, skin: body, noMouth: true, noBrow: true, eye: lin('#c9a227') });
      for (const ee of face.eyes) { ee.g.p[0] = ee.s * hr * 0.35; ee.g.p[1] = hr * 0.48; ee.g.p[2] = hr * 0.25; }
      grab = J(0, -hr * 0.1, hr * 2.2);
      break;
    }
    case 'capy': {
      H.add(P(RBOX, body, MAT.cloth, 0, -hr * 0.05, hr * 0.45, hr * 0.7, hr * 0.72, hr * 0.85));
      H.add(P(SPH, nose, MAT.eye, 0, hr * 0.05, hr * 1.28, hr * 0.2, hr * 0.12, hr * 0.06));
      for (const s of [-1, 1]) H.add(P(SPH, dark, MAT.vinyl, s * hr * 0.55, hr * 0.62, -hr * 0.1, hr * 0.14, hr * 0.12, hr * 0.1));
      face = makeFace(H, { r: hr * 0.9, y: 0.35, sp: 0.55, size: 0.18, wrap: 1.5, skin: body, noMouth: true, brow: dark });
      grab = J(0, -hr * 0.45, hr * 1.25);
      break;
    }
    case 'badger': {
      H.add(P(SPH, body, MAT.cloth, 0, -hr * 0.15, hr * 0.65, hr * 0.45, hr * 0.38, hr * 0.6));
      H.add(P(SPH, lin('#f2f0ea'), MAT.cloth, 0, hr * 0.55, -hr * 0.05, hr * 0.62, hr * 0.32, hr * 1.0));
      H.add(P(SPH, nose, MAT.eye, 0, -hr * 0.05, hr * 1.22, hr * 0.13));
      face = makeFace(H, { r: hr, y: 0.2, sp: 0.42, size: 0.2, skin: body, noMouth: true, brow: lin('#f2f0ea') });
      grab = J(0, -hr * 0.35, hr * 1.15);
      break;
    }
  }
  if (!grabAdded) H.add(grab);
  if (ex.has('collar') || ex.has('bells')) neck.add(P(RING, lin(L.accent || '#e63946'), MAT.vinyl, 0, neckLen * 0.6, 0, bwid * 0.56, bwid * 0.6, bwid * 0.56));
  // sleigh bells on the collar
  if (ex.has('bells')) for (const a of [-0.9, -0.3, 0.3, 0.9]) neck.add(P(SPH, GOLDC, MAT.metal, Math.sin(a) * bwid * 0.62, neckLen * 0.6 - bwid * 0.06, Math.cos(a) * bwid * 0.62, bwid * 0.13));
  // tail
  const tail = [];
  if (L.tail && L.tail !== 'none') {
    let parent = J(0, bh * 0.25, -bl * 0.48);
    torso.add(parent);
    const n = L.tail === 'croc' ? 5 : L.tail === 'stub' ? 1 : 4;
    const len = L.tail === 'croc' ? bl * 0.24 : L.tail === 'stub' ? 0.05 : 0.09;
    let r = L.tail === 'croc' ? bwid * 0.75 : L.tail === 'bushy' ? 0.07 : L.tail === 'horse' ? 0.06 : 0.028;
    for (let i = 0; i < n; i++) {
      const seg = J(0, 0, i === 0 ? 0 : -len);
      seg.add(P(SPH, i === n - 1 && L.tail === 'tuft' ? shade(dark, 0.8) : L.tail === 'horse' ? lin(L.mane || L.dark) : body, L.tail === 'bushy' || L.tail === 'horse' ? MAT.cloth : MAT.vinyl, 0, 0, -len * 0.5, r, r, len * 0.62));
      parent.add(seg); parent = seg; tail.push(seg);
      if (L.tail === 'croc' || L.tail === 'thin' || L.tail === 'tuft') r *= 0.8;
      if (L.tail === 'bushy') r *= 1.05;
    }
    if (L.tail === 'tuft') parent.add(P(SPH, shade(dark, 0.8), MAT.cloth, 0, 0, -len * 1.05, r * 2.4));
  }
  return { kind: 'quad', sub: kind, root, body: bodyN, torso, legs, neck, head, H, face, grab, top: J(0, bh * 1.0, 0), tail, trunk: L._trunk || null, hh: headHolder, geom: { by, bh, bl, legLen, neckTilt: L.neckTilt ?? 0.6 }, mainCol: body, attachTop: torso };
}

// ------------------------------------------------------------------ apes (gorilla, chimp)
function ape(e, L) {
  const fur = lin(L.fur), face = lin(L.face), back = L.back ? lin(L.back) : fur;
  const big = L.species === 'gorilla';
  const root = new Node(), body = new Node();
  root.add(body);
  const hipY = 0.34;
  const hips = J(0, hipY, 0);
  body.add(hips);
  hips.add(P(SPH, fur, MAT.cloth, 0, 0, 0, 0.17, 0.11, 0.14));
  const spine = J(0, 0.02, 0);
  hips.add(spine);
  const tw = big ? 0.24 : 0.18;
  spine.add(P(SPH, fur, MAT.cloth, 0, 0.2, 0, tw, 0.25, tw * 0.75));
  spine.add(P(SPH, back, MAT.cloth, 0, 0.24, -0.06, tw * 0.9, 0.2, tw * 0.6));
  spine.add(P(SPH, shade(face, 0.9), MAT.vinyl, 0, 0.22, tw * 0.55, tw * 0.7, 0.17, tw * 0.25));
  const neck = J(0, 0.42, 0.05);
  spine.add(neck);
  const head = J(0, 0.1, 0.06);
  neck.add(head);
  const hr = big ? 0.14 : 0.13;
  head.add(P(SPH, fur, MAT.cloth, 0, 0, 0, hr, hr * (big ? 1.15 : 1), hr));
  if (big) head.add(P(SPH, fur, MAT.cloth, 0, hr * 0.7, -hr * 0.2, hr * 0.6, hr * 0.5, hr * 0.7));
  head.add(P(SPH, face, MAT.vinyl, 0, -hr * 0.1, hr * 0.55, hr * 0.78, hr * 0.75, hr * 0.55));
  head.add(P(SPH, shade(face, 0.85), MAT.vinyl, 0, -hr * 0.42, hr * 0.78, hr * 0.5, hr * 0.32, hr * 0.38));
  head.add(P(RBOX, shade(fur, 0.8), MAT.vinyl, 0, hr * 0.32, hr * 0.78, hr * 0.7, hr * 0.12, hr * 0.18));
  if (!big) for (const s of [-1, 1]) head.add(P(SPH, face, MAT.vinyl, s * hr * 0.98, 0, 0, hr * 0.28, hr * 0.32, hr * 0.12));
  const fc = makeFace(head, { r: hr, y: 0.08, sp: 0.32, size: 0.2, skin: face, noBrow: true, my: -0.55 });
  const arms = [];
  const upper = 0.25, fore = 0.24, limbR = big ? 0.075 : 0.055;
  for (const s of [-1, 1]) {
    const sh = J(s * tw * 0.95, 0.36, 0);
    spine.add(sh);
    sh.add(P(SPH, fur, MAT.cloth, 0, -upper / 2, 0, limbR * 1.3, upper * 0.6, limbR * 1.3));
    const el = J(0, -upper, 0);
    sh.add(el);
    el.add(P(SPH, fur, MAT.cloth, 0, -fore / 2, 0, limbR * 1.1, fore * 0.58, limbR * 1.1));
    const hand = J(0, -fore, 0);
    el.add(hand);
    hand.add(P(SPH, face, MAT.vinyl, 0, -limbR * 0.4, 0, limbR * 1.2, limbR * 0.9, limbR * 1.3));
    arms.push({ s, sh, el, hand });
  }
  const legs = [];
  const thigh = 0.17, shin = 0.15;
  for (const s of [-1, 1]) {
    const hip = J(s * 0.1, -0.02, 0);
    hips.add(hip);
    hip.add(P(SPH, fur, MAT.cloth, 0, -thigh / 2, 0, limbR * 1.25, thigh * 0.6, limbR * 1.25));
    const kn = J(0, -thigh, 0);
    hip.add(kn);
    kn.add(P(SPH, fur, MAT.cloth, 0, -shin / 2, 0, limbR, shin * 0.6, limbR));
    const foot = J(0, -shin, 0);
    kn.add(foot);
    foot.add(P(RBOX, face, MAT.vinyl, 0, 0, limbR * 0.6, limbR * 1.2, 0.03, limbR * 2));
    legs.push({ s, hip, kn, foot });
  }
  const grab = J();
  body.add(grab);
  return { kind: 'ape', root, body, hips, spine, neck, head, arms, legs, face: fc, grab, top: grab, geom: { hipY, upper, fore, thigh, shin }, mainCol: fur, skin: face };
}

// ------------------------------------------------------------------ birds (chicken, goose, ostrich, cassowary, shoebill) and penguin
function bird(e, L) {
  const bodyC = lin(L.body), wing = lin(L.wing || L.body), beak = lin(L.beak), legC = lin(L.legs || L.beak);
  const cass = L.species === 'cassowary', ostrich = L.species === 'ostrich' || cass, shoe = L.species === 'shoebill', goose = L.species === 'goose' || ostrich || shoe, peng = L.species === 'penguin';
  const root = new Node(), body = new Node();
  root.add(body);
  const legLen = cass ? 0.36 : ostrich ? 0.44 : shoe ? 0.4 : peng ? 0.05 : goose ? 0.24 : 0.28;
  const torso = J(0, legLen + (ostrich ? 0.14 : peng ? 0.42 : shoe ? 0.2 : 0.24), 0);
  body.add(torso);
  if (peng) {
    torso.add(P(SPH, bodyC, MAT.vinyl, 0, 0, 0, 0.24, 0.42, 0.22));
    torso.add(P(SPH, lin(L.belly), MAT.vinyl, 0, -0.04, 0.07, 0.2, 0.36, 0.17));
  } else if (cass) {
    torso.add(P(SPH, bodyC, MAT.cloth, 0, 0, 0, 0.2, 0.2, 0.28, -0.12, 0, 0));
    // coarse, hair-like plumage hanging off the back and rump
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; torso.add(P(SPH, shade(bodyC, 1.25), MAT.cloth, Math.sin(a) * 0.17, -0.06, -0.12 - Math.cos(a) * 0.12, 0.07, 0.15, 0.08, 0.5, 0, a * 0.6)); }
  } else if (ostrich) {
    torso.add(P(SPH, bodyC, MAT.cloth, 0, 0, 0, 0.17, 0.15, 0.24, -0.1, 0, 0));
    torso.add(P(SPH, lin(L.tail || '#f7f4ee'), MAT.cloth, 0, 0.08, -0.22, 0.13, 0.11, 0.1, -0.7, 0, 0));
  } else {
    torso.add(P(SPH, bodyC, MAT.cloth, 0, 0, 0, goose ? 0.2 : 0.26, goose ? 0.17 : 0.24, goose ? 0.34 : 0.3, -0.15, 0, 0));
    torso.add(P(SPH, bodyC, MAT.cloth, 0, goose ? 0.06 : 0.12, goose ? -0.34 : -0.3, 0.12, 0.14, 0.12, -0.6, 0, 0));
    if (!goose) for (let i = 0; i < 3; i++) torso.add(P(SPH, shade(bodyC, 0.96), MAT.cloth, (i - 1) * 0.06, 0.24, -0.3, 0.05, 0.14, 0.05, -0.5, 0, (i - 1) * 0.3));
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = J(s * (ostrich ? 0.15 : peng ? 0.22 : goose ? 0.17 : 0.22), peng ? 0.1 : 0.03, peng ? 0 : -0.02);
    w.add(P(SPH, peng ? bodyC : wing, peng ? MAT.vinyl : MAT.cloth, s * 0.02, peng ? -0.16 : -0.02, peng ? 0 : -0.04, 0.05, peng ? 0.24 : ostrich ? 0.11 : 0.14, peng ? 0.1 : ostrich ? 0.17 : 0.22, peng ? 0 : -0.3, 0, 0));
    if (ostrich && !cass) w.add(P(SPH, lin(L.tail || '#f7f4ee'), MAT.cloth, s * 0.03, -0.02, -0.17, 0.04, 0.07, 0.08, -0.3, 0, 0));
    torso.add(w);
    wings.push({ s, w });
  }
  const neck = J(0, cass ? 0.12 : ostrich ? 0.08 : peng ? 0.32 : shoe ? 0.14 : goose ? 0.1 : 0.15, ostrich ? 0.19 : peng ? 0.02 : shoe ? 0.2 : goose ? 0.26 : 0.2);
  torso.add(neck);
  const neckLen = cass ? 0.2 : ostrich ? 0.3 : shoe ? 0.14 : goose ? 0.34 : peng ? 0.02 : 0.08;
  const neckC = L.neckCol ? lin(L.neckCol) : bodyC;
  const nr = cass ? 0.055 : ostrich ? 0.04 : shoe ? 0.085 : goose ? 0.065 : 0.1;
  if (!peng) neck.add(P(SPH, neckC, ostrich ? MAT.vinyl : MAT.cloth, 0, neckLen / 2, 0, nr, neckLen * 0.7 + 0.03, nr));
  if (cass) {
    const wat = lin(L.wattle);
    neck.add(P(SPH, wat, MAT.vinyl, 0, neckLen * 0.62, -nr * 0.55, nr * 0.75, neckLen * 0.28, nr * 0.6));
    for (const s of [-1, 1]) neck.add(P(SPH, wat, MAT.vinyl, s * nr * 0.38, neckLen * 0.42, nr * 0.85, nr * 0.32, neckLen * 0.3, nr * 0.32));
  }
  const head = J(0, neckLen + (peng ? 0.08 : 0.08), 0.02);
  neck.add(head);
  const hr = cass ? 0.08 : ostrich ? 0.085 : peng ? 0.16 : shoe ? 0.14 : goose ? 0.1 : 0.14;
  head.add(P(SPH, ostrich ? neckC : bodyC, peng || ostrich ? MAT.vinyl : MAT.cloth, 0, 0, 0, hr, hr, hr * 1.05));
  if (peng) { head.add(P(SPH, lin(L.belly), MAT.vinyl, 0, -hr * 0.2, hr * 0.5, hr * 0.7, hr * 0.55, hr * 0.55)); for (const s of [-1, 1]) head.add(P(SPH, lin(L.accent), MAT.vinyl, s * hr * 0.78, -hr * 0.1, hr * 0.2, hr * 0.22, hr * 0.32, hr * 0.2)); }
  if (cass) head.add(P(SPH, lin(L.casque), MAT.vinyl, 0, hr * 0.95, -hr * 0.1, hr * 0.32, hr * 0.8, hr * 0.78, -0.35, 0, 0));
  const bk = J(0, -hr * 0.05, hr * 0.88);
  if (shoe) {
    // the shoe: a broad, deep bill nearly as big as the head, ending in a dark hook; and a tuft at the back of the head
    bk.r[0] = 0.25;
    bk.add(P(SOFT, beak, MAT.vinyl, 0, -hr * 0.15, hr * 0.6, hr * 0.62, hr * 0.6, hr * 0.85));
    bk.add(P(TAPER, beak, MAT.vinyl, 0, -hr * 0.12, hr * 1.55, hr * 0.56, hr * 1.1, hr * 0.42, Math.PI / 2, 0, 0));
    bk.add(P(SPH, shade(beak, 0.75), MAT.vinyl, 0, hr * 0.06, hr * 1.2, hr * 0.07, hr * 0.04, hr * 1.0));
    bk.add(P(CONE, shade(beak, 0.5), MAT.vinyl, 0, -hr * 0.22, hr * 2.12, hr * 0.17, hr * 0.36, hr * 0.15, Math.PI * 0.85, 0, 0));
    head.add(P(SPH, bodyC, MAT.cloth, 0, hr * 0.45, -hr * 0.75, hr * 0.2, hr * 0.3, hr * 0.32, -0.6, 0, 0));
  } else bk.add(P(CONE, beak, MAT.vinyl, 0, 0, hr * 0.32, hr * (goose ? 0.28 : 0.3), hr * (goose ? 0.7 : 0.55), hr * (goose ? 0.18 : 0.26), Math.PI / 2, 0, 0));
  head.add(bk);
  if (L.comb) {
    for (let i = 0; i < 3; i++) head.add(P(SPH, lin(L.comb), MAT.vinyl, 0, hr * (0.9 + (i === 1 ? 0.15 : 0)), hr * (0.35 - i * 0.32), hr * 0.18, hr * 0.26, hr * 0.17));
    head.add(P(SPH, lin(L.comb), MAT.vinyl, 0, -hr * 0.55, hr * 0.78, hr * 0.12, hr * 0.22, hr * 0.1));
  }
  const fc = makeFace(head, { r: hr, y: shoe ? 0.3 : 0.18, sp: 0.5, size: ostrich ? 0.36 : peng ? 0.26 : shoe ? 0.24 : 0.28, wrap: 1.6, skin: bodyC, noBrow: !peng && !shoe, noMouth: true, brow: shade(bodyC, 0.5) });
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = J(s * (ostrich ? 0.08 : 0.09), peng ? -0.4 : ostrich || shoe ? -0.1 : -0.14, 0.02);
    torso.add(hip);
    const ll = peng ? 0.02 : legLen;
    if (cass) hip.add(P(SPH, bodyC, MAT.cloth, 0, -ll * 0.12, 0, 0.075, ll * 0.3, 0.08));
    else if (ostrich) hip.add(P(SPH, legC, MAT.vinyl, 0, -ll * 0.22, 0, 0.055, ll * 0.3, 0.06));
    else if (shoe) hip.add(P(SPH, bodyC, MAT.cloth, 0, -0.03, 0, 0.065, 0.09, 0.07));
    else if (!peng) hip.add(P(SPH, bodyC, MAT.cloth, 0, -0.02, 0, 0.07, 0.07, 0.08));
    const lr = cass ? 0.034 : ostrich ? 0.026 : 0.022;
    hip.add(P(CYL, legC, MAT.vinyl, 0, -ll / 2 - 0.02, 0, lr, ll, lr));
    const kn = J(0, -ll * 0.5, 0); hip.add(kn);
    const foot = J(0, -ll - 0.02, 0);
    hip.add(foot);
    for (const a of [-0.45, 0, 0.45]) foot.add(P(RBOX, legC, MAT.vinyl, Math.sin(a) * 0.04, 0.0, Math.cos(a) * 0.05, cass ? 0.02 : 0.016, cass ? 0.016 : 0.012, 0.055, 0, a, 0));
    // the dagger: a long, dark claw on the inner toe
    if (cass) foot.add(P(CONE, shade(legC, 0.35), MAT.vinyl, -s * 0.045, 0.012, 0.11, 0.014, 0.075, 0.012, Math.PI / 2, 0, 0));
    legs.push({ s, hip, kn, foot });
  }
  const grab = J(0, 0, hr * 0.7); bk.add(grab);
  return { kind: 'bird', sub: L.species, root, body, torso, wings, neck, head, legs, face: fc, grab, top: J(0, 0.25, 0), geom: { legLen, ty: torso.p[1] }, mainCol: bodyC, attachTop: torso };
}

// ------------------------------------------------------------------ kangaroo
function roo(e, L) {
  const b = lin(L.body), belly = lin(L.belly), dark = lin(L.dark);
  const root = new Node(), body = new Node();
  root.add(body);
  const hips = J(0, 0.32, 0);
  body.add(hips);
  hips.add(P(SPH, b, MAT.cloth, 0, 0, 0, 0.15, 0.14, 0.17));
  const spine = J(0, 0.05, 0);
  hips.add(spine);
  spine.add(P(SPH, b, MAT.cloth, 0, 0.2, 0.03, 0.13, 0.24, 0.12, 0.2, 0, 0));
  spine.add(P(SPH, belly, MAT.cloth, 0, 0.16, 0.09, 0.1, 0.19, 0.07, 0.2, 0, 0));
  const neck = J(0, 0.42, 0.08); spine.add(neck);
  const head = J(0, 0.08, 0.02); neck.add(head);
  const hr = 0.1;
  head.add(P(SPH, b, MAT.cloth, 0, 0, 0, hr, hr * 0.95, hr * 1.1));
  head.add(P(SPH, belly, MAT.vinyl, 0, -hr * 0.3, hr * 0.85, hr * 0.5, hr * 0.42, hr * 0.62));
  head.add(P(SPH, PUPIL, MAT.eye, 0, -hr * 0.15, hr * 1.4, hr * 0.15, hr * 0.12, hr * 0.1));
  for (const s of [-1, 1]) { const ear = J(s * hr * 0.4, hr * 0.7, -hr * 0.2); ear.r[2] = -s * 0.25; ear.add(P(SPH, b, MAT.cloth, 0, hr * 0.5, 0, hr * 0.22, hr * 0.6, hr * 0.12)); head.add(ear); }
  const fc = makeFace(head, { r: hr, y: 0.2, sp: 0.38, size: 0.28, skin: b, noMouth: true, brow: dark });
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = J(s * 0.1, 0.33, 0.08); spine.add(sh);
    sh.add(P(SPH, b, MAT.cloth, 0, -0.06, 0, 0.035, 0.08, 0.035));
    const el = J(0, -0.12, 0); sh.add(el);
    el.add(P(SPH, b, MAT.cloth, 0, -0.05, 0, 0.03, 0.07, 0.03));
    const hand = J(0, -0.1, 0); el.add(hand);
    hand.add(P(SPH, dark, MAT.vinyl, 0, 0, 0, 0.032));
    if (L.gloves) hand.add(P(SPH, lin(L.gloves), MAT.metal, 0, 0, 0, 0.055));
    arms.push({ s, sh, el, hand });
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = J(s * 0.1, 0, 0); hips.add(hip);
    hip.add(P(SPH, b, MAT.cloth, 0, -0.06, 0.04, 0.07, 0.15, 0.12));
    const kn = J(0, -0.16, 0.08); hip.add(kn);
    kn.add(P(SPH, b, MAT.cloth, 0, -0.06, -0.04, 0.035, 0.1, 0.04));
    const foot = J(0, -0.14, -0.04); kn.add(foot);
    foot.add(P(RBOX, dark, MAT.vinyl, 0, -0.005, 0.07, 0.04, 0.025, 0.12));
    legs.push({ s, hip, kn, foot });
  }
  let parent = J(0, -0.02, -0.15); hips.add(parent);
  const tail = [];
  let r = 0.07;
  for (let i = 0; i < 4; i++) { const seg = J(0, 0, i ? -0.12 : 0); seg.add(P(SPH, b, MAT.cloth, 0, 0, -0.06, r, r, 0.08)); parent.add(seg); parent = seg; tail.push(seg); r *= 0.8; }
  const grab = J(); body.add(grab);
  return { kind: 'roo', root, body, hips, spine, neck, head, arms, legs, face: fc, grab, top: grab, tail, geom: {}, mainCol: b, skin: dark };
}

// ------------------------------------------------------------------ T. rex
function rex(e, L) {
  const b = lin(L.body), belly = lin(L.belly), dark = lin(L.dark);
  const root = new Node(), body = new Node();
  root.add(body);
  const torso = J(0, 0.52, 0);
  body.add(torso);
  torso.add(P(SPH, b, MAT.vinyl, 0, 0, 0, 0.2, 0.2, 0.32, -0.25, 0, 0));
  torso.add(P(SPH, belly, MAT.vinyl, 0, -0.08, 0.05, 0.16, 0.14, 0.26, -0.25, 0, 0));
  for (let i = 0; i < 6; i++) torso.add(P(CONE, dark, MAT.vinyl, 0, 0.2 - i * 0.015, 0.2 - i * 0.1, 0.03, 0.06, 0.04));
  const neck = J(0, 0.12, 0.26); torso.add(neck);
  neck.add(P(SPH, b, MAT.vinyl, 0, 0.06, 0.02, 0.12, 0.13, 0.12));
  const head = J(0, 0.16, 0.08); neck.add(head);
  head.add(P(SPH, b, MAT.vinyl, 0, 0, 0.08, 0.15, 0.14, 0.24));
  head.add(P(RBOX, b, MAT.vinyl, 0, -0.02, 0.26, 0.11, 0.07, 0.12));
  const jaw = J(0, -0.06, 0.04); head.add(jaw);
  jaw.add(P(RBOX, belly, MAT.vinyl, 0, -0.03, 0.18, 0.1, 0.04, 0.18));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) head.add(P(CONE, TEETH, MAT.vinyl, s * 0.09, -0.08, 0.14 + i * 0.05, 0.012, 0.035, 0.012, Math.PI, 0, 0));
  const fc = makeFace(head, { r: 0.15, y: 0.35, sp: 0.55, size: 0.28, wrap: 1.4, skin: b, noMouth: true, brow: dark, eye: lin('#2a1c10') });
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = J(s * 0.15, -0.04, 0.24); torso.add(sh);
    sh.add(P(SPH, b, MAT.vinyl, 0, -0.03, 0, 0.025, 0.05, 0.025));
    const el = J(0, -0.07, 0); sh.add(el);
    el.add(P(SPH, b, MAT.vinyl, 0, -0.025, 0.01, 0.02, 0.04, 0.02));
    const hand = J(0, -0.05, 0.02); el.add(hand);
    hand.add(P(SPH, dark, MAT.vinyl, 0, 0, 0, 0.02));
    arms.push({ s, sh, el, hand });
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = J(s * 0.15, -0.04, -0.02); torso.add(hip);
    hip.add(P(SPH, b, MAT.vinyl, 0, -0.1, 0.02, 0.1, 0.18, 0.13));
    const kn = J(0, -0.24, 0.06); hip.add(kn);
    kn.add(P(SPH, b, MAT.vinyl, 0, -0.1, -0.03, 0.06, 0.12, 0.06));
    const foot = J(0, -0.24, -0.05); kn.add(foot);
    foot.add(P(RBOX, dark, MAT.vinyl, 0, 0, 0.06, 0.06, 0.025, 0.1));
    legs.push({ s, hip, kn, foot });
  }
  const tail = [];
  let parent = J(0, 0.03, -0.3); torso.add(parent);
  let r = 0.14;
  for (let i = 0; i < 5; i++) { const seg = J(0, 0, i ? -0.16 : 0); seg.add(P(SPH, b, MAT.vinyl, 0, 0, -0.08, r, r * 0.9, 0.11)); parent.add(seg); parent = seg; tail.push(seg); r *= 0.75; }
  const grab = J(0, -0.08, 0.32); head.add(grab);
  return { kind: 'rex', root, body, torso, neck, head, jaw, arms, legs, face: fc, grab, top: J(0, 0.72, 0), tail, geom: {}, mainCol: b, attachTop: torso };
}

// ------------------------------------------------------------------ ant
function ant(e, L) {
  const b = lin(L.body), legC = lin(L.leg);
  const root = new Node(), body = new Node();
  root.add(body);
  const torso = J(0, 0.42, 0); body.add(torso);
  torso.add(P(SPH, b, MAT.eye, 0, 0, 0, 0.13, 0.12, 0.2));
  torso.add(P(SPH, b, MAT.eye, 0, 0.06, -0.42, 0.24, 0.22, 0.3, 0.25, 0, 0));
  const neck = J(0, 0.06, 0.22); torso.add(neck);
  const head = J(0, 0.04, 0.12); neck.add(head);
  head.add(P(SPH, b, MAT.eye, 0, 0, 0, 0.19, 0.17, 0.17));
  for (const s of [-1, 1]) {
    const an = J(s * 0.07, 0.13, 0.08); an.r[0] = -0.6; an.r[2] = -s * 0.4;
    an.add(P(CYL, legC, MAT.vinyl, 0, 0.12, 0, 0.012, 0.24, 0.012));
    const tip = J(0, 0.24, 0); tip.r[0] = 1.1; tip.add(P(CYL, legC, MAT.vinyl, 0, 0.08, 0, 0.01, 0.16, 0.01)); an.add(tip);
    head.add(an);
    head.add(P(CONE, legC, MAT.vinyl, s * 0.06, -0.08, 0.15, 0.025, 0.08, 0.025, 1.8, 0, s * 0.5));
  }
  const fc = makeFace(head, { r: 0.18, y: 0.12, sp: 0.5, size: 0.32, wrap: 1.4, skin: b, noBrow: true, noMouth: true });
  const legs = [];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const hip = J(s * 0.1, -0.04, 0.1 - i * 0.1); torso.add(hip);
    hip.r[2] = s * 1.0; hip.r[1] = (i - 1) * 0.5 * s;
    hip.add(P(CYL, legC, MAT.vinyl, 0, -0.12, 0, 0.022, 0.24, 0.022));
    const kn = J(0, -0.24, 0); hip.add(kn);
    kn.r[2] = -s * 1.6;
    kn.add(P(CYL, legC, MAT.vinyl, 0, -0.14, 0, 0.018, 0.28, 0.018));
    legs.push({ s, i, f: i === 0 ? 1 : i === 2 ? -1 : 0, hip, kn, foot: kn });
  }
  const grab = J(0, -0.1, 0.2); head.add(grab);
  return { kind: 'ant', root, body, torso, neck, head, legs, face: fc, grab, top: J(0, 0.62, 0), geom: {}, mainCol: b, attachTop: torso };
}

const BUILDERS = { human, quad, ape, bird, penguin: bird, roo, rex, insect: ant };

// ------------------------------------------------------------------ public
const HAT_RED = lin('#d62839');
/** A Santa hat (the festive season): sits on the biggest cap of the head, so it follows every pose; the tip flops back. */
function santaHat(head) {
  if (!head || !head.children) return;
  const vol = (c) => c.s[0] * c.s[1] * c.s[2];
  let main = null;
  for (const c of head.children) if (c.geo && (!main || vol(c) > vol(main))) main = c;
  if (!main) return;
  const r = Math.max(main.s[0], main.s[2]);
  let top = main.p[1] + main.s[1];
  for (const c of head.children) if (c.geo && Math.abs(c.p[0]) < r * 0.5 && c.s[0] > r * 0.6) top = Math.max(top, c.p[1] + c.s[1]);
  const hat = J(main.p[0], top - r * 0.24, main.p[2] - r * 0.05);
  hat.r[0] = -0.28;
  hat.add(P(CONE, HAT_RED, MAT.cloth, 0, r * 0.6, 0, r * 0.84, r * 1.2, r * 0.84), P(SPH, WHITE, MAT.cloth, 0, 0, 0, r * 0.99, r * 0.27, r * 0.99));
  const tip = J(0, r * 0.88, 0);
  tip.r[0] = -1.15;
  tip.add(P(CONE, HAT_RED, MAT.cloth, 0, r * 0.3, 0, r * 0.24, r * 0.6, r * 0.24), P(SPH, WHITE, MAT.cloth, 0, r * 0.62, 0, r * 0.2));
  hat.add(tip);
  head.add(hat);
}

export function makeAvatar(e, opts = {}) {
  const L = { ...e.look };
  const build = BUILDERS[L.type] || human;
  const av = build(e, L);
  const headNode = av.kind === 'quad' ? av.H : av.head; // (a quad's head geometry hangs off its head holder, H, before H becomes the height)
  av.e = e;
  av.seed = opts.seed ?? 0;
  av.H = displayHeight(e);
  av.body.scl(av.H);
  // footprint in world units, used by formations
  const ratioL = clamp(e.len / e.h, 0.18, 3.2), ratioW = clamp(e.wid / e.h, 0.12, 1.4);
  av.L = av.H * (av.kind === 'human' || av.kind === 'ape' || av.kind === 'roo' ? Math.max(0.26, ratioL) : ratioL * 0.82);
  av.W = av.H * Math.max(av.kind === 'human' ? 0.36 : 0.3, ratioW * 1.1);
  if (av.kind === 'quad') av.L = av.H * (L.bodyL ?? 1.3) * 0.95;
  if (av.kind === 'insect' || av.kind === 'ant') av.L = av.H * 2.2;
  if (av.kind === 'bird') av.L = av.H * 0.8;
  if (av.kind === 'rex') av.L = av.H * 2.4;
  // shadow blob
  av.pose = (st) => pose(av, st);
  av.anchor = (name) => (name === 'grab' ? av.grab : name === 'head' ? av.head : av.top);
  if (opts.hat) santaHat(headNode);
  av.pose({ mode: 'idle', t: 0 });
  return av;
}

// ------------------------------------------------------------------ poses
function setR(n, x = 0, y = 0, z = 0) { n.r[0] = x; n.r[1] = y; n.r[2] = z; }

function pose(av, st) {
  const t = st.t || 0, k = st.k ?? 1, mode = st.mode || 'idle';
  const ph = (st.phase || 0) + av.seed * 1.37;
  const face = st.face || (mode === 'win' ? 'happy' : mode === 'lose' ? 'dizzy' : mode === 'sad' ? 'sad' : mode === 'pull' || mode === 'push' || mode === 'lift' || mode === 'arm' ? 'grit' : mode === 'scared' ? 'scared' : 'normal');
  const fn = { human: poseBiped, ape: poseApe, roo: poseBiped, quad: poseQuad, bird: poseBird, rex: poseRex, ant: poseAnt }[av.kind];
  fn(av, mode, t, k, ph, st);
  setFace(av.face, face, t, av.seed);
}

function poseBiped(av, mode, t, k, ph, st) {
  const g = av.geom;
  const breathe = Math.sin(t * 2.2 + ph) * 0.012;
  const shake = (mode === 'pull' || mode === 'push' || mode === 'lift' || mode === 'arm') ? Math.sin(t * 38 + ph * 7) * 0.012 * k : 0;
  setR(av.body); av.body.p[1] = 0;
  av.hips.p[1] = (g.hipY ?? 0.45) + (av.kind === 'roo' ? -0.13 : 0);
  setR(av.hips); setR(av.spine, 0, 0, 0); setR(av.neck); setR(av.head);
  av.spine.s[1] = 1 + breathe;
  const A = av.arms, Lg = av.legs;
  const arm = (i, x, z, el) => { setR(A[i].sh, x, 0, z * A[i].s); setR(A[i].el, el, 0, 0); };
  const leg = (i, x, kn, ft = 0) => { setR(Lg[i].hip, x, 0, 0); setR(Lg[i].kn, kn, 0, 0); setR(Lg[i].foot, ft, 0, 0); };
  const hipDrop = (thighA, knA) => {
    // keep feet on the floor when knees bend
    const th = g.thigh ?? 0.2, sh = g.shin ?? 0.2;
    const h = Math.cos(thighA) * th + Math.cos(thighA + knA) * sh;
    return (th + sh) - h;
  };
  switch (mode) {
    case 'idle': case 'ride': {
      const sway = Math.sin(t * 1.3 + ph) * 0.04;
      arm(0, 0.05 + sway, 0.16, -0.25); arm(1, 0.05 - sway, 0.16, -0.25);
      leg(0, 0, 0); leg(1, 0, 0);
      setR(av.head, Math.sin(t * 0.9 + ph) * 0.05, Math.sin(t * 0.6 + ph) * 0.18, 0);
      if (av.kind === 'roo') { arm(0, -0.7, 0.1, -0.8); arm(1, -0.7, 0.1, -0.8); }
      break;
    }
    case 'ready': {
      av.hips.p[1] -= hipDrop(-0.5, 0.9);
      leg(0, -0.5, 0.9, -0.4); leg(1, -0.5, 0.9, -0.4);
      av.spine.r[0] = 0.25;
      arm(0, -1.0, 0.25, -1.2); arm(1, -1.0, 0.25, -1.2);
      break;
    }
    case 'pull': {
      // rope in front at waist height, body leans back from the feet
      const lean = -(0.32 + 0.12 * k) + shake;
      av.body.r[0] = lean;
      av.hips.p[1] -= hipDrop(-0.6, 0.5);
      leg(0, -0.75, 0.55, 0.2); leg(1, -0.1, 0.45, 0.0);
      av.spine.r[0] = 0.18;
      setR(av.head, 0.15, 0, 0);
      arm(0, -1.35, 0.12, -0.15); arm(1, -1.2, 0.1, -0.25);
      break;
    }
    case 'push': {
      const step = Math.sin(t * 6 + ph);
      av.body.r[0] = 0.18 * k;
      av.hips.p[1] -= hipDrop(-0.7, 0.9);
      leg(0, -0.8 + step * 0.15, 0.95, 0.1); leg(1, 0.45 - step * 0.15, 0.25, 0.3);
      av.spine.r[0] = 0.45 + shake;
      setR(av.head, -0.4, 0, 0);
      arm(0, -1.5, 0.2, -0.35); arm(1, -1.5, 0.2, -0.35);
      break;
    }
    case 'run': {
      const f = t * (st.speed || 11) + ph;
      const s = Math.sin(f), c = Math.cos(f);
      av.hips.p[1] += Math.abs(c) * 0.03;
      av.spine.r[0] = 0.28;
      leg(0, s * 0.85, Math.max(0, -c) * 1.3 + 0.2, 0); leg(1, -s * 0.85, Math.max(0, c) * 1.3 + 0.2, 0);
      arm(0, -s * 0.9, 0.12, -1.3); arm(1, s * 0.9, 0.12, -1.3);
      if (av.kind === 'roo') { const hop = Math.abs(Math.sin(f * 0.5)); av.body.p[1] = hop * 0.25; leg(0, -0.4 + hop * 0.6, 0.8 - hop * 0.6); leg(1, -0.4 + hop * 0.6, 0.8 - hop * 0.6); }
      break;
    }
    case 'lift': {
      // arms up under a platform; k = 0 crouched, 1 fully extended
      const kk = ease(clamp(k, 0, 1));
      const th = -0.7 * (1 - kk), kn = 1.3 * (1 - kk);
      av.hips.p[1] -= hipDrop(th, kn);
      leg(0, th, kn, -th * 0.5); leg(1, th, kn, -th * 0.5);
      av.spine.r[0] = 0.1 * (1 - kk) + shake;
      setR(av.head, -0.35, 0, 0);
      arm(0, -2.95, 0.22, -0.55 * (1 - kk)); arm(1, -2.95, 0.22, -0.55 * (1 - kk));
      break;
    }
    case 'arm': {
      av.hips.p[1] -= hipDrop(-0.5, 0.7);
      leg(0, -0.6, 0.7, 0.2); leg(1, 0.2, 0.4);
      av.spine.r[0] = 0.5 + shake;
      setR(av.head, -0.45, 0, 0);
      arm(0, -1.2, 0.3, -1.4); arm(1, -1.25, -0.1, -1.2);
      break;
    }
    case 'win': {
      const j = Math.abs(Math.sin(t * 5.5 + ph));
      av.body.p[1] = j * 0.1 * Math.max(0, 1 - (st.age || 0) / 4);
      leg(0, -0.2 * j, 0.4 * j); leg(1, -0.2 * j, 0.4 * j);
      const wave = Math.sin(t * 9 + ph) * 0.25;
      arm(0, -2.6 + wave, 0.5, -0.2); arm(1, -2.6 - wave, 0.5, -0.2);
      setR(av.head, -0.25, Math.sin(t * 3) * 0.2, 0);
      av.spine.r[0] = -0.1;
      break;
    }
    case 'cheer': {
      const j = Math.abs(Math.sin(t * 6 + ph));
      av.body.p[1] = j * 0.04;
      arm(0, -2.4 + Math.sin(t * 8 + ph) * 0.4, 0.45, -0.3); arm(1, -0.2, 0.3, -1.6);
      leg(0, 0, 0); leg(1, 0, 0);
      break;
    }
    case 'sad': {
      // beaten: shoulders slumped, head hanging and shaking "no", the arm that lost hanging limp, the other hand rubbing it
      av.spine.r[0] = 0.3;
      setR(av.head, 0.5, Math.sin(t * 2.6 + ph) * 0.32, 0);
      arm(1, 0.12, 0.1, -0.2);
      arm(0, -0.5, -0.55, -1.55 + Math.sin(t * 8 + ph) * 0.14);
      leg(0, 0, 0.05); leg(1, 0, 0.05);
      if (av.kind === 'roo') { arm(1, -0.2, 0.1, -0.5); arm(0, -0.5, -0.4, -1.4 + Math.sin(t * 8 + ph) * 0.14); }
      break;
    }
    case 'lose': {
      const fl = Math.sin(t * 10 + ph);
      arm(0, -2.0 + fl * 0.5, 0.9, -0.3); arm(1, -2.0 - fl * 0.5, 0.9, -0.3);
      leg(0, -0.4 + fl * 0.3, 0.3); leg(1, -0.4 - fl * 0.3, 0.3);
      setR(av.head, Math.sin(t * 4) * 0.2, 0, Math.sin(t * 5) * 0.25);
      break;
    }
    case 'scared': {
      arm(0, -1.8, 0.6, -1.6); arm(1, -1.8, 0.6, -1.6);
      av.body.r[0] = -0.12; leg(0, 0.1, 0.2); leg(1, -0.1, 0.2);
      break;
    }
    default: { arm(0, 0, 0.15, -0.2); arm(1, 0, 0.15, -0.2); leg(0, 0, 0); leg(1, 0, 0); }
  }
  if (av.tail) av.tail.forEach((s, i) => setR(s, 0.15 + Math.sin(t * 2 + i) * 0.05, Math.sin(t * 1.5 + i * 0.6) * 0.1, 0));
  // rope grip point: average of the two hands
  updateGrab(av);
}
function updateGrab(av) {
  // computed lazily by the stage via world matrices; here we only keep the grab node near the hands in body space
  const g = av.geom;
  if (av.kind === 'human' || av.kind === 'ape' || av.kind === 'roo') {
    av.grab.p[0] = 0; av.grab.p[1] = (g.hipY ?? 0.4) + (g.torsoH ?? 0.25) * 0.2; av.grab.p[2] = 0.22;
  }
}

function poseApe(av, mode, t, k, ph, st) {
  const A = av.arms, Lg = av.legs;
  const arm = (i, x, z, el) => { setR(A[i].sh, x, 0, z * A[i].s); setR(A[i].el, el, 0, 0); };
  const leg = (i, x, kn) => { setR(Lg[i].hip, x, 0, 0); setR(Lg[i].kn, kn, 0, 0); };
  setR(av.body); av.body.p[1] = 0; setR(av.hips); setR(av.spine); setR(av.head);
  av.spine.s[1] = 1 + Math.sin(t * 2 + ph) * 0.015;
  const shake = (mode === 'pull' || mode === 'push' || mode === 'lift' || mode === 'arm') ? Math.sin(t * 34 + ph * 7) * 0.015 : 0;
  switch (mode) {
    case 'idle': case 'ready': case 'ride': {
      av.spine.r[0] = 0.75; setR(av.head, -0.6 + Math.sin(t * 0.8 + ph) * 0.05, Math.sin(t * 0.5 + ph) * 0.25, 0);
      arm(0, -0.75, 0.1, 0.0); arm(1, -0.75, 0.1, 0.0); leg(0, -0.4, 0.5); leg(1, -0.4, 0.5);
      av.hips.p[1] = 0.32;
      break;
    }
    case 'pull': av.body.r[0] = -0.3 + shake; av.spine.r[0] = 0.25; arm(0, -1.4, 0.1, -0.1); arm(1, -1.3, 0.1, -0.2); leg(0, -0.8, 0.6); leg(1, -0.1, 0.4); setR(av.head, -0.2, 0, 0); break;
    case 'push': av.spine.r[0] = 0.9 + shake; arm(0, -1.6, 0.15, -0.2); arm(1, -1.6, 0.15, -0.2); leg(0, -0.9, 0.9); leg(1, 0.4, 0.3); setR(av.head, -0.8, 0, 0); break;
    case 'run': { const f = t * 11 + ph, s = Math.sin(f); av.spine.r[0] = 0.85; arm(0, -0.7 + s * 0.7, 0.1, 0); arm(1, -0.7 - s * 0.7, 0.1, 0); leg(0, -s * 0.7, 0.6); leg(1, s * 0.7, 0.6); setR(av.head, -0.7, 0, 0); break; }
    case 'lift': { const kk = ease(clamp(k, 0, 1)); av.spine.r[0] = 0.15; arm(0, -2.9, 0.3, -0.5 * (1 - kk)); arm(1, -2.9, 0.3, -0.5 * (1 - kk)); leg(0, -0.6 * (1 - kk), 1.0 * (1 - kk)); leg(1, -0.6 * (1 - kk), 1.0 * (1 - kk)); setR(av.head, -0.3, 0, 0); break; }
    case 'arm': av.spine.r[0] = 0.6 + shake; arm(0, -1.2, 0.3, -1.2); arm(1, -1.3, -0.1, -1.1); leg(0, -0.5, 0.6); leg(1, -0.5, 0.6); setR(av.head, -0.5, 0, 0); break;
    case 'win': { const b = Math.sin(t * 9 + ph); av.spine.r[0] = -0.05; arm(0, -2.2 + b * 0.5, 0.35, -1.6); arm(1, -2.2 - b * 0.5, 0.35, -1.6); av.body.p[1] = Math.abs(Math.sin(t * 4.5)) * 0.05; leg(0, -0.3, 0.4); leg(1, -0.3, 0.4); setR(av.head, -0.3, 0, 0); break; }
    case 'sad': {
      av.spine.r[0] = 0.95; setR(av.head, -0.35, Math.sin(t * 2.6 + ph) * 0.32, 0);
      arm(1, -0.3, 0.08, -0.15); arm(0, -0.75, -0.5, -1.4 + Math.sin(t * 8 + ph) * 0.14);
      leg(0, -0.5, 0.6); leg(1, -0.5, 0.6);
      break;
    }
    case 'lose': { const fl = Math.sin(t * 10 + ph); arm(0, -2 + fl * 0.5, 0.8, -0.3); arm(1, -2 - fl * 0.5, 0.8, -0.3); leg(0, -0.6, 0.3); leg(1, -0.6, 0.3); break; }
    default: arm(0, -0.5, 0.1, 0); arm(1, -0.5, 0.1, 0); leg(0, 0, 0); leg(1, 0, 0);
  }
  av.grab.p[0] = 0; av.grab.p[1] = 0.5; av.grab.p[2] = 0.3;
}

// 2D kinematics in a quad's side plane (y up, z forward): every joint in the chain only turns about x.
const rot2 = (a, y, z) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const into = (n, pt) => { const q = rot2(-n.r[0], pt[0] - n.p[1], pt[1] - n.p[2]); return q; }; // parent frame -> n's frame
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const outof = (n, pt) => { const q = rot2(n.r[0], pt[0], pt[1]); return [q[0] + n.p[1], q[1] + n.p[2]]; }; // n's frame -> parent frame
const SIT = -0.95; // torso pitch of a quad sitting up to paw-wrestle (front up)
/** Two-bone IK: a paw to tgt (body units). bend 1: the joint drops below the line (a front leg reaching); -1: it points forward (a folded back leg). */
function reachLeg(av, l, tgt, bend = 1) {
  const q = into(av.torso, tgt), dy = q[0] - l.hip.p[1], dz = q[1] - l.hip.p[2];
  const l1 = -l.kn.p[1], l2 = -l.foot.p[1];
  const d = clamp(Math.hypot(dy, dz), Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.999);
  const phi = Math.atan2(-dz, -dy);
  const al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const be = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  setR(l.hip, phi + bend * al, 0, 0); setR(l.kn, -bend * (Math.PI - be), 0, 0);
}
/** Sit a quad up on its rump (rear end on the floor), back paws folded under it. */
function sitUp(av, a) {
  const g = av.geom, l = av.legs[2];
  av.torso.r[0] = a;
  av.torso.p[1] = Math.hypot(g.bh * Math.cos(a), (g.bl / 2) * Math.sin(a)) * 0.92;
  for (const b of av.legs) if (b.f < 0) { const h = outof(av.torso, [b.hip.p[1], b.hip.p[2]]); reachLeg(av, b, [0.02, h[1] + (-l.kn.p[1] - l.foot.p[1]) * 0.35], -1); }
}
/** Where a sitting quad's shoulder (near front leg) and face are, in body units, and its front leg's length: the stage places it with this. */
export function armStance(av) {
  if (av.kind !== 'quad') return null;
  pose(av, { mode: 'arm', t: 0 });
  const l = av.legs[0], sh = outof(av.torso, [l.hip.p[1], l.hip.p[2]]);
  let f = av.trunk ? [av.trunk[0].p[1], av.trunk[0].p[2]] : [av.grab.p[1], av.grab.p[2]];
  const cap = av.hh.children.find((c) => c.geo), hr = cap ? cap.s[1] : 0.2;
  let top = [hr * 1.8, 0];
  for (const n of [av.hh, av.head, av.neck, av.torso]) { f = outof(n, f); top = outof(n, top); }
  // standing again (idle, outro), the face sits further forward: how far it has to step back
  pose(av, { mode: 'idle', t: 0 });
  let g = [av.grab.p[1], av.grab.p[2]];
  for (const n of [av.hh, av.head, av.neck, av.torso]) g = outof(n, g);
  return { sy: sh[0], sz: sh[1], fy: f[0], fz: f[1], top: Math.max(top[0], av.geom.by + av.geom.bh), leg: -l.kn.p[1] - l.foot.p[1], trunk: !!av.trunk, back: av.trunk ? 0 : Math.max(0, g[1] - f[1]) + 0.1 };
}
/** The elephant wrestles with its trunk: CCD over the segments, tip (the grab point) to tgt. */
function reachTrunk(av, tgt) {
  let q = into(av.torso, tgt);
  for (const n of [av.neck, av.head, av.hh]) q = into(n, q);
  const segs = av.trunk, tip = [av.grab.p[1], av.grab.p[2]];
  const frames = () => {
    const out = []; let p = [0, 0], a = 0;
    for (const s of segs) { const o = rot2(a, s.p[1], s.p[2]); p = [p[0] + o[0], p[1] + o[1]]; a += s.r[0]; out.push({ p, a }); }
    const last = out[out.length - 1], o = rot2(last.a, tip[0], tip[1]);
    return { out, end: [last.p[0] + o[0], last.p[1] + o[1]] };
  };
  for (let it = 0; it < 8; it++) for (let i = segs.length - 1; i >= 0; i--) {
    const { out, end } = frames(), j = out[i].p;
    const da = wrap(Math.atan2(q[1] - j[1], q[0] - j[0]) - Math.atan2(end[1] - j[1], end[0] - j[0]));
    segs[i].r[0] = clamp(segs[i].r[0] + da, -1.4, 1.4); segs[i].r[1] = 0;
  }
}

function poseQuad(av, mode, t, k, ph, st) {
  const g = av.geom, Lg = av.legs;
  setR(av.body); av.body.p[1] = 0;
  av.torso.p[1] = g.by; setR(av.torso);
  av.torso.s[1] = 1 + Math.sin(t * 2.2 + ph) * 0.012;
  setR(av.head, 0, 0, 0);
  const shake = (mode === 'pull' || mode === 'push' || mode === 'lift' || mode === 'arm') ? Math.sin(t * 34 + ph * 7) * 0.02 * k : 0;
  const leg = (l, x, kn) => { setR(l.hip, x, 0, 0); setR(l.kn, kn, 0, 0); };
  let tailWag = Math.sin(t * 3 + ph) * 0.25, tailUp = 0.3;
  switch (mode) {
    case 'idle': case 'ride': case 'cheer': {
      for (const l of Lg) leg(l, 0, 0);
      setR(av.head, Math.sin(t * 0.8 + ph) * 0.08, Math.sin(t * 0.55 + ph) * 0.3, 0);
      if (mode === 'cheer') { av.body.p[1] = Math.abs(Math.sin(t * 6 + ph)) * 0.05; tailWag = Math.sin(t * 14) * 0.6; }
      break;
    }
    case 'ready': {
      av.torso.p[1] = g.by * 0.9; av.torso.r[0] = 0.12;
      for (const l of Lg) leg(l, l.f > 0 ? -0.35 : 0.35, l.f > 0 ? 0.5 : -0.5);
      setR(av.head, 0.3, 0, 0); tailUp = 0.8;
      break;
    }
    case 'pull': {
      av.torso.r[0] = -0.16 + shake; av.torso.p[1] = g.by * 0.9;
      for (const l of Lg) leg(l, l.f > 0 ? -0.55 : 0.2, l.f > 0 ? 0.25 : -0.7);
      setR(av.head, -0.35, 0, 0); tailUp = 0.1;
      break;
    }
    case 'push': {
      const step = Math.sin(t * 7 + ph);
      av.torso.r[0] = 0.12 + shake; av.torso.p[1] = g.by * 0.92;
      for (const l of Lg) leg(l, (l.f > 0 ? -0.2 : 0.5) + step * 0.2 * l.s, l.f > 0 ? 0.3 : -0.2);
      setR(av.head, 0.55, 0, 0); tailUp = 0.6;
      break;
    }
    case 'run': {
      const f = t * (st.speed || 12) + ph;
      av.torso.r[0] = Math.sin(f) * 0.08; av.body.p[1] = Math.abs(Math.sin(f)) * 0.06;
      for (const l of Lg) { const a = f + (l.f > 0 ? 0 : Math.PI) + (l.s > 0 ? 0.4 : 0); leg(l, Math.sin(a) * 0.75, l.f > 0 ? Math.max(0, Math.cos(a)) * 0.9 : -Math.max(0, Math.cos(a)) * 0.9); }
      setR(av.head, 0.15 + Math.sin(f) * 0.06, 0, 0); tailWag = Math.sin(f * 0.5) * 0.2; tailUp = 0.0;
      break;
    }
    case 'lift': {
      const kk = ease(clamp(k, 0, 1));
      av.torso.p[1] = g.by * (0.8 + 0.2 * kk) + shake * 0.2;
      for (const l of Lg) leg(l, (l.f > 0 ? -0.4 : 0.4) * (1 - kk), (l.f > 0 ? 0.8 : -0.8) * (1 - kk));
      setR(av.head, 0.2, 0, 0);
      break;
    }
    case 'arm': {
      // paw wrestling: sitting up like sparring cats and bears, one front paw on the opponent's (st.reach), the other on the table (st.rest);
      // the elephant stands and wrestles with its trunk. Targets are [up, forward] in body units.
      if (av.trunk) {
        av.torso.p[1] = g.by * 0.94; av.torso.r[0] = -0.06 + shake * 0.5;
        for (const l of Lg) leg(l, l.f > 0 ? -0.15 : 0.25, l.f > 0 ? 0.25 : -0.4);
        setR(av.head, 0.2 + shake, 0, 0);
      } else {
        sitUp(av, SIT + shake * 0.5);
        setR(av.head, -SIT * 0.85 + 0.2 + shake, 0, 0);
        for (const l of Lg) if (l.f > 0) leg(l, -0.9, 0.6);
        if (st.reach) reachLeg(av, Lg[st.paw || 0], st.reach);
        if (st.rest) reachLeg(av, Lg[1 - (st.paw || 0)], st.rest);
      }
      break;
    }
    case 'win': {
      const j = Math.abs(Math.sin(t * 6 + ph));
      av.body.p[1] = j * 0.12 * Math.max(0, 1 - (st.age || 0) / 4);
      for (const l of Lg) leg(l, (l.f > 0 ? -0.3 : 0.3) * j, 0);
      setR(av.head, -0.35, Math.sin(t * 3) * 0.3, 0);
      tailWag = Math.sin(t * 16) * 0.7; tailUp = 0.9;
      break;
    }
    case 'sad': {
      // head low, tail down, a slow shake of the head
      av.torso.p[1] = g.by * 0.96; av.torso.r[0] = 0.06;
      for (const l of Lg) leg(l, 0, 0);
      setR(av.head, 0.6, Math.sin(t * 2.2 + ph) * 0.25, 0);
      tailUp = -0.6; tailWag = Math.sin(t * 1.2 + ph) * 0.05;
      break;
    }
    case 'lose': {
      const fl = Math.sin(t * 12 + ph);
      for (const l of Lg) leg(l, fl * 0.35 * l.s, 0.3);
      setR(av.head, -0.2, 0, Math.sin(t * 4) * 0.3);
      tailUp = -0.3;
      break;
    }
    default: for (const l of Lg) leg(l, 0, 0);
  }
  for (let i = 0; i < av.tail.length; i++) setR(av.tail[i], (i === 0 ? -tailUp : 0.12) + (av.sub === 'croc' ? -0.02 : 0), tailWag * (i + 1) * 0.4, 0);
  if (av.trunk) av.trunk.forEach((s, i) => setR(s, (mode === 'pull' || mode === 'arm' ? -0.25 : 0.22) + Math.sin(t * 2 + i * 0.7 + ph) * 0.12, Math.sin(t * 1.3 + i) * 0.1, 0));
  if (av.trunk && mode === 'arm' && st.reach) reachTrunk(av, st.reach);
  av.top.p[1] = g.by + g.bh;
  av.top.p[2] = 0;
}

function poseBird(av, mode, t, k, ph, st) {
  const g = av.geom, Lg = av.legs, W = av.wings;
  setR(av.body); av.body.p[1] = 0;
  av.torso.p[1] = g.ty; setR(av.torso); setR(av.neck); setR(av.head);
  const flap = (a, z) => { for (const w of W) setR(w.w, 0, 0, w.s * (a + z)); };
  const shake = (mode === 'pull' || mode === 'push' || mode === 'lift') ? Math.sin(t * 40 + ph * 7) * 0.03 : 0;
  const peng = av.sub === 'penguin';
  const legSw = (a) => { setR(Lg[0].hip, a); setR(Lg[1].hip, -a); };
  switch (mode) {
    case 'idle': case 'ride': case 'ready': {
      const peck = peng ? 0 : Math.max(0, Math.sin(t * 1.7 + ph) - 0.85) * 4;
      setR(av.neck, peck * 0.8, 0, 0); setR(av.head, -peck * 0.3, Math.sin(t * 2.1 + ph) * 0.5, 0);
      flap(0.1, 0); legSw(0);
      if (peng) av.body.r[2] = Math.sin(t * 3 + ph) * 0.06;
      break;
    }
    case 'pull': av.torso.r[0] = -0.35 + shake; setR(av.neck, -0.3, 0, 0); flap(0.5 + Math.sin(t * 30) * 0.4, 0); setR(Lg[0].hip, -0.5); setR(Lg[1].hip, -0.2); break;
    case 'push': av.torso.r[0] = 0.4 + shake; setR(av.neck, 0.8, 0, 0); setR(av.head, -0.6, 0, 0); flap(0.8 + Math.sin(t * 30) * 0.5, 0); legSw(Math.sin(t * 14 + ph) * 0.5); break;
    case 'run': { const f = t * 16 + ph; av.body.p[1] = Math.abs(Math.sin(f)) * 0.06; av.torso.r[0] = 0.35; legSw(Math.sin(f) * 0.9); flap(0.6 + Math.sin(f * 1.5) * 0.6, 0); setR(av.neck, 0.6, 0, 0); setR(av.head, -0.4, 0, 0); if (peng) { av.body.r[2] = Math.sin(f * 0.5) * 0.25; legSw(Math.sin(f) * 0.3); } break; }
    case 'lift': { av.torso.p[1] = g.ty * (0.85 + 0.15 * k); flap(1.2 + Math.sin(t * 30) * 0.3, 0); legSw(0); break; }
    case 'win': { const j = Math.abs(Math.sin(t * 7 + ph)); av.body.p[1] = j * 0.15 * Math.max(0, 1 - (st.age || 0) / 4); flap(1.1 + Math.sin(t * 22) * 0.6, 0); setR(av.neck, -0.3, 0, 0); setR(av.head, -0.4, Math.sin(t * 4) * 0.3, 0); legSw(0); break; }
    case 'sad': { flap(0.02, 0); legSw(0); setR(av.neck, 0.5, 0, 0); setR(av.head, 0.4, Math.sin(t * 2.4 + ph) * 0.3, 0); break; }
    case 'lose': { flap(1.4 + Math.sin(t * 26) * 0.6, 0); legSw(Math.sin(t * 15) * 0.5); setR(av.head, 0, 0, Math.sin(t * 5) * 0.4); break; }
    case 'cheer': { flap(0.9 + Math.sin(t * 20 + ph) * 0.5, 0); av.body.p[1] = Math.abs(Math.sin(t * 7 + ph)) * 0.05; break; }
    default: flap(0.1, 0); legSw(0);
  }
}

function poseRex(av, mode, t, k, ph, st) {
  setR(av.body); av.body.p[1] = 0; av.torso.p[1] = 0.52; setR(av.torso); setR(av.neck); setR(av.head); setR(av.jaw);
  const Lg = av.legs;
  const leg = (i, x, kn) => { setR(Lg[i].hip, x, 0, 0); setR(Lg[i].kn, kn, 0, 0); };
  const shake = (mode === 'pull' || mode === 'push' || mode === 'lift') ? Math.sin(t * 30 + ph * 7) * 0.02 : 0;
  let tailY = Math.sin(t * 1.4 + ph) * 0.12, tailX = 0;
  av.torso.s[1] = 1 + Math.sin(t * 1.8 + ph) * 0.01;
  switch (mode) {
    case 'idle': case 'ride': case 'ready': case 'cheer': setR(av.head, Math.sin(t * 0.8) * 0.06, Math.sin(t * 0.5 + ph) * 0.3, 0); av.jaw.r[0] = Math.max(0, Math.sin(t * 0.9 + ph) - 0.7) * 1.2; leg(0, 0, 0); leg(1, 0, 0); break;
    case 'pull': av.torso.r[0] = -0.25 + shake; leg(0, -0.6, 0.4); leg(1, 0.1, 0.3); av.jaw.r[0] = 0.15; tailX = 0.3; break;
    case 'push': av.torso.r[0] = 0.3 + shake; setR(av.head, 0.3, 0, 0); leg(0, -0.6, 0.7); leg(1, 0.5, 0.2); av.jaw.r[0] = 0.4; tailX = -0.2; break;
    case 'run': { const f = t * 8 + ph, s = Math.sin(f); av.body.p[1] = Math.abs(Math.cos(f)) * 0.03; leg(0, s * 0.6, Math.max(0, -Math.cos(f)) * 0.8); leg(1, -s * 0.6, Math.max(0, Math.cos(f)) * 0.8); av.torso.r[0] = 0.15; av.jaw.r[0] = 0.5; tailY = s * 0.15; break; }
    case 'lift': { const kk = ease(clamp(k, 0, 1)); av.torso.p[1] = 0.52 * (0.85 + 0.15 * kk); leg(0, -0.4 * (1 - kk), 0.6 * (1 - kk)); leg(1, -0.4 * (1 - kk), 0.6 * (1 - kk)); break; }
    case 'win': av.torso.r[0] = -0.35; setR(av.head, -0.6, 0, 0); av.jaw.r[0] = 0.75 + Math.sin(t * 20) * 0.1; leg(0, 0, 0); leg(1, 0, 0); tailY = Math.sin(t * 6) * 0.3; break;
    case 'sad': av.torso.r[0] = 0.12; setR(av.head, 0.35, Math.sin(t * 2.2 + ph) * 0.25, 0); av.jaw.r[0] = 0.05; leg(0, 0, 0); leg(1, 0, 0); tailX = -0.3; break;
    case 'lose': av.jaw.r[0] = 0.6; setR(av.head, 0, 0, Math.sin(t * 5) * 0.3); leg(0, Math.sin(t * 10) * 0.4, 0.3); leg(1, -Math.sin(t * 10) * 0.4, 0.3); break;
    default: leg(0, 0, 0); leg(1, 0, 0);
  }
  for (const a of av.arms) setR(a.sh, -0.6 + Math.sin(t * 6 + a.s) * (mode === 'win' || mode === 'lose' ? 0.6 : 0.1), 0, 0);
  av.tail.forEach((s, i) => setR(s, tailX * 0.2 + 0.04, tailY * (i + 1) * 0.5, 0));
}

function poseAnt(av, mode, t, k, ph, st) {
  setR(av.body); av.body.p[1] = 0; av.torso.p[1] = 0.42; setR(av.torso); setR(av.head);
  const busy = mode === 'run' || mode === 'pull' || mode === 'push' || mode === 'lift' ? 1 : 0.25;
  const f = t * (mode === 'run' ? 22 : 12) + ph;
  for (const l of av.legs) setR(l.hip, Math.sin(f + l.i * 2.1 + (l.s > 0 ? Math.PI : 0)) * 0.35 * busy, (l.i - 1) * 0.5 * l.s, l.s * 1.0);
  if (mode === 'pull') av.torso.r[0] = -0.2;
  if (mode === 'lift') { av.torso.p[1] = 0.42 * (0.85 + 0.15 * k); }
  if (mode === 'win') { av.body.p[1] = Math.abs(Math.sin(t * 8 + ph)) * 0.25; }
  if (mode === 'lose') av.body.r[2] = Math.PI * 0.9;
  setR(av.head, Math.sin(t * 2 + ph) * 0.1, Math.sin(t * 1.4 + ph) * 0.3, 0);
}

/*
 * 3D portrait thumbnails for the picker, rendered once per fighter with a small offscreen engine
 * and handed out as blob: URLs (no image files to download).
 *
 *   thumb(e, { pose: 'idle' | 'win', size }) -> Promise<string url>
 *
 * Cached in Cache Storage by a hash of the look: bump AVATAR_REV when avatars.js changes how a look is drawn.
 */
const AVATAR_REV = 'a3';
import { Engine, Node, MAT, disc, lin, updateWorld } from './gl.js';
import { makeAvatar } from './avatars.js';

let eng = null, cv = null;
const cache = new Map();
const queue = [];
let busy = false;
const startAt = performance.now() + 450; // let the arena draw its first frames first
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const FLOOR = disc(40);

function engine() {
  if (eng) return eng;
  cv = document.createElement('canvas');
  eng = new Engine(cv, { shadowSize: 512, preserve: true });
  return eng;
}

function draw(e, { pose = 'idle', size = 200, yaw = 0.55, t = 0.35 } = {}) {
  const E = engine();
  if (E.lost) return Promise.resolve(null); // never cache a blank portrait
  E.setSize(size, size, 1);
  const scene = new Node();
  scene.add(new Node(FLOOR, lin('#241e5e'), MAT.ground).scl(30, 1, 30));
  const av = makeAvatar(e, { seed: 3 });
  av.root.r[1] = yaw;
  scene.add(av.root);
  av.pose({ mode: pose, t, k: 1, age: 0.4, phase: 0, face: pose === 'win' ? 'happy' : undefined });
  // frame what is drawn (an elephant's head and ears rise above H): the posed figure's box, parts in front count nearer
  updateWorld(av.root);
  const lo = [0, 0, 0], hi = [0, 0, 0], w = (n) => {
    if (n.geo && n.visible) for (let k = 0; k < 3; k++) { const c = n.world[12 + k], e = Math.hypot(n.world[k], n.world[4 + k], n.world[8 + k]); lo[k] = Math.min(lo[k], c - e); hi[k] = Math.max(hi[k], c + e); }
    n.children.forEach(w);
  };
  w(av.root);
  const H = hi[1], L = hi[0] - lo[0], span = Math.max(H, L) * 1.12;
  const fov = 0.5, dist = (span * 0.6) / Math.tan(fov / 2) + hi[2];
  const target = [(lo[0] + hi[0]) / 2, H * 0.54, 0]; // the tile zooms 5-14% and lifts on hover
  const el = 0.1;
  E.render(scene, {
    eye: [target[0] + Math.sin(0.08) * dist, target[1] + Math.sin(el) * dist, Math.cos(0.08) * dist], target, fov, near: 0.01, far: dist * 6 + 40,
    sky: { top: [0.2, 0.15, 0.48], bot: [0.09, 0.07, 0.26], glow: [0.42, 0.26, 0.78], glowAt: [0.5, 0.62] },
    light: { dir: norm([-0.5, 1, 0.8]), col: [1.5, 1.42, 1.32] },
    amb: { sky: [0.3, 0.32, 0.52], ground: [0.14, 0.1, 0.17] }, rim: [0.7, 0.75, 1.4],
    fog: { col: [0.035, 0.025, 0.12], near: dist * 1.1, far: dist * 3.2 }, exposure: 1.0,
    shadow: { center: [0, 0, 0], radius: Math.max(H, L) * 1.1 + 0.3 }
  });
  return new Promise((res) => cv.toBlob((b) => res(b), 'image/webp', 0.9));
}

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
const STORE = 'cl-thumbs-1';
function storeKey(e, o) {
  const look = hash(AVATAR_REV + JSON.stringify(e.look) + e.h + e.len + e.wid);
  return `${location.origin}/__thumb/${e.id}-${o.pose || 'idle'}-${o.size || 200}-${look}.webp`;
}
async function fromStore(k) {
  try { if (!window.caches) return null; const r = await (await caches.open(STORE)).match(k); return r ? await r.blob() : null; } catch { return null; }
}
function toStore(k, blob) {
  try { if (window.caches && blob) caches.open(STORE).then((c) => c.put(k, new Response(blob, { headers: { 'content-type': 'image/webp' } }))).catch(() => {}); } catch { /* storage unavailable */ }
}

function pump() {
  if (busy || !queue.length) return;
  const wait = startAt - performance.now();
  if (wait > 0) { setTimeout(pump, wait); return; }
  busy = true;
  const job = queue.shift();
  const go = () => draw(job.e, job.o).then((blob) => { toStore(job.k, blob); job.resolve(blob ? URL.createObjectURL(blob) : ''); busy = false; pump(); }).catch((err) => { job.reject(err); busy = false; pump(); });
  (window.requestIdleCallback || ((f) => setTimeout(f, 16)))(go, { timeout: 120 });
}

/** Queue a portrait; same fighter + pose + size is rendered once. */
export function thumb(e, o = {}) {
  const key = `${e.id}|${o.pose || 'idle'}|${o.size || 200}`;
  if (cache.has(key)) return cache.get(key);
  const k = storeKey(e, o);
  const p = fromStore(k).then((b) => (b ? URL.createObjectURL(b) : new Promise((resolve, reject) => { queue.push({ e, o, k, resolve, reject }); pump(); })));
  cache.set(key, p);
  return p;
}
/** Move a fighter's portraits to the front of the queue (the one the user is looking at). */
export function prioritize(e) {
  const i = queue.findIndex((j) => j.e === e);
  if (i > 0) queue.unshift(...queue.splice(i, 1));
}

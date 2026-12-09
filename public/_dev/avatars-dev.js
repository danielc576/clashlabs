// Dev only: every avatar in a grid. ?mode=pull&t=1.2&ids=man,gorilla&cols=8&yaw=0.5
import { Engine, Node, MAT, disc, lin } from '../assets/js/gl.js';
import { makeAvatar } from '../assets/js/avatars.js';
import { ROSTER, byId } from '../assets/js/data.js';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'idle';
const T = q.get('t') ? +q.get('t') : null;
const ids = q.get('ids') ? q.get('ids').split(',') : ROSTER.map((e) => e.id);
const cols = +(q.get('cols') || 8);
const yaw = +(q.get('yaw') || 0.45);
const zoom = +(q.get('zoom') || 1);
const cv = document.getElementById('c');
const eng = new Engine(cv);
const scene = new Node();
const floor = new Node(disc(64), lin('#1b1f4a'), MAT.ground).scl(60, 1, 60);
scene.add(floor);
const avs = ids.map((id, i) => {
  const av = makeAvatar(byId[id], { seed: i, hat: q.get('hat') === '1' });
  const c = i % cols, r = Math.floor(i / cols);
  av.root.at((c - (cols - 1) / 2) * 2.6, 0, -r * 3.2);
  av.root.r[1] = yaw;
  scene.add(av.root);
  return av;
});
const rows = Math.ceil(ids.length / cols);
function frame(now) {
  const t = T ?? now / 1000;
  for (const av of avs) av.pose({ mode, t, k: 1, age: 1 });
  const w = innerWidth, h = innerHeight;
  eng.setSize(w, h, Math.min(2, devicePixelRatio));
  const span = cols * 2.6;
  const cz = -(rows - 1) * 1.6;
  eng.render(scene, {
    eye: [0, span * 0.42 * zoom + 0.6, cz + span * 0.85 * zoom + 1], target: [0, 0.8, cz - 0.5], fov: 0.7,
    sky: { top: [0.16, 0.18, 0.45], bot: [0.05, 0.06, 0.16], glow: [0.25, 0.2, 0.6], glowAt: [0.5, 0.6] },
    light: { dir: norm([-0.45, 1, 0.75]), col: [1.45, 1.38, 1.3] },
    amb: { sky: [0.27, 0.3, 0.46], ground: [0.13, 0.1, 0.15] }, rim: [0.45, 0.55, 1.1],
    fog: { col: [0.004, 0.005, 0.03], near: span * 1.2, far: span * 3 }, exposure: 1.0,
    shadow: { center: [0, 0, cz], radius: span * 0.75 }
  });
  if (T === null) requestAnimationFrame(frame);
  else document.body.dataset.ready = '1';
}
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
requestAnimationFrame(frame);

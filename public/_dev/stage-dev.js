// Dev only: ?a=man&na=100&b=gorilla&nb=1&t=tug&at=3.2 (at = freeze at that timeline second; omit to play live)
import { Stage, festive } from '../assets/js/stage.js';
import '../assets/js/stage-fight.js'; // lazy in the app; loaded up front here so frozen frames are complete
import '../assets/js/stage-wall.js';
import { simulate } from '../assets/js/physics.js';
import { byId } from '../assets/js/data.js';

const q = new URLSearchParams(location.search);
const A = { e: byId[q.get('a') || 'man'], n: +(q.get('na') || 1) };
const B = { e: byId[q.get('b') || 'gorilla'], n: +(q.get('nb') || 1) };
const test = q.get('t') || 'tug';
const at = q.get('at');
const idle = q.has('idle');
const cv = document.getElementById('c');
const st = new Stage(cv, { manual: at !== null, festive: festive(), onEvent: (k) => console.log('event', k) });
st.setSize(innerWidth, innerHeight);
st.setMatch(A, B, test);
const res = simulate(test, A, B);
window.st = st; window.res = res;
if (at !== null) {
  if (!idle) { st.play(res); }
  // step to the requested time so the camera and events settle deterministically
  const T = +at;
  for (let t = 0; t <= T; t += 1 / 30) st.renderAt(t);
  st.renderAt(T);
  document.body.dataset.ready = '1';
} else if (!idle) setTimeout(() => st.play(res), 1200);
addEventListener('resize', () => st.setSize(innerWidth, innerHeight));

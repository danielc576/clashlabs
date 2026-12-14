// Every 2D fighter: ?pose=idle|a|b|hurt|win &mod=pan &side=A|B &ids=man,croc
import { CAST, withMod } from '../assets/js/memes.js';
import { portrait } from '../assets/js/sprites.js';
const q = new URLSearchParams(location.search), ids = (q.get('ids') || '').split(',').filter(Boolean);
for (const e of CAST.filter((x) => !ids.length || ids.includes(x.id))) {
  const f = document.createElement('figure'), cv = document.createElement('canvas'); cv.width = cv.height = 260;
  f.append(cv, e.name); document.getElementById('g').append(f);
  portrait(cv, withMod(e, q.get('mod') || 'normal'), { pose: q.get('pose') || 'idle', side: q.get('side') || 'A' });
}
document.body.dataset.ready = '1';

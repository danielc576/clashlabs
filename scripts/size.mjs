// First-visit gzip bytes as deployed (after strip.mjs): index.html, its CSS and scripts, and every static import they reach.
//   node scripts/size.mjs        budget: 110,000 bytes. Lazy modules (explain.js, stage-fight.js, unlock.js, sfx.js) don't count.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { stripJs, stripCss, stripHtml } from './strip.mjs';

const BUDGET = 110000;
const root = fileURLToPath(new URL('../public/', import.meta.url));
const html = fs.readFileSync(root + 'index.html', 'utf8');
const files = new Set(['index.html']);
for (const m of html.matchAll(/(?:src|href)="(assets\/[^"]+\.(?:js|css|svg))"/g)) files.add(m[1]);
const queue = [...files].filter((f) => f.endsWith('.js'));
while (queue.length) {
  const f = queue.pop(), s = fs.readFileSync(root + f, 'utf8');
  for (const m of s.matchAll(/^import[^'"]*['"](\.[^'"]+)['"]/gm)) { const g = path.posix.join(path.posix.dirname(f), m[1]); if (!files.has(g)) { files.add(g); queue.push(g); } }
}
const strip = { '.js': stripJs, '.css': stripCss, '.html': stripHtml };
let raw = 0, tot = 0;
for (const f of files) {
  const src = fs.readFileSync(root + f, 'utf8'), fn = strip[path.extname(f)];
  const a = zlib.gzipSync(src, { level: 9 }).length, b = zlib.gzipSync(fn ? fn(src) : src, { level: 9 }).length;
  raw += a; tot += b;
  console.log(String(b).padStart(7), String(a).padStart(7), f);
}
console.log(String(tot).padStart(7), String(raw).padStart(7), `TOTAL (deployed, source); budget ${BUDGET}: ${tot <= BUDGET ? 'ok' : 'OVER'}`);
process.exitCode = tot <= BUDGET ? 0 : 1;

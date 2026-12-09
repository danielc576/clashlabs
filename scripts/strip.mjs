// Deploy step: strip comments and indentation from the built site's JS, CSS and HTML (in place). Zero dependencies.
//   node scripts/strip.mjs <dir>        the deploy workflow runs it on public/ after build.mjs
//   node scripts/strip.mjs <dir> --check   prints the gzip saving and changes nothing
// It refuses the repo's own public/ outside CI: the HTML comments there are build markers and the JS comments are docs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const KEYWORDS = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await']);

/** JS without comments, leading indentation or blank lines. Strings, templates and regex literals pass through untouched. */
export function stripJs(src) {
  let out = '', i = 0, line = '', prev = ''; // prev: the last significant character or word, to tell a regex from a division
  const tpl = []; // brace depth at each open template's ${
  let depth = 0;
  const n = src.length;
  const flush = () => { const t = line.replace(/[ \t]+$/, ''); if (t) out += t + '\n'; line = ''; };
  const emit = (s) => { line += s; };
  const regexOk = () => !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || KEYWORDS.has(prev);
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\r') { i++; continue; }
    if (c === '\n') { flush(); i++; continue; }
    if ((c === ' ' || c === '\t') && !line) { i++; continue; } // indentation
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) throw new Error('unterminated comment');
      const nl = src.slice(i, end).includes('\n');
      i = end + 2;
      if (nl) flush(); else if (line && !/\s$/.test(line)) emit(' ');
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n') throw new Error('newline in string at ' + j); j++; }
      emit(src.slice(i, j + 1)); i = j + 1; prev = c; continue;
    }
    if (c === '`' || (c === '}' && tpl.length && tpl[tpl.length - 1] === depth)) {
      // a template literal, or the rest of one after a ${…} closes
      if (c === '}') tpl.pop();
      let j = i + 1;
      for (;;) {
        if (j >= n) throw new Error('unterminated template');
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { j++; break; }
        if (src[j] === '$' && src[j + 1] === '{') { j += 2; tpl.push(depth); break; }
        j++;
      }
      const raw = src.slice(i, j).replace(/\r/g, '');
      const parts = raw.split('\n'); // a template's newlines and spaces are content: keep them
      emit(parts[0]);
      for (let k = 1; k < parts.length; k++) { out += line + '\n'; line = parts[k]; }
      i = j; prev = src[j - 1] === '{' ? '{' : '`'; continue;
    }
    if (c === '/' && regexOk()) {
      let j = i + 1, cls = false;
      while (j < n) {
        const ch = src[j];
        if (ch === '\\') { j += 2; continue; }
        if (ch === '\n') throw new Error('newline in regex at ' + i);
        if (cls) { if (ch === ']') cls = false; } else if (ch === '[') cls = true; else if (ch === '/') break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++; // flags
      emit(src.slice(i, j)); i = j; prev = 'x'; continue;
    }
    if (/[A-Za-z0-9_$]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
      const w = src.slice(i, j);
      emit(w); i = j; prev = w; continue;
    }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    emit(c);
    if (c !== ' ' && c !== '\t') prev = c;
    i++;
  }
  flush();
  if (tpl.length) throw new Error('unbalanced template');
  return out;
}

/** CSS without comments, indentation or blank lines. */
export function stripCss(src) {
  let out = '', i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) throw new Error('unterminated comment'); i = e + 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    out += c; i++;
  }
  return out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n') + '\n';
}

/** HTML without comments (the build has already filled its markers). */
export const stripHtml = (src) => src.replace(/<!--(?!\[if)[\s\S]*?-->/g, '').replace(/\n[ \t]*\n+/g, '\n');

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dir = process.argv[2], check = process.argv.includes('--check');
  if (!dir) { console.error('usage: node scripts/strip.mjs <dir> [--check]'); process.exit(1); }
  const own = path.resolve(fileURLToPath(new URL('../public', import.meta.url)));
  if (!check && path.resolve(dir) === own && !process.env.CI) { console.error('refusing to strip the source tree outside CI: copy public/ somewhere and strip the copy'); process.exit(1); }
  const fns = { '.js': stripJs, '.mjs': stripJs, '.css': stripCss, '.html': stripHtml };
  let before = 0, after = 0, count = 0;
  for (const f of walk(dir)) {
    const fn = fns[path.extname(f)];
    if (!fn) continue;
    const src = fs.readFileSync(f, 'utf8');
    let res;
    try { res = fn(src); } catch (e) { console.error(`${f}: ${e.message}`); process.exit(1); }
    before += zlib.gzipSync(src).length; after += zlib.gzipSync(res).length; count++;
    if (!check) fs.writeFileSync(f, res);
  }
  console.log(`${check ? 'would strip' : 'stripped'} ${count} files: ${(before / 1024).toFixed(1)} KB -> ${(after / 1024).toFixed(1)} KB gzip`);
}

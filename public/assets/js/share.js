/*
 * Share artifacts: deep links, a 1080×1350 result card (PNG) and a vertical 1080×1920 video clip
 * rendered by a second 3D stage and composited with titles, all on the user's device.
 */
import { Stage, INTRO, FACE, festive } from './stage.js';
import { thumb } from './thumbs.js';
import { TESTS, fmtCount } from './physics.js';
// explain.js loads lazily with the first fight; the app hands it over before any card or video is made
let explain = null;
export function useText(m) { explain = m.explain; }
import { Sound } from './audio.js';

export const RED = '#ff4757', BLUE = '#2e9bff', GOLD = '#ffd23f';
const INK = '#0b0c22';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
export const SITE_ROOT = new URL('../../', import.meta.url);
/** Brand strings for the canvas, set from SITE_CONFIG. */
export const BRAND = { name: 'ClashLabs', domain: 'clashlabs', tagline: 'Who would win? Physics decides.' };
export function setBrand(b) { Object.assign(BRAND, b); }

export function matchSlug(a, b) {
  return a < b ? `${a}-vs-${b}` : `${b}-vs-${a}`;
}
export function shareUrl(st, extra = {}) {
  const base = (window.SITE_CONFIG && window.SITE_CONFIG.siteUrl) || SITE_ROOT.href;
  const u = new URL(`vs/${matchSlug(st.a, st.b)}/`, base.endsWith('/') ? base : base + '/');
  u.searchParams.set('a', st.a); u.searchParams.set('na', String(st.na));
  u.searchParams.set('b', st.b); u.searchParams.set('nb', String(st.nb));
  u.searchParams.set('t', st.t);
  for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined) u.searchParams.set(k, String(v));
  return u.href;
}

// ------------------------------------------------------------------ 2D helpers
function wrap(c, text, maxW) {
  const words = text.split(/\s+/), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function fitFont(c, text, weight, size, maxW, italic = false) {
  const f = (s) => `${italic ? 'italic ' : ''}${weight} ${s}px ${FONT}`;
  c.font = f(size);
  const w = c.measureText(text).width;
  if (w > maxW) { size = size * maxW / w; c.font = f(size); }
  return size;
}
function outlined(c, text, x, y, col, size, maxW, { weight = 900, italic = false, stroke = INK, sw = 0.16 } = {}) {
  c.save();
  const s = fitFont(c, text, weight, size, maxW || 1e9, italic);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = Math.max(4, s * sw); c.strokeStyle = stroke; c.strokeText(text, x, y);
  c.fillStyle = col; c.fillText(text, x, y);
  c.restore();
  return s;
}
function panel(c, x, y, w, h, r, fill, stroke, lw = 4) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}
function bg(c, W, H) {
  const g = c.createRadialGradient(W / 2, H * 0.35, 50, W / 2, H * 0.4, H * 0.9);
  g.addColorStop(0, '#34247a'); g.addColorStop(0.55, '#171542'); g.addColorStop(1, '#09091f');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
function loadImg(url) {
  return new Promise((res) => { if (!url) { res(null); return; } const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
}
const titleOf = (s) => (s.n === 1 ? s.e.short : `${fmtCount(s.n)} ${s.e.plural}`).toUpperCase();

// ------------------------------------------------------------------ result card
/** Draws the result card with 3D portraits; resolves the canvas. */
export async function renderCard(res, extra = {}) {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  bg(c, W, H);
  const { A, B } = res.sides;
  const ex = explain(res);
  const test = TESTS.find((t) => t.id === res.test);
  const [imA, imB] = await Promise.all([A, B].map((s, i) => thumb(s.e, { pose: res.winner === (i ? 'B' : 'A') ? 'win' : res.winner === 'draw' ? 'idle' : 'lose', size: 460 }).then(loadImg)));
  outlined(c, 'WHO WOULD WIN?', W / 2, 74, GOLD, 60, W - 120, { italic: true });
  c.font = `900 34px ${FONT}`;
  const tl = `${test.emoji}  ${test.name.toUpperCase()}  ·  ${test.formula}`;
  const tw = c.measureText(tl).width + 70;
  panel(c, W / 2 - tw / 2, 118, tw, 62, 31, '#fff');
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tl, W / 2, 150);
  const box = (s, im, x, col, won) => {
    c.save();
    c.shadowColor = col; c.shadowBlur = won ? 50 : 0;
    panel(c, x, 214, 470, 520, 40, '#1d1a52', col, won ? 10 : 5);
    c.restore();
    c.save(); c.beginPath(); c.roundRect(x + 6, 220, 458, 508, 35); c.clip();
    if (im) c.drawImage(im, x - 20, 214, 510, 510);
    const g = c.createLinearGradient(0, 560, 0, 734); g.addColorStop(0, 'rgba(8,8,28,0)'); g.addColorStop(1, 'rgba(8,8,28,0.95)');
    c.fillStyle = g; c.fillRect(x, 540, 470, 200);
    c.restore();
    outlined(c, titleOf(s), x + 235, 680, col, 54, 430, { italic: true });
    if (won) { panel(c, x + 150, 196, 170, 46, 23, GOLD, INK); c.fillStyle = INK; c.font = `900 26px ${FONT}`; c.fillText('👑 WINNER', x + 235, 220); }
  };
  box(A, imA, 50, RED, res.winner === 'A');
  box(B, imB, 560, BLUE, res.winner === 'B');
  outlined(c, 'VS', W / 2, 474, GOLD, 92, 200, { italic: true });
  // stamp
  const col = res.winner === 'A' ? RED : res.winner === 'B' ? BLUE : GOLD;
  c.save(); c.translate(W / 2, 830); c.rotate(-0.04);
  const s = fitFont(c, ex.headline + '!', 900, 100, 900, true);
  const w = c.measureText(ex.headline + '!').width;
  panel(c, -w / 2 - 44, -s * 0.8, w + 88, s * 1.6, 30, col, INK, 8);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 10; c.strokeStyle = INK; c.lineJoin = 'round';
  c.strokeText(ex.headline + '!', 0, 6); c.fillStyle = '#fff'; c.fillText(ex.headline + '!', 0, 6);
  c.restore();
  let y = 930;
  const line = extra.tipping || ex.verdict;
  c.font = `800 40px ${FONT}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'top';
  const lines = wrap(c, line, 920).slice(0, 3);
  lines.forEach((l, i) => c.fillText(l, W / 2, y + i * 52));
  y += lines.length * 52 + 34;
  if (extra.scorecard) {
    const n = extra.scorecard.length, gap = 12, bw = Math.min(140, Math.floor((W - 80 - (n - 1) * gap) / n)), x0 = W / 2 - (n * bw + (n - 1) * gap) / 2;
    extra.scorecard.forEach((r, i) => {
      const t = TESTS[i], x = x0 + i * (bw + gap);
      const cc = r.winner === 'A' ? RED : r.winner === 'B' ? BLUE : '#5a5f8f';
      const small = bw < 100; // 12 tests: emoji-only chips
      panel(c, x, y, bw, small ? 84 : 100, 22, cc, t.id === res.test ? '#fff' : null, 5);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `900 40px ${FONT}`; c.fillText(t.emoji, x + bw / 2, y + (small ? 42 : 40));
      if (!small) { c.font = `800 ${bw < 130 ? 19 : 22}px ${FONT}`; c.fillText(t.short.toUpperCase(), x + bw / 2, y + 80); }
    });
  }
  outlined(c, BRAND.name.toUpperCase(), W / 2, H - 92, GOLD, 58, W - 200, { italic: true });
  c.font = `700 30px ${FONT}`; c.fillStyle = 'rgba(255,255,255,0.85)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(`${BRAND.tagline}  ·  ${BRAND.domain}`, W / 2, H - 40);
  return cv;
}

export function canvasBlob(cv, type = 'image/png') {
  return new Promise((r) => cv.toBlob(r, type, 0.92));
}

/** Share sheet, else download. Returns 'shared' | 'downloaded' | 'cancelled'. */
export async function deliver(blob, filename, text) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

// ------------------------------------------------------------------ video
export function videoSupported() {
  return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
}
function pickMime() {
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}
export const ACTION_WORD = { tug: 'PULL!', sumo: 'PUSH!', arm: 'GO!', lift: 'LIFT!', truck: 'HAUL!', charge: 'CHARGE!', sprint: 'GO!', seesaw: 'LET GO!', brawl: 'FIGHT!', wall: 'RUN!' };

/**
 * Record the fight as a 9:16 clip. Resolves { blob, ext }.
 * Rendering runs in real time (MediaRecorder records wall-clock), so keep the tab visible.
 */
export function recordVideo(res, { onProgress, endText, tipping, sound = true } = {}) {
  return new Promise((resolve, reject) => {
    const W = 1080, H = 1920;
    const glc = document.createElement('canvas');
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.style.cssText = 'position:fixed;left:-20px;top:0;width:10px;height:10px;opacity:0;pointer-events:none';
    document.body.appendChild(cv);
    let st;
    try {
      st = new Stage(glc, { manual: true, dpr: 1, festive: festive(), onEvent: (k, r) => soundFor(k, r, st) });
      st.setSize(W, H);
      st.setInset(470, 170);
      st.setMatch(res.sides.A, res.sides.B, res.test);
      st.play(res);
    } catch (e) { cv.remove(); reject(e); return; }
    const stream = cv.captureStream(30);
    if (sound && Sound.enabled) { const audio = Sound.tap(); if (audio) audio.getAudioTracks().forEach((t) => stream.addTrack(t)); }
    const mime = pickMime();
    let rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined); }
    catch (e) { cleanup(); reject(e); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      cleanup();
      const type = rec.mimeType || mime || 'video/webm';
      resolve({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
    };
    function cleanup() { Sound.untap(); stream.getTracks().forEach((t) => t.stop()); cv.remove(); st.dispose(); }
    const END = 2.6;
    const total = st.duration + END;
    const c = cv.getContext('2d');
    let t0 = null;
    const frame = (now) => {
      if (t0 === null) t0 = now;
      const t = (now - t0) / 1000;
      const ta = Math.min(t, st.duration);
      st.renderAt(ta);
      c.drawImage(glc, 0, 0, W, H);
      overlay(c, W, H, res, ta, st);
      if (t > st.duration) endCard(c, W, H, res, Math.min(1, (t - st.duration) / 0.35), endText, tipping);
      if (onProgress) onProgress(Math.min(1, t / total));
      if (t < total) requestAnimationFrame(frame);
      else setTimeout(() => rec.stop(), 120);
    };
    rec.start(250);
    requestAnimationFrame(frame);
  });
}

function overlay(c, W, H, res, t, st) {
  const { A, B } = res.sides;
  const test = TESTS.find((x) => x.id === res.test);
  // top title
  const g = c.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, 'rgba(8,8,28,0.75)'); g.addColorStop(1, 'rgba(8,8,28,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, 380);
  outlined(c, 'WHO WOULD WIN?', W / 2, 110, GOLD, 64, W - 120, { italic: true });
  outlined(c, titleOf(A), W / 2, 200, '#ff6b78', 76, W - 120, { italic: true });
  outlined(c, 'VS', W / 2, 262, '#fff', 40, 200, { italic: true });
  outlined(c, titleOf(B), W / 2, 322, '#59b2ff', 76, W - 120, { italic: true });
  c.font = `900 34px ${FONT}`;
  const tl = `${test.emoji}  ${test.name.toUpperCase()}  ·  ${test.formula}`;
  const tw = c.measureText(tl).width + 60;
  panel(c, W / 2 - tw / 2, 380, tw, 58, 29, '#fff');
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tl, W / 2, 410);
  // READY / action word
  const word = t < INTRO ? (t > INTRO * FACE ? 'READY?' : '') : t < INTRO + 0.9 ? ACTION_WORD[res.test] : '';
  if (word) {
    const k = t < INTRO ? Math.min(1, (t - INTRO * FACE) / 0.25) : Math.min(1, (t - INTRO) / 0.18);
    const s = 1 + (1 - k) * 1.2;
    c.save(); c.translate(W / 2, H * 0.6); c.rotate(-0.06); c.scale(s, s); c.globalAlpha = k;
    outlined(c, word, 0, 0, t < INTRO ? '#fff' : GOLD, 170, W - 100, { italic: true, sw: 0.12 });
    c.restore();
  }
  // footer watermark
  c.font = `900 44px ${FONT}`; c.fillStyle = 'rgba(255,255,255,0.9)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  outlined(c, BRAND.domain, W / 2, H - 90, '#fff', 46, W - 200);
}

function endCard(c, W, H, res, k, endText, tipping) {
  c.save();
  c.globalAlpha = k * 0.94;
  c.fillStyle = INK; c.fillRect(0, 0, W, H);
  c.globalAlpha = k;
  const ex = explain(res);
  const col = res.winner === 'A' ? RED : res.winner === 'B' ? BLUE : GOLD;
  outlined(c, ex.headline + '!', W / 2, H * 0.2, col, 140, W * 0.9, { italic: true });
  c.font = `800 56px ${FONT}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'top';
  const lines = wrap(c, tipping || ex.verdict, W * 0.84).slice(0, 4);
  lines.forEach((l, i) => c.fillText(l, W / 2, H * 0.28 + i * 72));
  const cy = Math.max(H * 0.28 + lines.length * 72 + 200, H * 0.6);
  outlined(c, 'Who would win? You decide.', W / 2, cy, '#fff', 64, W * 0.9);
  const cta = endText || `Try any matchup at ${BRAND.domain}`;
  c.font = `900 56px ${FONT}`;
  const pw = Math.min(W * 0.9, c.measureText(cta).width + 100);
  panel(c, W / 2 - pw / 2, cy + 64, pw, 112, 56, GOLD, INK, 6);
  c.fillStyle = INK; c.textBaseline = 'middle';
  fitFont(c, cta, 900, 56, pw - 70);
  c.fillText(cta, W / 2, cy + 121);
  c.restore();
}

export function soundFor(k, res, st) {
  const who = (s) => ({ id: s.e.id, n: s.n }), S = res.sides;
  if (k === 'ready') { Sound.play('ready', 1.25); Sound.play('call', { ...who(S.A), d: 0.05 }); Sound.play('call', { ...who(S.B), d: 0.6 }); }
  else if (k === 'go') Sound.play('go', { test: res.test, dur: st ? st.D + st.slowmo : 6, A: who(S.A), B: who(S.B) });
  else if (k === 'impact') Sound.play(res.test === 'lift' || res.test === 'seesaw' ? 'thud' : 'impact');
  else if (k.startsWith('hit')) { Sound.play('punch'); Sound.play('hurt', who(S[k[3] === 'A' ? 'B' : 'A'])); }
  else if (k === 'lose') Sound.play('lose', who(S[res.winner === 'A' ? 'B' : 'A']));
  else if (k.startsWith('ko')) Sound.play('ko', who(S[k[2]]));
  else if (k.startsWith('top')) Sound.play('top');
  else if (k === 'end') Sound.play(res.winner === 'none' ? 'dq' : res.winner === 'draw' ? 'draw' : res.dq ? 'dq' : 'win', S[res.winner] && who(S[res.winner]));
}

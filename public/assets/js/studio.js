/*
 * TikTok Studio: the fight you just watched as a vertical 1080×1920 clip, or as a still. Loaded on the first tap.
 * Everything is drawn and recorded on the user's device: the same seed plays again on a second arena with a headline
 * on top and the site's name under the ring, and MediaRecorder takes the canvas stream plus the SoundEngine mix.
 */
import { Arena } from './arena2d.js';
import { titleOf, FACE, END } from './clash.js';
import { SoundEngine, arenaSound } from './sound-engine.js';
import { pickMime } from './media.js';

const TAIL = 1.2; // the winner's dance after the result, so the loop doesn't cut hard
const HEAD = FACE - 0.25; // skip the face-off: a feed gives a clip about a second, and the headline already names the sides
export const CLIP_SECONDS = END + TAIL - HEAD;
const hookOf = (f) => [[titleOf(f.A).toUpperCase(), `vs ${titleOf(f.B).toUpperCase()}`], { tug: 'TUG OF WAR: WHO WINS?', seesaw: 'WHO IS HEAVIER?', sprint: 'WHO IS FASTER?', wall: 'WHO GETS UP THE WALL?' }[f.test] || 'WHO WINS?'];

/** Resolves { blob, ext }. Records in real time, so the tab has to stay visible. mount: where to show the recording. */
export function recordClip(fight, { site, mount, onProgress = () => {}, alive = () => true }) {
  return new Promise((resolve, reject) => {
    const cv = document.createElement('canvas');
    mount.append(cv);
    const arena = new Arena(cv, { manual: true, hook: hookOf(fight), watermark: site, onEvent: (k, d) => { if (k !== 'ready') arenaSound(k, d); } }); // no drum roll without the face-off
    arena.setSize(1080, 1920, 1);
    let stream, rec, stopped = false;
    const cleanup = () => { stopped = true; SoundEngine.untap(); if (stream) stream.getTracks().forEach((t) => t.stop()); cv.remove(); document.removeEventListener('visibilitychange', hidden); };
    const fail = (e) => { if (stopped) return; cleanup(); SoundEngine.stopAll(); reject(e); };
    const hidden = () => { if (document.hidden) fail(new Error('hidden')); };
    try {
      stream = cv.captureStream(30);
      const audio = SoundEngine.muted ? null : SoundEngine.tap();
      if (audio) audio.getAudioTracks().forEach((t) => stream.addTrack(t));
      const mime = pickMime();
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });
    } catch (e) { fail(e); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onerror = (e) => fail(e.error || new Error('recorder'));
    rec.onstop = () => {
      if (stopped) return;
      cleanup();
      const type = rec.mimeType || 'video/webm';
      if (!chunks.length) reject(new Error('empty')); else resolve({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
    };
    document.addEventListener('visibilitychange', hidden);
    arena.play(fight);
    SoundEngine.stopAll();
    arena.renderAt(HEAD);
    rec.start(250);
    let t0 = null;
    const frame = (now) => {
      if (stopped) return;
      if (!alive()) { fail(new Error('cancelled')); return; }
      if (t0 === null) t0 = now;
      const t = (now - t0) / 1000;
      arena.renderAt(HEAD + Math.min(t, CLIP_SECONDS));
      onProgress(Math.min(1, t / CLIP_SECONDS));
      if (t < CLIP_SECONDS) requestAnimationFrame(frame); else setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 120);
    };
    requestAnimationFrame(frame);
  });
}

/** The result as a 1080×1350 picture. */
export function poster(fight, site) {
  const cv = document.createElement('canvas'), arena = new Arena(cv, { manual: true, hook: [hookOf(fight)[0], 'WHO WON?'], watermark: site });
  arena.setSize(1080, 1350, 1);
  arena.play(fight);
  arena.renderAt(END - 0.1);
  return cv;
}

/* Files and recording: the share sheet or a download, and what this browser's MediaRecorder can write. */
export function canvasBlob(cv, type = 'image/png') {
  return new Promise((r) => cv.toBlob(r, type, 0.92));
}

const fileOf = (blob, name) => new File([blob], name, { type: blob.type.split(';')[0] }); // apps don't know "video/mp4;codecs=…"
/** Can this device hand a file to other apps? Computers can't in a useful way, so they get a download. */
export const canShareFile = (blob, name) => matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [fileOf(blob, name)] });
const iOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function sheet(blob, name) {
  try { await navigator.share({ files: [fileOf(blob, name)] }); return 'shared'; } // the file alone: with text next to it some apps drop out of the menu
  catch (e) { return e && e.name === 'AbortError' ? 'cancelled' : null; }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
/** Keep the file. On an iPhone only the share menu ("Save Video") reaches the Photos app; elsewhere it is a download. */
export async function save(blob, name) {
  return (iOS() && canShareFile(blob, name) && await sheet(blob, name)) || download(blob, name);
}
const copy = (text) => { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {}); };
/**
 * The phone's share menu, where people pick TikTok, Instagram or WhatsApp: a website can't post a video into them.
 * When the menu refuses, the file is saved instead. The caption goes on the clipboard either way.
 */
export async function share(blob, name, caption) {
  copy(caption); // not awaited: the menu has to open within the tap
  return (await sheet(blob, name)) || download(blob, name);
}
/** A download plus the caption, for computers and for phones that can't share a file. */
export function saveWithCaption(blob, name, caption) {
  copy(caption);
  return download(blob, name);
}
/** Where computers post a video. Neither takes a file from a website, so `how` says what to do with the saved one; Instagram has no address for its upload window. */
export const UPLOADS = [
  { id: 'tiktok', name: 'TikTok', url: 'https://www.tiktok.com/upload', how: 'On TikTok, pick the saved video and paste the caption.' },
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/', how: 'On Instagram, click Create (+), pick the saved video and paste the caption.' }
];
/** Facebook's own "new post" window. It takes a link, never a file. */
export const facebookUrl = (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

export function videoSupported() {
  return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
}
export function pickMime() {
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

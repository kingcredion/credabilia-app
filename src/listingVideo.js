// Listing videos: the rules a picked file must meet, and the background upload that keeps going after the Sell form closes.
// The video goes from the phone straight to Mux (see supabase/functions/listing-video); Mux shrinks it and streams it.
export const MAX_VIDEO_SECONDS = 30;
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export const posterUrl = (playbackId, width = 720) => `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.webp?width=${width}&fit_mode=preserve&time=1`;
// Safari and the iPhone/iPad apps play Mux streams themselves. Other browsers (Chrome, Android's app browser) may claim they can but fail, so they use hls.js.
export const playsStreamsNatively = (userAgent, canPlay) => !!canPlay && /iPhone|iPad|iPod|Macintosh/.test(userAgent || '') && !/Chrome\/|Chromium|Edg\/|Firefox\/|Android/.test(userAgent || '');
export const streamUrl = playbackId => `https://stream.mux.com/${encodeURIComponent(playbackId)}.m3u8`;

// Why this file cannot be a listing video, or null. duration is in seconds (NaN when the browser could not read it; the server checks again).
export function videoFileProblem(file, duration) {
  if (!file) return 'Choose a video.';
  if (!/^video\//.test(file.type || '') && !/\.(mov|mp4|m4v|webm|3gp)$/i.test(file.name || '')) return 'That file is not a video.';
  if (videoTooLong(duration)) return `That video is ${Math.round(duration)} seconds; the limit is ${MAX_VIDEO_SECONDS}. Try one quick pass: item, signature, certificate.`;
  if (file.size > MAX_VIDEO_BYTES) return `That video file is too large. Record a shorter one (up to ${MAX_VIDEO_SECONDS} seconds).`;
  return null;
}
// Too long (or too large, which almost always means too long): the fix is a shorter take, so the screen offers "Record a shorter video".
export const videoTooLong = duration => Number.isFinite(duration) && duration > MAX_VIDEO_SECONDS + 0.5;
export const needsShorterVideo = (file, duration) => videoTooLong(duration) || (!!file && file.size > MAX_VIDEO_BYTES);

export function readVideoDuration(file) {
  return new Promise(resolve => {
    try {
      const url = URL.createObjectURL(file), el = document.createElement('video');
      const done = value => { URL.revokeObjectURL(url); resolve(value); };
      el.preload = 'metadata'; el.muted = true;
      el.onloadedmetadata = () => done(el.duration);
      el.onerror = () => done(NaN);
      setTimeout(() => done(NaN), 8000);
      el.src = url;
    } catch { resolve(NaN); }
  });
}

// PUT the file to Mux's one-time link, reporting progress from 0 to 1.
export function putWithProgress(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('The upload did not finish. Try again.'));
    xhr.onerror = () => reject(new Error('The upload stopped. Check your connection and try again.'));
    xhr.send(file);
  });
}

// Uploads in progress, by listing, so the item page can show them after the Sell form has closed.
const uploads = new Map(), listeners = new Set();
const set = (listingId, state) => { uploads.set(listingId, state); for (const fn of listeners) fn(listingId, state); };
export const videoUploadFor = listingId => uploads.get(listingId) || null;
export function subscribeVideoUploads(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export async function startVideoUpload(service, listingId, file, { send = putWithProgress, wait = ms => new Promise(r => setTimeout(r, ms)), pollEvery = 4000, maxPolls = 75 } = {}) {
  set(listingId, { phase: 'uploading', progress: 0 });
  try {
    const { url } = await service.createVideoUpload(listingId);
    await send(url, file, progress => set(listingId, { phase: 'uploading', progress }));
    set(listingId, { phase: 'processing' });
    for (let i = 0; i < maxPolls; i++) {
      await wait(pollEvery);
      const { video } = await service.videoStatus(listingId);
      if (video?.status === 'ready') { set(listingId, { phase: 'ready', video }); return; }
      if (video?.status === 'errored' || video?.status === 'rejected') { set(listingId, { phase: 'errored', error: video.error || 'This video could not be used.' }); return; }
    }
    set(listingId, { phase: 'processing', slow: true });
  } catch (err) { set(listingId, { phase: 'errored', error: err.message || 'The video could not be uploaded.' }); }
}

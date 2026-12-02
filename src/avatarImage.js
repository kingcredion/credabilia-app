import { AVATAR_SIZE, AVATAR_MAX_BYTES } from './profileRules.js';

// ---- Where the square goes -----------------------------------------------------------------------------------------------------------------------
// The member drags and zooms the photo behind a square frame. The crop is described by the zoom (1 = the largest square that fits the picture, 4 = a
// quarter of that) and the centre of the square in the picture's own pixels. These functions are plain arithmetic, so they can be tested without a browser.
export const MAX_ZOOM = 4;
const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));
const sideFor = ({ imageW, imageH, zoom }) => Math.min(imageW, imageH) / Math.min(Math.max(zoom || 1, 1), MAX_ZOOM);

// Keeps the square inside the picture.
export function clampCenter({ imageW, imageH, zoom, cx, cy }) {
  const side = sideFor({ imageW, imageH, zoom });
  return { cx: clamp(cx, side / 2, imageW - side / 2), cy: clamp(cy, side / 2, imageH - side / 2) };
}

// The square to cut out of the picture: its top-left corner and its side, in the picture's pixels.
export function cropRect({ imageW, imageH, zoom, cx, cy }) {
  const side = sideFor({ imageW, imageH, zoom });
  const center = clampCenter({ imageW, imageH, zoom, cx, cy });
  return { sx: center.cx - side / 2, sy: center.cy - side / 2, side };
}

// Dragging the picture by dx, dy (screen pixels, in a frame `viewport` pixels across): the picture follows the finger, so the square moves the other way.
export function dragCenter({ imageW, imageH, zoom, cx, cy, dx, dy, viewport }) {
  const perPixel = sideFor({ imageW, imageH, zoom }) / Math.max(1, viewport);
  return clampCenter({ imageW, imageH, zoom, cx: cx - dx * perPixel, cy: cy - dy * perPixel });
}

// The first view of a picture: the middle, as large as it can be.
export const startingView = ({ imageW, imageH }) => ({ zoom: 1, cx: imageW / 2, cy: imageH / 2 });

// ---- Making the file (browser only) ---------------------------------------------------------------------------------------------------------------
export async function readAvatarBitmap(file) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } // a phone photo is turned the right way up
  catch { throw new Error('That photo could not be read. Try a different one.'); }
}

// Cuts the chosen square out of the picture and saves it as a JPEG, AVATAR_SIZE pixels across, small enough for the avatars bucket.
export async function renderAvatarBlob(bitmap, rect, { size = AVATAR_SIZE, maxBytes = AVATAR_MAX_BYTES } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, size, size); // a transparent PNG becomes white, not black
  context.drawImage(bitmap, rect.sx, rect.sy, rect.side, rect.side, 0, 0, size, size);
  for (const quality of [0.88, 0.8, 0.7, 0.55]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new Error('That photo is too large. Try a different one.');
}

// The automatic version (the middle of the picture), for anywhere that does not show the adjust screen.
export async function squareAvatarBlob(file, options) {
  const bitmap = await readAvatarBitmap(file);
  try { return await renderAvatarBlob(bitmap, cropRect({ imageW: bitmap.width, imageH: bitmap.height, ...startingView({ imageW: bitmap.width, imageH: bitmap.height }) }), options); }
  finally { bitmap.close?.(); }
}

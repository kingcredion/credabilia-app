// Quality check for a Photoroom cutout: how much of the picture is still there?
// When the subject is unclear (a close-up of a hologram on a large framed photo, say) the cutout can keep only a small patch and make everything
// else see-through, so the listing's main photo turns into a blur. We read the PNG's alpha channel and measure the share of pixels that stayed opaque.
// Reads 8-bit RGBA / gray+alpha PNGs (what Photoroom returns). Anything else returns null, meaning "cannot judge" -- the caller keeps its old behaviour.
// A copy of this file lives in ../retry-background-removal/ (each function deploys as its own bundle); tests/cutoutQuality.test.js keeps them identical.

// Below this the cutout is treated as a failure and the original photo is kept. Measured on real listings: the distorted one kept 4.4% of its pixels,
// and the 32 healthy main photos kept 10.4% (a signed baseball, genuinely small) up to 84%. A tiny item caught by mistake just keeps its original photo.
export const MIN_KEPT_SHARE = 0.07;
export const MAX_PIXELS = 8_000_000; // listing photos are resized to 1800 px on the longest side before upload (about 2.4 million pixels)

export async function keptShare(png, {alphaThreshold = 128} = {}) {
  try {
    const b = png instanceof Uint8Array ? png : new Uint8Array(png);
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (b.length < 33 || sig.some((v, i) => b[i] !== v)) return null;
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 8, width = 0, height = 0, depth = 0, colorType = -1, interlace = 0; const idat = [];
    while (o + 8 <= b.length) {
      const len = view.getUint32(o), type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      if (type === 'IHDR') { width = view.getUint32(o + 8); height = view.getUint32(o + 12); depth = b[o + 16]; colorType = b[o + 17]; interlace = b[o + 20]; }
      else if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
      else if (type === 'IEND') break;
      o += 12 + len;
    }
    if (!width || !height || depth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 4)) return null;
    if (width * height > MAX_PIXELS) return null; // very large: decoding could exceed the function's time budget, so do not judge it (same as before this check existed)
    const channels = colorType === 6 ? 4 : 2, stride = width * channels;
    const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    if (raw.length < (stride + 1) * height) return null;
    let prev = new Uint8Array(stride), cur = new Uint8Array(stride), kept = 0;
    for (let y = 0; y < height; y++) {
      const base = y * (stride + 1), filter = raw[base];
      for (let x = 0; x < stride; x++) {
        const rawByte = raw[base + 1 + x], a = x >= channels ? cur[x - channels] : 0, up = prev[x], c = x >= channels ? prev[x - channels] : 0;
        let v;
        if (filter === 0) v = rawByte;
        else if (filter === 1) v = rawByte + a;
        else if (filter === 2) v = rawByte + up;
        else if (filter === 3) v = rawByte + ((a + up) >> 1);
        else if (filter === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v = rawByte + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); }
        else return null;
        cur[x] = v & 255;
      }
      for (let x = channels - 1; x < stride; x += channels) if (cur[x] >= alphaThreshold) kept++;
      [prev, cur] = [cur, prev];
    }
    return kept / (width * height);
  } catch { return null; }
}

export const cutoutIsTooSmall = share => share !== null && share !== undefined && share < MIN_KEPT_SHARE;

// Photoroom hands the picture back at its original size, so an item photographed from a little way off is left floating in empty see-through
// space and shows up tiny. This cuts the empty margin away and keeps a thin border. When there is little to cut, or the PNG is one we cannot
// read, the picture comes back exactly as it was.
export async function trimCutout(png, {alphaThreshold = 16, padding = 0.03} = {}) {
  const b = png instanceof Uint8Array ? png : new Uint8Array(png);
  try {
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (b.length < 33 || sig.some((v, i) => b[i] !== v)) return b;
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 8, width = 0, height = 0, depth = 0, colorType = -1, interlace = 0; const idat = [], color = [];
    while (o + 8 <= b.length) {
      const len = view.getUint32(o), type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      if (type === 'IHDR') { width = view.getUint32(o + 8); height = view.getUint32(o + 12); depth = b[o + 16]; colorType = b[o + 17]; interlace = b[o + 20]; }
      else if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
      else if (type === 'iCCP' || type === 'sRGB' || type === 'gAMA' || type === 'cHRM') color.push(b.subarray(o, o + 12 + len));
      else if (type === 'IEND') break;
      o += 12 + len;
    }
    if (!width || !height || depth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 4)) return b;
    if (width * height > MAX_PIXELS) return b;
    const channels = colorType === 6 ? 4 : 2, stride = width * channels;
    const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    if (raw.length < (stride + 1) * height) return b;
    const pixels = new Uint8Array(stride * height);
    let left = width, right = -1, top = height, bottom = -1;
    for (let y = 0; y < height; y++) {
      const base = y * (stride + 1), filter = raw[base], row = y * stride;
      if (filter > 4) return b;
      for (let x = 0; x < stride; x++) {
        const a = x >= channels ? pixels[row + x - channels] : 0, up = y ? pixels[row - stride + x] : 0, c = y && x >= channels ? pixels[row - stride + x - channels] : 0;
        pixels[row + x] = (raw[base + 1 + x] + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? up : filter === 3 ? (a + up) >> 1 : paeth(a, up, c))) & 255;
      }
      for (let px = 0; px < width; px++) {
        if (pixels[row + px * channels + channels - 1] < alphaThreshold) continue;
        if (px < left) left = px;
        if (px > right) right = px;
        if (y < top) top = y;
        bottom = y;
      }
    }
    if (right < 0) return b; // nothing visible at all
    const pad = Math.round(Math.max(right - left + 1, bottom - top + 1) * padding);
    const x0 = Math.max(0, left - pad), x1 = Math.min(width, right + 1 + pad), y0 = Math.max(0, top - pad), y1 = Math.min(height, bottom + 1 + pad);
    const w = x1 - x0, h = y1 - y0;
    if (w * h > width * height * 0.9) return b; // little to gain
    const rowBytes = w * channels, out = new Uint8Array((rowBytes + 1) * h);
    for (let y = 0; y < h; y++) {
      const from = (y0 + y) * stride + x0 * channels, to = y * (rowBytes + 1);
      out[to] = 4;
      for (let x = 0; x < rowBytes; x++) {
        const a = x >= channels ? pixels[from + x - channels] : 0, up = y ? pixels[from - stride + x] : 0, c = y && x >= channels ? pixels[from - stride + x - channels] : 0;
        out[to + 1 + x] = (pixels[from + x] - paeth(a, up, c)) & 255;
      }
    }
    const packed = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const header = new Uint8Array(13), head = new DataView(header.buffer);
    head.setUint32(0, w); head.setUint32(4, h); header[8] = 8; header[9] = colorType;
    const parts = [new Uint8Array(sig), chunk('IHDR', header), ...color, chunk('IDAT', packed), chunk('IEND', new Uint8Array(0))];
    const file = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
    let at = 0; for (const part of parts) { file.set(part, at); at += part.length; }
    return file;
  } catch { return b; }
}

function paeth(a, up, c) {
  const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) { crc ^= out[i]; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  view.setUint32(8 + data.length, (crc ^ 0xffffffff) >>> 0);
  return out;
}

// The app icon for the phone apps (1.0.7+): the crowned C on green jersey mesh with memorabilia in the corners.
// Run with: node scripts/generate-jersey-app-icons.js
// Source: public/brand/app-icons/credabilia-app-icon-jersey-v1.webp (1024x1024, never overwritten). Writes the iPhone icon and every Android size.
import sharp from 'sharp';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'public/brand/app-icons/credabilia-app-icon-jersey-v1.webp');
const RES = path.join(ROOT, 'android/app/src/main/res');
const IOS = path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
// Android launcher sizes in px: the square/round icon is 48dp, the adaptive foreground layer 108dp.
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const square = size => sharp(SRC).resize(size, size, { kernel: 'lanczos3' }).flatten({ background: '#3a6c3b' });

// iPhone: one 1024 icon with no transparency (Apple rejects alpha); iOS rounds the corners itself.
await square(1024).removeAlpha().png({ compressionLevel: 9 }).toFile(IOS);

for (const [name, scale] of Object.entries(DENSITIES)) {
  const icon = Math.round(48 * scale), layer = Math.round(108 * scale);
  // Older Android launchers: the whole picture, square and round.
  await square(icon).png().toFile(path.join(RES, `mipmap-${name}`, 'ic_launcher.png'));
  const circle = Buffer.from(`<svg width="${icon}" height="${icon}"><circle cx="${icon / 2}" cy="${icon / 2}" r="${icon / 2}"/></svg>`);
  await square(icon).composite([{ input: circle, blend: 'dest-in' }]).png().toFile(path.join(RES, `mipmap-${name}`, 'ic_launcher_round.png'));
  // Adaptive icons show only the middle 72dp of the 108dp layer, cut to the phone's shape. The art is drawn at 80dp so it fills
  // the visible part edge to edge while the crown and C stay well inside even a circle mask.
  const art = Math.round(80 * scale), pad = Math.floor((layer - art) / 2);
  const inner = await square(art).png().toBuffer();
  await sharp({ create: { width: layer, height: layer, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inner, left: pad, top: pad }]).png().toFile(path.join(RES, `mipmap-${name}`, 'ic_launcher_foreground.png'));
}
console.log('App icons written.');

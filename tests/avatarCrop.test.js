import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAX_ZOOM, clampCenter, cropRect, dragCenter, startingView} from '../src/avatarImage.js';

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} vs ${expected}`);

test('the first view is the largest centred square', () => {
  const tall = {imageW: 1000, imageH: 3000}, wide = {imageW: 4000, imageH: 1000};
  assert.deepEqual(cropRect({...tall, ...startingView(tall)}), {sx: 0, sy: 1000, side: 1000});
  assert.deepEqual(cropRect({...wide, ...startingView(wide)}), {sx: 1500, sy: 0, side: 1000});
  assert.deepEqual(cropRect({imageW: 800, imageH: 800, ...startingView({imageW: 800, imageH: 800})}), {sx: 0, sy: 0, side: 800});
});

test('zooming shrinks the square (never past the maximum) and keeps it inside the picture', () => {
  const picture = {imageW: 1000, imageH: 3000};
  const zoomed = cropRect({...picture, zoom: 2, cx: 500, cy: 1500});
  assert.deepEqual(zoomed, {sx: 250, sy: 1250, side: 500});
  assert.equal(cropRect({...picture, zoom: 99, cx: 500, cy: 1500}).side, 1000 / MAX_ZOOM, 'the maximum zoom');
  assert.equal(cropRect({...picture, zoom: 0.2, cx: 500, cy: 1500}).side, 1000, 'cannot zoom out past the whole picture');
  // a centre that would push the square off the picture is brought back
  assert.deepEqual(clampCenter({...picture, zoom: 2, cx: -50, cy: 99999}), {cx: 250, cy: 3000 - 250});
  const edge = cropRect({...picture, zoom: 2, cx: -50, cy: 99999});
  assert.ok(edge.sx >= 0 && edge.sy >= 0 && edge.sx + edge.side <= 1000 && edge.sy + edge.side <= 3000);
});

test('dragging moves the picture with the finger: the square moves the opposite way, and stops at the edges', () => {
  const picture = {imageW: 1000, imageH: 3000, zoom: 1, cx: 500, cy: 1500};
  // frame is 250 px across and shows 1000 picture pixels, so 4 picture pixels per screen pixel; dragging down 25 screen px shows 100 px higher up
  const down = dragCenter({...picture, dx: 0, dy: 25, viewport: 250});
  near(down.cy, 1400, 'drag down shows the part above'); near(down.cx, 500, 'sideways does nothing when the picture is exactly as wide as the square');
  const up = dragCenter({...picture, dx: 0, dy: -25, viewport: 250}); near(up.cy, 1600, 'drag up shows the part below');
  const farUp = dragCenter({...picture, dx: 0, dy: -100000, viewport: 250}); near(farUp.cy, 2500, 'stops at the bottom edge');
  const farDown = dragCenter({...picture, dx: 0, dy: 100000, viewport: 250}); near(farDown.cy, 500, 'stops at the top edge');
  // zoomed in, a drag covers less of the picture
  const zoomed = dragCenter({imageW: 1000, imageH: 3000, zoom: 2, cx: 500, cy: 1500, dx: 25, dy: 0, viewport: 250});
  near(zoomed.cx, 450, 'at 2x, 25 screen px is 50 picture px');
});

test('the profile editor opens the adjust screen for a chosen photo instead of cutting the middle out', () => {
  const editor = readFileSync(new URL('../src/ProfileEditor.jsx', import.meta.url), 'utf8');
  const cropper = readFileSync(new URL('../src/AvatarCropper.jsx', import.meta.url), 'utf8');
  assert.ok(editor.includes('<AvatarCropper file={pendingPhoto}') && editor.includes('onSave={savePhoto}'));
  assert.ok(!editor.includes('squareAvatarBlob'), 'no automatic crop on choosing');
  for (const piece of ['onPointerDown', 'onKeyDown', 'type="range"', 'Use this photo', 'renderAvatarBlob(bitmap, cropRect(']) assert.ok(cropper.includes(piece), piece);
});

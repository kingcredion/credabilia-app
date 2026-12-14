// A background cutout keeps the original picture size, so the item must be trimmed out of the empty space around it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {trimCutout} from '../supabase/functions/remove-background/cutoutQuality.js';

// An 830 x 1800 see-through picture with a solid, patterned block in the middle -- the shape of the photo that showed up tiny.
function cutout(width, height, box, options = {}) {
  const png = new PNG({width, height});
  png.data.fill(0);
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) png.data.set([x % 251, y % 241, (x + y) % 239, 255], (y * width + x) * 4);
  return new Uint8Array(PNG.sync.write(png, options));
}

test('empty space around the item is cut away, keeping a thin border and every pixel of the item', async () => {
  for (const filterType of [0, 1, 2, 3, 4]) {
    const out = PNG.sync.read(Buffer.from(await trimCutout(cutout(830, 1800, {x: 60, y: 500, w: 706, h: 800}, {filterType}))));
    assert.deepEqual([out.width, out.height], [754, 848], 'filter ' + filterType);
    for (const [x, y] of [[0, 0], [353, 424], [705, 799], [13, 777]]) {
      const at = ((y + 24) * out.width + x + 24) * 4;
      assert.deepEqual([...out.data.subarray(at, at + 4)], [(x + 60) % 251, (y + 500) % 241, (x + y + 560) % 239, 255]);
    }
    assert.equal(out.data[3], 0, 'the border stays see-through');
  }
});

test('a picture that is already tight, completely empty, or not a PNG comes back untouched', async () => {
  const tight = cutout(200, 200, {x: 2, y: 2, w: 196, h: 196});
  assert.equal(await trimCutout(tight), tight);
  const empty = cutout(200, 200, {x: 0, y: 0, w: 0, h: 0});
  assert.equal(await trimCutout(empty), empty);
  const jpeg = new Uint8Array([255, 216, 255, 224, 0, 16]);
  assert.equal(await trimCutout(jpeg), jpeg);
});

test('only the new site asks for trimming, so installed apps keep the positions their signature crop relies on', async () => {
  const {readFileSync} = await import('node:fs');
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.ok(read('../supabase/functions/remove-background/handler.js').includes('body.trim===true ? await trimCutout(result) : result'));
  assert.ok(read('../src/service.js').includes("body:{path,trim:true}"));
  assert.ok(read('../src/App.jsx').includes('cropSignatureFromPhoto(await original || currentPhoto.url,result.signature.box)'));
  assert.ok(read('../supabase/functions/retry-background-removal/handler.js').includes('await trimCutout(result)'));
});

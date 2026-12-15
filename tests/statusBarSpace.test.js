import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const css = (await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('pages outside the main screens start below the phone status bar, so the strip under the clock never covers their buttons', () => {
  assert.match(css, /body::before\{content:"";position:fixed;top:0;left:0;right:0;height:var\(--safe-top\)/, 'the strip');
  assert.match(css, /body:has\(\.sell-page,\.dealer-page,\.legal-page\)\{padding-top:var\(--safe-top\)\}/, 'and the room left for it');
});

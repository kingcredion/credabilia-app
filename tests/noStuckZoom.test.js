import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = name => readFile(new URL('../src/' + name, import.meta.url), 'utf8').then(text => text.replace(/\r\n/g, '\n'));

test('tapping a text box never zooms the app in: 16px letters on touch screens, and no automatic zoom in the phone apps', async () => {
  const css = await read('styles.css'), main = await read('main.jsx'), html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(css, /@media \(hover:none\) and \(pointer:coarse\),\(max-width:900px\)\{input:not\([^{]*\),textarea,select,\[contenteditable=true\]\{font-size:16px!important\}\}/);
  assert.match(main, /if \(window\.Capacitor\?\.isNativePlatform\?\.\(\)\) document\.querySelector\('meta\[name="viewport"\]'\)\?\.setAttribute\('content', '[^']*maximum-scale=1, viewport-fit=cover'\)/);
  assert.doesNotMatch(html, /maximum-scale|user-scalable/, 'people can still pinch to zoom on the website');
});

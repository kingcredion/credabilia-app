import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('King\'s Collection items on the home page float above the gold stand and never cover it', async () => {
  const css = (await readFile(new URL('../src/discover.css', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const rule = css.match(/\.discover-card\.is-kings \.discover-photo > \* \{([^}]*)\}/)[1];
  const pct = name => Number(rule.match(new RegExp(`(?:^|[\\s;])${name}: ([\\d.]+)%`))[1]);
  // the background is stretched to the box, and the stand's top surface starts 77% of the way down it
  assert.match(css, /kings-collection-display-background-v1\.webp'\) center \/ 100% 100% no-repeat/);
  assert.ok(pct('top') + pct('height') <= 77, 'the item ends above the stand');
  assert.ok(pct('left') > 0 && pct('left') * 2 + pct('width') === 100, 'centered over the stand');
});

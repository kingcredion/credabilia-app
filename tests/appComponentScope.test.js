import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseSync, traverse } from '@babel/core';

// A production build can succeed with an undefined component in a conditional
// branch. This broke signed listings when only AuditQueue could see the notice.
test('App.jsx resolves every JSX component in its own scope, including signed listing views', async () => {
  const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const ast = parseSync(source, {
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: ['jsx'] },
  });
  const missing = [];
  traverse(ast, {
    JSXOpeningElement(path) {
      let tag = path.node.name;
      while (tag.type === 'JSXMemberExpression') tag = tag.object;
      if (/^[A-Z]/.test(tag.name) && !path.scope.hasBinding(tag.name)) {
        missing.push(`${tag.name} at line ${tag.loc.start.line}`);
      }
    },
  });
  assert.deepEqual(missing, [], 'Out-of-scope components: ' + missing.join(', '));
});

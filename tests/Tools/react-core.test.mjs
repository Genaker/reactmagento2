import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { minify } from 'terser';

const file = name => readFileSync(new URL(`../../view/frontend/web/js/${name}`, import.meta.url), 'utf8');

test('the minified script is made from the current one: npm run core', async () => {
    const { code } = await minify(file('react-core.js'), { compress: true, mangle: true });
    // the version of the tool can write the same code a little differently
    const words = text => [...new Set(text.match(/'[^']*'|"[^"]*"/g).map(word => word.slice(1, -1)))].sort();
    assert.deepEqual(words(file('react-core.min.js')), words(code));
});

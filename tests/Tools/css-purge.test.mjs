import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { moveUrls, purge, removeClasses, removeFonts, safelist } from '../../css-purge.js';

const run = (plugin, css) => postcss([plugin]).process(css, { from: undefined }).css;
const page = html => [{ raw: html, extension: 'html' }];

test('rules that no page uses go, the others stay', async () => {
    const { css } = await purge('.used{color:red}.unused{color:blue}@media (min-width:1px){.unused{color:blue}}', { content: page('<p class="used"></p>') });
    assert.match(css, /\.used/);
    assert.doesNotMatch(css, /unused|@media/);
});

test('the text of a page is not a class', async () => {
    const { css } = await purge('.price{color:red}.sale{color:red}', { content: page('<p class="price">sale</p>') });
    assert.match(css, /price/);
    assert.doesNotMatch(css, /sale/);
});

test('names of the safelist stay without a page that uses them', async () => {
    const { css } = await purge('.modal-popup{color:red}.other{color:red}', { content: page('<p></p>'), options: { safelist: ['/^modal/'] } });
    assert.match(css, /modal-popup/);
    assert.doesNotMatch(css, /other/);
    assert.deepEqual(safelist(['active', '/^nav-/']), ['active', /^nav-/]);
});

test('!important is kept', async () => {
    assert.match((await purge('.a{color:red!important}', { content: page('<p class="a"></p>') })).min, /!important/);
});

test('an ignored class goes, but not a longer name or the other selectors of the rule', () => {
    const css = run(removeClasses(['.debug-*']), '.debug-box{a:b}.my-debug-box{a:b}.debug-x,.keep{a:b}');
    assert.equal(css, '.my-debug-box{a:b}.keep{a:b}');
});

test('only the given fonts go', () => {
    const css = run(removeFonts(['Open Sans']), "@font-face{font-family:'Open Sans'}@font-face{font-family:'luma-icons'}");
    assert.equal(css, "@font-face{font-family:'luma-icons'}");
});

test('addresses are moved with the file', () => {
    assert.equal(run(moveUrls('theme/'), 'a{b:url("../images/x.svg")}i{b:url(data:x)}'), 'a{b:url("theme/images/x.svg")}i{b:url(data:x)}');
});

test('the command writes both files, and nothing without pages', () => {
    const folder = mkdtempSync(join(tmpdir(), 'purge-'));
    const tool = fileURLToPath(new URL('../../css-purge.js', import.meta.url));
    try {
        writeFileSync(join(folder, 'a.css'), '.used{color:red}.unused{color:red}');
        writeFileSync(join(folder, 'page.html'), '<p class="used"></p>');
        execFileSync('node', [tool, '--css', 'a.css', '--path', 'page.html', '--output', 'b.css'], { cwd: folder });
        assert.match(readFileSync(join(folder, 'b.css'), 'utf8'), /used/);
        assert.equal(readFileSync(join(folder, 'b.min.css'), 'utf8'), '.used{color:red}');
        assert.throws(() => execFileSync('node', [tool, '--css', 'a.css'], { cwd: folder, stdio: 'pipe' }), /no pages/);
    } finally {
        rmSync(folder, { recursive: true });
    }
});

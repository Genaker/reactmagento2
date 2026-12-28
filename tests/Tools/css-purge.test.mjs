import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('every kind of address keeps its file', () => {
    const moved = (url, base = 'theme/en_US/') => run(moveUrls(base), `a{b:url(${url})}`).slice(8, -2);
    assert.equal(moved('../images/x.svg?v=1#icon'), 'theme/en_US/images/x.svg?v=1#icon');
    assert.equal(moved('x.svg'), 'theme/en_US/css/x.svg');
    assert.equal(moved('./x.svg'), 'theme/en_US/css/x.svg');
    assert.equal(moved('../../de_DE/x.svg'), 'theme/de_DE/x.svg');
    assert.equal(moved('"../My_Module/images/a b.svg"'), '"theme/en_US/My_Module/images/a b.svg"');
    // the CSS of a store lies one folder deeper
    assert.equal(moved('../images/x.svg', '../theme/en_US/'), '../theme/en_US/images/x.svg');
    assert.equal(moved('../images/x.svg', 'https://cdn.test/theme/'), 'https://cdn.test/theme/images/x.svg');
    for (const url of ['/x.svg', '//cdn.test/x.svg', 'https://cdn.test/x.svg', 'data:image/png;base64,AA==', '#filter']) {
        assert.equal(moved(url), url);
    }
    assert.equal(run(moveUrls('theme/'), 'a{b:url(../x.png),url("../y.png")}'), 'a{b:url(theme/x.png),url("theme/y.png")}');
    assert.equal(run(moveUrls('theme/'), '@import url("../x.css");'), '@import url("theme/x.css");');
    assert.equal(run(moveUrls('theme/'), '@font-face{src:url("../fonts/x.woff2") format("woff2")}'),
        '@font-face{src:url("theme/fonts/x.woff2") format("woff2")}');
});

test('the files of the module have only addresses of the theme, the same ones in both forms', () => {
    const folder = fileURLToPath(new URL('../../pub/static/', import.meta.url));
    const settings = JSON.parse(readFileSync(new URL('../../purge.json', import.meta.url), 'utf8'));
    const addresses = file => [...readFileSync(folder + file, 'utf8').matchAll(/url\(\s*['"]?([^'")]+)/g)]
        .map(match => match[1]).filter(url => !url.startsWith('data:'));
    const files = readdirSync(folder).filter(file => file.endsWith('.css') && !file.endsWith('.min.css'));
    assert.ok(files.length >= 5);
    for (const file of files) {
        assert.deepEqual(addresses(file).filter(url => !url.startsWith(settings.defaults.options.urlBase)), [], file);
        assert.deepEqual([...new Set(addresses(file.replace('.css', '.min.css')))].sort(), [...new Set(addresses(file))].sort(), file);
    }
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

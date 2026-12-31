import { test, expect } from '@playwright/test';
import { pages } from './shop.js';

const shown = ['home', 'category', 'configurable', 'simple', 'search'];

/** Files of CSS that hold back the first picture of the page */
const blocking = page => page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.renderBlockingStatus === 'blocking' && /\.css/.test(entry.name))
    .map(entry => entry.name.split('/').pop()));

for (const name of shown) {
    test(`${name}: only the optimised CSS blocks the page`, async ({ page, isMobile }) => {
        const response = await page.goto(pages[name]);
        const files = await blocking(page);
        // What the shop answered, to see why a page came with the CSS of the theme
        const answer = JSON.stringify({
            url: page.url(), status: response.status(), action: response.headers()['action-name'], cache: response.headers()['x-magento-cache-debug'],
            cookies: (await page.context().cookies()).map(cookie => `${cookie.name}=${cookie.value.slice(0, 12)}`),
            title: await page.title(), links: await page.locator('link[rel=stylesheet]').evaluateAll(links => links.map(link => link.href.split('/').pop())),
        });
        expect(files.length, `${files.join()} ${answer}`).toBeLessThanOrEqual(isMobile ? 1 : 2);
        expect(files.filter(file => /calendar|uppy|gallery/.test(file))).toEqual([]);
    });
}

test('the scripts stand after the content @deferred', async ({ request }) => {
    const html = await (await request.get(pages.category)).text();
    expect(html.indexOf('requirejs/require.js')).toBeGreaterThan(html.indexOf('products-grid'));
    expect(html.indexOf('requirejs/require.js')).toBeLessThan(html.indexOf('</body>'));
});

test('the full CSS comes after the page and does not change what is optimised', async ({ page }) => {
    const styles = [];
    page.on('request', request => request.resourceType() === 'stylesheet' && styles.push(request.url()));
    await page.goto(`${pages.category}?full-css=false`);
    const optimised = await page.locator('.page-header').boundingBox();
    expect(styles.filter(url => /luma\/.*styles-m/.test(url))).toEqual([]);

    await page.goto(`${pages.category}?full-css=true`);
    await expect.poll(() => styles.filter(url => /luma\/.*styles-m/.test(url)).length).toBe(1);
    expect((await blocking(page)).filter(file => file.startsWith('styles-m'))).toEqual([]);
    await page.waitForFunction(() => [...document.querySelectorAll('link[data-full-css][href]')].every(link => link.sheet));
    const full = await page.locator('.page-header').boundingBox();
    expect(Math.abs(full.height - optimised.height), 'height of the header').toBeLessThanOrEqual(2);
});

for (const name of [...shown, 'login']) {
    test(`${name}: every address in the CSS has its file`, async ({ page }) => {
        await page.goto(pages[name]);
        const sheets = await page.evaluate(() => [
            ...[...document.querySelectorAll('link[rel=stylesheet][href], link[data-full-css]')]
                .map(link => ({ base: link.href || link.dataset.fullCss })),
            ...[...document.querySelectorAll('style')].map(style => ({ base: location.href, css: style.textContent })),
        ]);
        const files = new Map();
        for (const { base, css } of sheets.filter(sheet => new URL(sheet.base).host === new URL(page.url()).host)) {
            const answer = css === undefined ? await page.request.get(base) : null;
            expect(answer ? answer.status() : 200, base).toBe(200);
            // the address counts from the file that has it
            for (const [, url] of (css ?? await answer.text()).matchAll(/url\(\s*['"]?((?!data:|#)[^'")]+)/g)) {
                files.set(new URL(url, base).href, base);
            }
        }
        expect(files.size).toBeGreaterThan(0);
        const broken = await Promise.all([...files].map(async ([url, base]) => {
            const answer = await page.request.get(url);
            // a shop can answer with a page instead of an error
            return answer.ok() && !/html/.test(answer.headers()['content-type']) ? null : `${answer.status()} ${url} from ${base}`;
        }));
        expect(broken.filter(Boolean)).toEqual([]);
        // the icons of the header come from the font of the theme
        await expect.poll(() => page.evaluate(() => [...document.fonts]
            .some(font => /luma-icons/i.test(font.family) && font.status === 'loaded'))).toBe(true);
    });
}

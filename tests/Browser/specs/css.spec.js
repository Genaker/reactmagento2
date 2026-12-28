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

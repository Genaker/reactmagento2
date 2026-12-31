import { test, expect } from '@playwright/test';
import { pages } from './shop.js';

// Blocks whose place shows whether a rule is missing in the optimised CSS
const blocks = ['.page-header', '.panel.header', '.header.content', '.logo img', '.minisearch', '.minicart-wrapper', '.nav-sections', '.navigation',
    '.breadcrumbs', '.page-title', '.columns', '.column.main', '.sidebar-main', '.toolbar-products', '.products-grid .product-item',
    '.product-info-main', '.product-info-price', '.product.media', '.box-tocart', '.product.data.items', '.block.related', '.block.upsell',
    '.page-footer', '.footer.content', '.form-login', '.form-create-account', '.footer .block.newsletter'];

const places = async (page, path, cookie) => {
    await page.context().addCookies([{ name: 'css-react', value: cookie, url: new URL('/', page.url()).href }]);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    return page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
        const element = [...document.querySelectorAll(selector)].find(e => e.offsetParent !== null || e.getClientRects().length);
        const box = element && element.getBoundingClientRect();
        return [selector, box && box.width && box.height ? [box.x, box.y + scrollY, box.width, box.height].map(Math.round) : 'hidden'];
    })), blocks);
};

for (const name of ['home', 'category', 'configurable', 'simple', 'search', 'login', 'register']) {
    test(`${name} looks the same with the optimised CSS`, async ({ page }) => {
        // The optimised files have no Open Sans on purpose, so both pages are drawn without it
        await page.route(/opensans/i, route => route.abort());
        await page.goto('robots.txt');
        const theme = await places(page, pages[name], 'false');
        const optimised = await places(page, pages[name], 'true');
        const different = blocks.filter(block => {
            const [a, b] = [theme[block], optimised[block]];
            return a === 'hidden' || b === 'hidden' ? a !== b : a.some((value, index) => Math.abs(value - b[index]) > 3);
        }).map(block => `${block}: ${theme[block]} -> ${optimised[block]}`);
        expect(different).toEqual([]);
    });
}

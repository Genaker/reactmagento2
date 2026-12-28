// Saves the pages as the browser shows them, for css-purge.js: node snapshots.mjs <folder>
import { chromium, devices } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'fs';

const shop = process.env.SHOP_URL || 'http://127.0.0.1:8080/';
const folder = process.argv[2] || '../../content';
const pages = {
    'home-page': '', 'category-list': 'women/tops-women/jackets-women.html', 'category-filter': 'women/tops-women.html?p=2&climate=205',
    'category-parent': 'women.html', 'search-page': 'catalogsearch/result/?q=jacket', 'search-empty': 'catalogsearch/result/?q=zzzzzz',
    'product-configurable': 'chaz-kangeroo-hoodie.html', 'product-simple': 'joust-duffle-bag.html',
    'product-discount': 'strive-shoulder-pack.html', 'category-sale': 'gear/bags.html',
    'product-bundle': 'sprite-yoga-companion-kit.html', 'product-grouped': 'set-of-sprite-yoga-straps.html',
    'login-page': 'customer/account/login/', 'register-page': 'customer/account/create/', 'cms-page': 'privacy-policy-cookie-restriction-mode',
    'cms-missing': 'there-is-no-such-page',
};
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
const jobs = [];
for (const view of [{ viewport: { width: 1280, height: 900 } }, devices['Pixel 7']]) {
    for (const removed of ['false', 'true']) {
        jobs.push(async () => {
            const context = await browser.newContext(view);
            const { hostname } = new URL(shop);
            await context.addCookies([
                { name: 'js-junk', value: removed, domain: hostname, path: '/' },
                { name: 'css-react', value: 'false', domain: hostname, path: '/' },
            ]);
            const page = await context.newPage();
            const kind = `${view.isMobile ? 'phone' : 'desktop'}-${removed === 'true' ? 'removed' : 'deferred'}`;
            // With a product in the cart the pages have the mini cart
            await page.goto(new URL('joust-duffle-bag.html', shop).href, { waitUntil: 'networkidle' });
            await page.locator('#product-addtocart-button').click();
            await page.waitForTimeout(3000);
            for (const [name, path] of Object.entries(pages)) {
                await page.goto(new URL(path, shop).href, { waitUntil: 'networkidle' });
                writeFileSync(`${folder}/${name}-${kind}.html`, await page.content());
            }
            // Open parts have classes that a closed page does not
            await page.goto(new URL(pages['category-list'], shop).href, { waitUntil: 'networkidle' });
            await page.locator('.action.showcart').click();
            await page.waitForTimeout(500);
            writeFileSync(`${folder}/common-cart-${kind}.html`, await page.content());
            if (view.isMobile) {
                for (const [name, selector] of [['menu', '.action.nav-toggle'], ['search', '[data-role="minisearch-label"]'], ['filter', '.block.filter [data-role="title"]']]) {
                    await page.reload({ waitUntil: 'networkidle' });
                    await page.locator(selector).first().click();
                    await page.waitForTimeout(500);
                    writeFileSync(`${folder}/common-${name}-${kind}.html`, await page.content());
                }
            }
            await context.close();
        });
    }
}
await Promise.all(jobs.map(job => job()));
await browser.close();

import { test, expect } from '@playwright/test';
import { pages, watch } from './shop.js';

for (const [name, path] of Object.entries(pages)) {
    test(`${name} opens without errors`, async ({ page }) => {
        const problems = watch(page);
        const response = await page.goto(path);
        expect(response.status()).toBe(200);
        await page.waitForTimeout(500);
        expect(problems).toEqual([]);
        await expect(page.locator('.page-header')).toBeVisible();
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(wide, 'the page is wider than the screen').toBeLessThanOrEqual(1);
    });
}

for (const name of ['home', 'category', 'configurable', 'simple', 'search', 'register']) {
    test(`${name} has no scripts of Magento @removed`, async ({ page }) => {
        const scripts = [];
        page.on('request', request => request.resourceType() === 'script' && scripts.push(request.url()));
        await page.goto(pages[name]);
        expect(scripts.filter(url => /require|jquery|knockout|mage\//.test(url))).toEqual([]);
        expect(await page.locator('script[type="text/x-magento-init"]').count()).toBe(0);
    });
}

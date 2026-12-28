// What a visitor does between the pages
import { test, expect } from '@playwright/test';
import { addSimple, open, pages, watch } from './shop.js';

// The number of products, or their price without the scripts of Magento
const FULL = /[1-9]/;
const counter = page => page.locator('.minicart-wrapper .counter-number');

test('the pages of a list lead to other products and back', async ({ page }) => {
    const problems = watch(page);
    const names = () => page.locator('.products-grid .product-item-link').allInnerTexts();
    await open(page, `women/tops-women.html?product_list_limit=12`);
    const first = await names();
    await page.locator('.pages a.page:visible').filter({ hasText: '2' }).first().click();
    await expect(page).toHaveURL(/[?&]p=2/);
    const second = await names();
    expect(second.length).toBeGreaterThan(0);
    expect(second.filter(name => first.includes(name))).toEqual([]);
    await page.goBack();
    await expect(page).not.toHaveURL(/[?&]p=2/);
    expect(await names()).toEqual(first);
    expect(problems).toEqual([]);
});

test('a chosen order stays when a filter is added', async ({ page }) => {
    await open(page, `${pages.category}?product_list_order=price`);
    const filter = page.locator('.filter-options-item').filter({ hasText: 'Climate' });
    const link = await filter.locator('a').first().getAttribute('href');
    await open(page, link);
    await expect(page).toHaveURL(/product_list_order=price/);
    await expect(page.locator('[data-role="sorter"]').first()).toHaveValue('price');
    await expect(page.locator('.filter-current, .filter-actions').first()).toBeAttached();
});

test('an address that does not exist answers 404 with a working page', async ({ page }) => {
    const problems = watch(page);
    const response = await open(page, 'there-is-no-such-page.html');
    expect(response.status()).toBe(404);
    await expect(page.locator('.page-header')).toBeVisible();
    await expect(page.locator('h1')).toBeVisible();
    expect(problems.filter(problem => !/there-is-no-such-page/.test(problem))).toEqual([]);
});

test('the counter is right after the back button', async ({ page }) => {
    await open(page, '');
    await addSimple(page);
    await expect(counter(page)).toHaveText(FULL);
    await page.goBack();
    await page.waitForLoadState('load');
    await expect(counter(page)).toHaveText(FULL);
});

test('the second tab shows the cart of the first one after a reload', async ({ page, context }) => {
    const second = await context.newPage();
    await open(second, '');
    await addSimple(page);
    await open(second, '');
    await expect(counter(second)).toHaveText(FULL);
});

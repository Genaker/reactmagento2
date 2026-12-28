import { test, expect } from '@playwright/test';
import { open, ready, pages, section } from './shop.js';

const names = page => page.locator('.products-grid .product-item-link').allTextContents().then(all => all.map(name => name.trim()));

test('the sort order changes and changes back', async ({ page }) => {
    await open(page, pages.category);
    await page.locator('#sorter').first().selectOption('name');
    await expect(page).toHaveURL(/product_list_order=name/);
    await ready(page);
    const ascending = await names(page);
    expect(ascending).toEqual([...ascending].sort());

    await page.locator('[data-role="direction-switcher"]').first().click();
    await expect(page).toHaveURL(/product_list_dir=desc/);
    await ready(page);
    const descending = await names(page);
    expect(descending).toEqual([...descending].sort().reverse());

    await page.locator('[data-role="direction-switcher"]').first().click();
    // Magento leaves the direction out when it is the default one
    await expect(page).not.toHaveURL(/product_list_dir=desc/);
    expect(await names(page)).toEqual(ascending);
});

test('the number of products on a page changes', async ({ page }) => {
    await open(page, 'women/tops-women.html');
    const limiter = page.locator('#limiter').last();
    await limiter.selectOption('24');
    await expect(page).toHaveURL(/product_list_limit=24/);
    await expect(page.locator('.products-grid .product-item')).toHaveCount(24);
});

test('a new order starts at the first page @removed', async ({ page }) => {
    await open(page, 'women/tops-women.html?p=2');
    await page.locator('#sorter').first().selectOption('price');
    await expect(page).toHaveURL(/product_list_order=price/);
    expect(new URL(page.url()).searchParams.get('p')).toBeNull();
});

test('a filter leaves only its products', async ({ page }) => {
    await open(page, pages.category);
    const before = Number(await page.locator('.toolbar-amount .toolbar-number').last().textContent());
    await page.locator('.filter-options-title').filter({ hasText: 'Climate' }).first().click();
    const link = page.locator('.filter-options-item').filter({ hasText: 'Climate' }).locator('.item a').first();
    await expect(link).toBeVisible();
    const count = Number((await link.locator('.count').textContent()).match(/\d+/)[0]);
    await link.click();
    await expect(page.locator('.filter-current .item')).toHaveCount(1);
    expect(count).toBeLessThanOrEqual(before);
    await expect(page.locator('.toolbar-amount .toolbar-number').last()).toHaveText(String(count));
});

test('a color changes the picture in the list', async ({ page }) => {
    await open(page, pages.category);
    const item = page.locator('.product-item').filter({ has: page.locator('.swatch-option.color:nth-child(2)') }).first();
    const image = item.locator('img.product-image-photo');
    const before = await image.getAttribute('src');
    await item.locator('.swatch-option.color').last().click();
    await expect.poll(() => image.getAttribute('src')).not.toBe(before);
});

test('a color changes the gallery and a thumbnail the main picture', async ({ page }) => {
    await open(page, pages.configurable);
    const main = page.locator('#mImg');
    const first = await main.evaluate(image => image.currentSrc);
    await page.locator('.swatch-attribute.color .swatch-option').last().click();
    await expect.poll(() => main.evaluate(image => image.currentSrc)).not.toBe(first);
    await open(page, pages.simple);
    const src = await main.evaluate(image => image.currentSrc);
    const thumbs = page.locator('#product-gallery .thumb');
    if (await thumbs.count() > 1) {
        await thumbs.last().click();
        await expect.poll(() => main.evaluate(image => image.currentSrc)).not.toBe(src);
    }
});

test('the tabs of a product show their text', async ({ page }) => {
    await open(page, pages.simple);
    await expect(page.locator('#description')).toBeVisible();
    await page.locator('#tab-label-reviews a, #tab-label-reviews').first().click();
    await expect(page.locator('#reviews')).toBeVisible();
    await expect(page.locator('#description')).toBeHidden();
});

test('the search of the header finds products', async ({ page }) => {
    await open(page, '');
    await page.locator('#search').fill('duffle');
    await page.locator('#search').press('Enter');
    await expect(page).toHaveURL(/catalogsearch\/result\/\?q=duffle/);
    await expect(page.locator('.product-item-link').first()).toBeVisible();
});

test('only one submenu is open @removed', async ({ page }) => {
    await open(page, '');
    const tops = page.locator('.navigation .level0.parent > a.level-top');
    // The part of the link beside its text opens the submenu
    const toggle = async link => link.evaluate(a => a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    await toggle(tops.nth(0));
    await expect(page.locator('.navigation .level0.parent > .submenu').nth(0)).toHaveCSS('display', 'block');
    await toggle(tops.nth(1));
    await expect(page.locator('.navigation .level0.parent > .submenu').nth(1)).toHaveCSS('display', 'block');
    await expect(page.locator('.navigation .level0.parent > .submenu').nth(0)).toHaveCSS('display', 'none');
});

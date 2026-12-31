import { test, expect } from '@playwright/test';
import { open, pages } from './shop.js';

test('the menu opens and closes', async ({ page }) => {
    await open(page, '');
    const link = page.locator('.navigation .level-top').first();
    await expect(link).not.toBeInViewport();
    await page.locator('.action.nav-toggle').click();
    await expect(link).toBeInViewport();
    await page.mouse.click(page.viewportSize().width - 10, 400);
    await expect(link).not.toBeInViewport();
});

test('the search field opens', async ({ page }) => {
    await open(page, '');
    await expect(page.locator('#search')).toBeHidden();
    await page.locator('[data-role="minisearch-label"]').click();
    await expect(page.locator('#search')).toBeVisible();
});

test('the filters open', async ({ page }) => {
    await open(page, pages.category);
    await expect(page.locator('.filter-options')).toBeHidden();
    await page.locator('.block.filter strong[data-role="title"]').click();
    await expect(page.locator('.filter-options')).toBeVisible();
});

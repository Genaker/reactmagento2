import { test, expect } from '@playwright/test';
import { open, pages, watch } from './shop.js';

test('the visitor sees that the product is in the cart', async ({ page }) => {
    await open(page, pages.simple);
    await page.locator('#product-addtocart-button').click();
    await expect(page.locator('.page.messages').getByText('You added')).toBeVisible({ timeout: 15000 });
});

test('an empty cookie of messages is no error', async ({ page, context, baseURL }) => {
    const problems = watch(page);
    await context.addCookies([{ name: 'mage-messages', value: '', url: baseURL }]);
    await open(page, pages.category);
    expect(problems).toEqual([]);
});

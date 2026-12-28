import { test, expect } from '@playwright/test';
import { open, pages, section } from './shop.js';

async function register(page, first = 'Anna') {
    await open(page, pages.register);
    const email = `react-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    await page.locator('#firstname').fill(first);
    await page.locator('#lastname').fill('Test');
    await page.locator('#email_address').fill(email);
    await page.locator('#password').fill('Test12345!x');
    await page.locator('#password-confirmation').fill('Test12345!x');
    await page.locator('form.create.account button[type="submit"], form.form-create-account button[type="submit"]').first().click();
    await expect(page).toHaveURL(/customer\/account\/?$/);
    return email;
}

test('a customer registers, sees the name once and logs out @removed', async ({ page }) => {
    await register(page);
    await open(page, '');
    const name = page.locator('.page-header .customer-name');
    await expect(name).toContainText('Welcome, Anna');
    // The same data can be loaded again, for example after a product is added to the comparison
    await page.evaluate(() => mage.loadSectionData());
    await page.waitForTimeout(500);
    expect((await name.textContent()).match(/Welcome/g)).toHaveLength(1);
    await name.click();
    const menu = page.locator('.page-header .customer-menu');
    await expect(menu).toBeVisible();
    await menu.locator('a[href*="logout"]').click();
    await page.waitForLoadState('load');
    expect((await section(page, 'customer')).firstname).toBeFalsy();
});

test('a guest sees the links to log in @removed', async ({ page }) => {
    await open(page, '');
    await expect(page.locator('#calout-m')).toHaveCSS('display', 'block');
    await expect(page.locator('#calin-m')).toHaveCSS('display', 'none');
});

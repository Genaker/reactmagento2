import { test, expect } from '@playwright/test';
import { addSimple, open, pages, section } from './shop.js';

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

async function logIn(page, email, password = 'Test12345!x') {
    await open(page, pages.login);
    const form = page.locator('.login-container form.form-login');
    await form.locator('[name="login[username]"]').fill(email);
    await form.locator('[name="login[password]"]').fill(password);
    await form.locator('button[type="submit"]').click();
}
const count = (page, name, key) => section(page, name).then(data => data[key] || 0, () => null);

test('the cart of a guest stays after the login, the next visitor does not see it', async ({ page }) => {
    const email = await register(page);
    await open(page, 'customer/account/logout/');
    await expect.poll(() => section(page, 'customer').then(data => data.firstname || '', () => null)).toBe('');
    await addSimple(page);
    await logIn(page, email);
    await expect(page).toHaveURL(/customer\/account\/?$/);
    await open(page, '');
    await expect(page.locator('.minicart-wrapper .counter-number')).toHaveText(/[1-9]/);
    await open(page, 'customer/account/logout/');
    await expect.poll(() => count(page, 'cart', 'summary_count')).toBe(0);
    await open(page, '');
    await expect(page.locator('.minicart-wrapper .counter-number')).not.toHaveText(/[1-9]/);
});

test('a wrong password is explained', async ({ page }) => {
    // after three mistakes with one address Magento asks for a CAPTCHA
    await logIn(page, `nobody-${Date.now()}@example.com`, 'Wrong12345!');
    await expect(page.locator('.page.messages')).toContainText('incorrect', { timeout: 15000 });
});

for (const [name, path, form, message] of [
    ['registration', pages.register, 'form.form-create-account', /customer\/account\/createpost/],
    ['login', pages.login, '.login-container form.form-login', /customer\/account\/loginPost/],
    ['newsletter', '', 'form.subscribe', /newsletter\/subscriber/],
]) {
    test(`an empty ${name} form is not sent`, async ({ page }) => {
        const sent = [];
        page.on('request', request => message.test(request.url()) && request.method() === 'POST' && sent.push(request.url()));
        await open(page, path);
        await page.locator(form).first().locator('button[type="submit"]').first().click();
        await page.waitForTimeout(1000);
        expect(sent).toEqual([]);
    });
}

test('the wish list of a customer: add, see beside a category, buy, remove', async ({ page }) => {
    await register(page);
    for (const path of [pages.simple, 'crown-summit-backpack.html']) {
        await open(page, path);
        // the styles of the module can hide the link, a theme can show it
        await page.locator('.product-info-main [data-action="add-to-wishlist"]').first().dispatchEvent('click');
        await expect(page).toHaveURL(/\/wishlist\//);
    }
    await expect.poll(() => section(page, 'wishlist').then(data => data.items.length, () => null)).toBe(2);
    await open(page, pages.category);
    await expect(page.locator('.block-wishlist')).toContainText('Crown Summit Backpack');
    await open(page, 'wishlist/');
    const item = page.locator('.products-grid.wishlist .product-item').filter({ hasText: 'Crown Summit Backpack' });
    await item.hover();
    await item.locator('.action.tocart').click();
    await expect.poll(() => count(page, 'cart', 'summary_count')).toBe(1);
    await expect.poll(() => section(page, 'wishlist').then(data => data.items.length, () => null)).toBe(1);
});

test('the CAPTCHA after several wrong passwords can be changed', async ({ page }) => {
    const email = `captcha-${Date.now()}@example.com`;
    for (let attempt = 0; attempt < 3; attempt++) {
        await logIn(page, email, 'Wrong12345!');
        await expect(page.locator('.page.messages')).toContainText('incorrect', { timeout: 15000 });
    }
    await open(page, pages.login);
    const image = page.locator('.login-container .captcha-img');
    await expect(image).toBeVisible();
    const old = await image.getAttribute('src');
    await page.locator('.login-container .captcha-reload').click();
    await expect(image).not.toHaveAttribute('src', old);
    await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth)).toBeGreaterThan(0);
});

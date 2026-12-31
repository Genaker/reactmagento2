import { test, expect } from '@playwright/test';
import { open, pages, watch, addSimple, section } from './shop.js';

// A form can reload the page while we ask
const inCart = (page, count) => expect.poll(() => section(page, 'cart').then(cart => cart.summary_count, () => null)).toBe(count);

// The first answer starts the session, a question before it would start another one
const submit = (page, button) => Promise.all([page.waitForResponse(/cart\/add/), button.click()]);

test('a simple product goes to the cart', async ({ page }) => {
    const problems = watch(page);
    await addSimple(page);
    expect((await section(page, 'cart')).summary_count).toBe(1);
    await page.locator('.action.showcart').click();
    await expect(page.locator('#mini-cart .product-item-name')).toContainText('Joust Duffle Bag');
    await expect(page.locator('#minicart-content-wrapper .subtotal .price').first()).toContainText('34');
    await page.locator('#btn-minicart-close').click();
    await expect(page.locator('#mini-cart')).toBeHidden();
    expect(problems).toEqual([]);
});

test('the counter shows the subtotal in the currency of the store @removed', async ({ page }) => {
    await addSimple(page);
    const subtotal = await page.evaluate(html => {
        const element = document.createElement('div');
        element.innerHTML = html;
        return element.textContent.trim();
    }, (await section(page, 'cart')).subtotal);
    await expect(page.locator('.minicart-wrapper .counter-number')).toHaveText(subtotal);
});

test('a configurable product goes to the cart with the chosen options', async ({ page }) => {
    await open(page, pages.configurable);
    const button = page.locator('#product-addtocart-button');
    await page.locator('.swatch-attribute.size .swatch-option').nth(1).click();
    await page.locator('.swatch-attribute.color .swatch-option').nth(1).click();
    await expect(button).toBeEnabled();
    const labels = await page.locator('.swatch-attribute-selected-option').allTextContents();
    await submit(page, button);
    await inCart(page, 1);
    const cart = await section(page, 'cart');
    expect(cart.items[0].options.map(option => option.value).sort()).toEqual(labels.sort());
});

test('a product goes to the cart from the category page', async ({ page }) => {
    await open(page, 'gear/bags.html');
    const item = page.locator('.product-item').filter({ has: page.locator('form[data-role="tocart-form"]') }).first();
    await item.hover();
    await submit(page, item.locator('.action.tocart'));
    await inCart(page, 1);
});

test('a click right after the page is shown adds the product @removed', async ({ page }) => {
    // The answer with the data of the visitor is late
    await page.route(/customer\/section\/load/, async route => {
        await new Promise(resolve => setTimeout(resolve, 3000));
        await route.continue().catch(() => {});
    });
    await page.goto(pages.simple, { waitUntil: 'domcontentloaded' });
    await page.locator('#product-addtocart-button').click();
    await expect(page.locator('.page.messages')).toContainText('You added', { timeout: 15000 });
});

test('the cart section has no debug data', async ({ page }) => {
    await addSimple(page);
    expect((await section(page, 'cart')).html_cart).not.toContain('<!--');
});

test('the cart page changes the quantity', async ({ page }) => {
    await addSimple(page);
    const problems = watch(page);
    await open(page, pages.cart);
    await page.locator('.cart.item input.qty').fill('3');
    await page.locator('.action.update').click();
    await inCart(page, 3);
    expect(problems).toEqual([]);
});

test('the mini cart leads to a checkout that works', async ({ page }) => {
    await addSimple(page);
    await page.locator('.action.showcart').click();
    // Watched from before the checkout opens: its first scripts run before the address is the checkout's
    const problems = watch(page);
    await page.locator('#top-cart-btn-checkout').click();
    await expect(page).toHaveURL(/checkout\/?(#.*)?$/);
    await expect(page.locator('#checkout #customer-email')).toBeVisible({ timeout: 30000 })
        .catch(error => { throw new Error(`${error.message}\nThe browser said:\n${problems.join('\n')}`); });
    await expect(page.locator('select[name="country_id"]').first()).toBeVisible({ timeout: 30000 });
    // The module adds no inline script that the Content Security Policy of the checkout refuses
    expect(problems.filter(problem => /Content Security Policy/.test(problem) && !/report-only/.test(problem))).toEqual([]);
});

// Products of the script fixtures.php
import { test, expect } from '@playwright/test';
import { open, pages, section, watch } from './shop.js';

/** Waits for the answer: a question about the cart sent beside it by a new visitor could start another session */
const submit = page => Promise.all([
    page.waitForResponse(response => /checkout\/cart\/add/.test(response.url())),
    page.locator('#product-addtocart-button').click(),
]);
const inCart = (page, count) => expect.poll(() => section(page, 'cart').then(cart => cart.summary_count, () => null),
    { timeout: 20000 }).toBe(count);

test('a required option has to be chosen, then the product goes to the cart with it', async ({ page }) => {
    const problems = watch(page);
    await open(page, 'react-options.html');
    await page.locator('#product-addtocart-button').click();
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/react-options\.html/);
    await expect(page.locator('.product-options-wrapper select')).toBeVisible();
    expect((await section(page, 'cart')).summary_count || 0).toBe(0);

    await page.locator('.product-options-wrapper select').selectOption({ index: 2 });
    await page.locator('.product-options-wrapper input[type="text"]').fill('For "Anna" <img src=x onerror=alert(1)>');
    await submit(page);
    await inCart(page, 1);
    const [item] = (await section(page, 'cart')).items;
    expect(Number(item.product_price_value)).toBe(25);
    expect(item.options.map(option => option.label)).toEqual(['Engraving', 'Text']);
    expect(problems.filter(problem => !/^4\d\d /.test(problem))).toEqual([]);
});

test('the text of a customer and the name of a product are only text in the mini cart', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', dialog => { dialogs.push(dialog.message()); return dialog.dismiss(); });
    await open(page, 'react-options.html');
    await page.locator('.product-options-wrapper select').selectOption({ index: 1 });
    await page.locator('.product-options-wrapper input[type="text"]').fill('<img src=x onerror=alert(1)>');
    await submit(page);
    await inCart(page, 1);
    await open(page, 'react-quotes.html');
    await submit(page);
    await inCart(page, 2);
    await open(page, '');
    await page.locator('.action.showcart').click();
    const cart = page.locator('.block-minicart');
    await expect(cart.locator('.product-item-name').filter({ hasText: 'Tom & "Jerry" <b>5\'</b>' })).toBeVisible();
    expect(await cart.locator('img[src="x"], .product-item-name b').count()).toBe(0);
    expect(dialogs).toEqual([]);
});

test('a price with an option is shown', async ({ page }) => {
    await open(page, 'react-options.html');
    await expect(page.locator('.product-info-main .price-box .price').first()).toContainText('20.00');
    await page.locator('.product-options-wrapper select').selectOption({ index: 2 });
    await expect(page.locator('.product-info-main .price-box .price').first()).toContainText('25.00');
});

test('the price has every chosen option and forgets the ones taken back', async ({ page }) => {
    await open(page, 'react-extras.html');
    const price = page.locator('.product-info-main .price-box .price').first();
    const options = page.locator('.product-options-wrapper');
    await options.locator('input[type="checkbox"]').nth(0).check();
    await options.locator('input[type="checkbox"]').nth(1).check();
    await expect(price).toHaveText('$1,007.00');
    await options.getByLabel('Fast').check();
    await options.locator('input[type="text"]').fill('For Anna');
    await options.locator('input[type="text"]').blur();
    await expect(price).toHaveText('$1,019.50');
    await options.locator('input[type="checkbox"]').nth(0).uncheck();
    await options.locator('input[type="text"]').fill('');
    await options.locator('input[type="text"]').blur();
    await expect(price).toHaveText('$1,014.50');
    await submit(page);
    await inCart(page, 1);
    expect(Number((await section(page, 'cart')).items[0].product_price_value)).toBe(1014.5);
});

test('a sold out product has no button and says so', async ({ page }) => {
    const problems = watch(page);
    await open(page, 'react-sold-out.html');
    await expect(page.locator('.product-info-main .stock.unavailable')).toBeVisible();
    await expect(page.locator('#product-addtocart-button')).toHaveCount(0);
    expect(problems).toEqual([]);
});

test('the breadcrumbs lead to pages that exist', async ({ page, request }) => {
    for (const path of [pages.simple, pages.configurable, 'react-options.html', 'react-quotes.html']) {
        await open(page, path);
        const links = await page.locator('.breadcrumbs a').evaluateAll(all => all.map(link => link.href));
        expect(links.length, path).toBeGreaterThan(1);
        for (const link of links) {
            expect((await request.get(link)).status(), `${path}: ${link}`).toBe(200);
        }
        await expect(page.locator('.breadcrumbs li').last()).toHaveText(await page.locator('h1').innerText());
    }
});

test('the quantity of the page goes to the cart', async ({ page }) => {
    await open(page, pages.simple);
    await page.locator('#qty').fill('4');
    await submit(page);
    await inCart(page, 4);
});

/** Magento opens its tab after a click, the address alone opens it only in our script */
async function openReviews(page) {
    await open(page, pages.simple);
    await page.locator('#tab-label-reviews a').click();
    await expect(page.locator('#review-form')).toBeVisible();
}

test('a link to the reviews opens them @removed', async ({ page }) => {
    await open(page, `${pages.simple}#reviews`);
    await expect(page.locator('#review-form')).toBeVisible();
});

test('a visitor writes a review', async ({ page }) => {
    await openReviews(page);
    const form = page.locator('#review-form');
    await form.locator('label[for$="_4"]').first().click({ position: { x: 60, y: 8 }, force: true });
    await form.locator('#nickname_field').fill('Anna');
    await form.locator('#summary_field').fill('Good bag');
    await form.locator('#review_field').fill('It holds everything.');
    await form.locator('button[type="submit"]').click();
    await expect(page.locator('.page.messages')).toContainText('You submitted your review for moderation', { timeout: 15000 });
});

test('a review without a text is not sent', async ({ page }) => {
    const sent = [];
    page.on('request', request => /review\/product\/post/.test(request.url()) && sent.push(request.url()));
    await openReviews(page);
    await page.locator('#review-form button[type="submit"]').click();
    await page.waitForTimeout(1000);
    expect(sent).toEqual([]);
});

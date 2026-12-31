// What a visitor can do on the pages whose scripts of Magento are removed @removed
import { test, expect } from '@playwright/test';
import { addSimple, open, pages, section, watch } from './shop.js';

const inCart = (page, count) => expect.poll(() => section(page, 'cart').then(cart => cart.summary_count, () => null)).toBe(count);
const reviewed = 'erikssen-cooltech-trade-fitness-tank.html';

async function openMiniCart(page) {
    await addSimple(page);
    await page.locator('.action.showcart').click();
    await expect(page.locator('#mini-cart')).toBeVisible();
}

test('the mini cart changes the quantity and removes the product @removed', async ({ page }) => {
    const problems = watch(page);
    await openMiniCart(page);
    const quantity = page.locator('#mini-cart .cart-item-qty');
    await quantity.fill('3');
    await quantity.press('Tab');
    await expect(page.locator('#minicart-content-wrapper .subtotal .price').first()).toContainText('102');
    await expect(page.locator('.minicart-wrapper .counter-number')).toContainText('102');
    await inCart(page, 3);

    // the first answer is no
    page.once('dialog', dialog => dialog.dismiss());
    await page.locator('#mini-cart .action.delete').click();
    await expect(page.locator('#mini-cart .product-item')).toHaveCount(1);
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#mini-cart .action.delete').click();
    await expect(page.locator('#minicart-content-wrapper')).toContainText('You have no items in your shopping cart');
    await expect(page.locator('.minicart-wrapper .counter-number')).toHaveText('');
    await inCart(page, 0);
    expect(problems).toEqual([]);
});

test('a quantity that the shop does not have is refused and the cart stays @removed', async ({ page }) => {
    await openMiniCart(page);
    let message = '';
    page.on('dialog', dialog => { message = dialog.message(); return dialog.accept(); });
    const quantity = page.locator('#mini-cart .cart-item-qty');
    await quantity.fill('100000');
    await quantity.press('Tab');
    await expect.poll(() => message).not.toBe('');
    await expect(quantity).toHaveValue('1');
    await inCart(page, 1);
});

test('the mini cart closes with Escape and with a click beside it, an empty one opens too @removed', async ({ page }) => {
    await open(page, '');
    const cart = page.locator('.block.block-minicart');
    await page.locator('.action.showcart').click();
    await expect(cart).toContainText('You have no items in your shopping cart');
    await page.keyboard.press('Escape');
    await expect(cart).toBeHidden();
    await page.locator('.action.showcart').click();
    await expect(cart).toBeVisible();
    await page.mouse.click(5, 500);
    await expect(cart).toBeHidden();
});

test('the checkout opens without a delay @removed', async ({ page }) => {
    await openMiniCart(page);
    const start = Date.now();
    await Promise.all([
        page.waitForRequest(request => request.isNavigationRequest() && /checkout\/?$/.test(request.url())),
        page.locator('#top-cart-btn-checkout').click(),
    ]);
    expect(Date.now() - start).toBeLessThan(1500);
});

test('a new visitor does not ask the server for data he does not have @removed', async ({ page }) => {
    const requests = [];
    page.on('request', request => /section\/load/.test(request.url()) && requests.push(request.url()));
    await open(page, '');
    await open(page, pages.category);
    expect(requests).toEqual([]);
    // the first action brings the data, once
    await addSimple(page);
    const count = requests.length;
    expect(count).toBeGreaterThan(0);
    await open(page, pages.category);
    expect(requests.length).toBe(count);
    await expect(page.locator('.minicart-wrapper .counter-number')).not.toHaveText('');
});

test('the products of the search go to the cart @removed', async ({ page }) => {
    await open(page, 'catalogsearch/result/?q=bag');
    await expect(page.locator('.action.tocart:disabled')).toHaveCount(0);
    const item = page.locator('.product-item').first();
    await item.hover();
    await Promise.all([page.waitForResponse(/cart\/add/), item.locator('.action.tocart').click()]);
    await inCart(page, 1);
});

test('the reviews come with their tab, a link opens them @removed', async ({ page }) => {
    const problems = watch(page);
    const requests = [];
    page.on('request', request => /listAjax/.test(request.url()) && requests.push(request.url()));
    await open(page, reviewed);
    expect(requests).toEqual([]);
    await page.locator('.reviews-actions a.view').click();
    await expect(page.locator('#product-review-container .review-item').first()).toBeVisible();
    expect(requests.length).toBe(1);
    await page.locator('.data.item.title').first().click();
    await expect(page.locator('#reviews')).toBeHidden();
    await page.goto('about:blank');
    await page.goto(`${reviewed}#reviews`);
    await expect(page.locator('#product-review-container .review-item').first()).toBeVisible();
    expect(problems).toEqual([]);
});

test('a product is compared, shown beside the list and removed @removed', async ({ page }) => {
    await open(page, pages.category);
    // the module hides the links in its styles, a theme can show them
    await page.addStyleTag({ content: '.actions-secondary { display: block !important }' });
    const link = page.locator('.product-item .action.tocompare').first();
    await Promise.all([page.waitForResponse(/product_compare\/add/), link.dispatchEvent('click')]);
    await expect(page.locator('.page.messages')).toContainText('comparison list');
    await open(page, pages.category);
    const list = page.locator('#compare-sidebar-container');
    await expect(list.locator('.product-item')).toHaveCount(1);
    await expect(list.locator('.action.compare')).toHaveAttribute('href', /product_compare/);
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForResponse(/product_compare\/remove/), list.locator('.action.delete').dispatchEvent('click')]);
    await open(page, pages.category);
    await expect(list).toContainText('You have no items to compare');
});

test('the wish list takes the chosen options of the product @removed', async ({ page }) => {
    await open(page, pages.configurable);
    await page.locator('.swatch-attribute.size .swatch-option').nth(1).click();
    await page.locator('.swatch-attribute.color .swatch-option').nth(1).click();
    const [request] = await Promise.all([
        page.waitForRequest(/wishlist\/index\/add/),
        page.locator('.product-info-main .action.towishlist').dispatchEvent('click'),
    ]);
    const sent = new URLSearchParams(request.postData());
    expect([...sent.keys()].filter(name => /^super_attribute/.test(name))).toHaveLength(2);
    expect(sent.get('product')).toBeTruthy();
    // a guest logs in first
    await expect(page).toHaveURL(/customer\/account\/login/);
});

test('the login, the cart page and the checkout have only the scripts of Magento @removed', async ({ page }) => {
    await addSimple(page);
    for (const path of [pages.login, pages.cart, 'checkout/']) {
        const html = await (await page.request.get(path)).text();
        expect(html).toContain('requirejs/require');
        expect(html).not.toContain('We are not using RequireJS');
        // the checkout also lists the hashes of all files, so only the scripts that are loaded count
        const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]*)"/g)].map(match => match[1]);
        expect(scripts.length).toBeGreaterThan(0);
        expect(scripts.filter(src => /React_React/.test(src))).toEqual([]);
    }
});

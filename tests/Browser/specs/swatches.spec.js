import { test, expect } from '@playwright/test';
import { open, pages, ready, section, watch } from './shop.js';

const size = page => page.locator('.swatch-attribute.size .swatch-option');
const color = page => page.locator('.swatch-attribute.color .swatch-option');
const price = page => page.locator('.product-info-main [data-role="priceBox"] [data-price-type="finalPrice"] .price').first();

/** Opens the product with a changed configuration of its options */
async function openChanged(page, change) {
    await page.route('**/' + pages.configurable, async route => {
        const response = await route.fetch();
        const body = (await response.text()).replace(
            /(<script type="application\/json" data-swatches-config>)(.*?)(<\/script>)/s,
            (all, start, json, end) => start + JSON.stringify(change(JSON.parse(json))) + end
        );
        await route.fulfill({ response, body });
    });
    await open(page, pages.configurable);
}

test('the price of the chosen product is shown', async ({ page }) => {
    await openChanged(page, config => {
        Object.values(config.optionPrices).forEach((prices, number) => {
            prices.finalPrice.amount = prices.oldPrice.amount = prices.basePrice.amount = 1200.5 + number;
        });
        return config;
    });
    await size(page).nth(1).click();
    await expect(price(page)).toHaveText(/^\$1,20\d\.50$/);
    const first = await price(page).textContent();
    await color(page).nth(2).click();
    await expect(price(page)).not.toHaveText(first);
    // a price box of Magento that starts late must not bring the old price back
    await page.waitForTimeout(3000);
    await expect(price(page)).toHaveText(/^\$1,20\d\.50$/);
});

test('an option without a product can not be chosen', async ({ page }) => {
    let gone;
    await openChanged(page, config => {
        const id = Object.keys(config.index)[0];
        gone = Object.values(config.index[id]);
        delete config.index[id];
        return config;
    });
    const option = id => page.locator(`.swatch-attribute .swatch-option[data-option-id="${id}"]`);
    await expect(page.locator('.swatch-attribute .swatch-option.disabled')).toHaveCount(0);
    await option(gone[0]).click();
    await expect(page.locator('.swatch-attribute .swatch-option.disabled')).toHaveCount(1);
    await expect(option(gone[1])).toHaveAttribute('aria-disabled', 'true');
    await option(gone[1]).click({ force: true });
    await expect(option(gone[1])).toHaveAttribute('aria-selected', 'false');
});

test('the keyboard chooses an option and the second time takes it back', async ({ page }) => {
    await open(page, pages.configurable);
    const button = page.locator('#product-addtocart-button');
    await size(page).first().focus();
    await page.keyboard.press('Enter');
    await expect(size(page).first()).toHaveAttribute('aria-selected', 'true');
    await color(page).first().focus();
    await page.keyboard.press(' ');
    await expect(button).toBeEnabled();
    await page.keyboard.press(' ');
    await expect(color(page).first()).toHaveAttribute('aria-selected', 'false');
    await expect(button).toBeDisabled();
});

test('a page of products is valid and has no copies of an id', async ({ page }) => {
    const html = await (await page.request.get(pages.category)).text();
    expect(html.match(/<\/script>/g).length).toBe(html.match(/<script\b/g).length);
    expect(html).not.toContain('id="product-options-wrapper"');
});

test('Fotorama comes with the swatches of Magento', async ({ page }, info) => {
    test.skip(/removed/.test(info.project.name), 'no scripts of Magento');
    const problems = watch(page);
    await page.goto(pages.configurable + '?gallery=fotorama');
    await expect(page.locator('[data-swatches]')).toHaveCount(0);
    await expect(color(page).first()).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.fotorama__stage__frame.fotorama__active img').first()).toBeVisible({ timeout: 30000 });
    const shown = () => page.locator('.fotorama__stage__frame.fotorama__active img').first().evaluate(image => image.src);
    const before = await shown();
    await color(page).last().click();
    await expect.poll(shown, { timeout: 15000 }).not.toBe(before);
    await size(page).first().click();
    await expect(page.locator('.swatch-attribute.size .swatch-option.selected')).toHaveCount(1);
    expect(problems).toEqual([]);
});

test('a new quantity keeps the price of the chosen product', async ({ page }) => {
    await openChanged(page, config => {
        Object.values(config.optionPrices).forEach(prices => {
            prices.finalPrice.amount = prices.oldPrice.amount = prices.basePrice.amount = 1200.5;
        });
        return config;
    });
    await size(page).first().click();
    await color(page).first().click();
    await expect(price(page)).toHaveText('$1,200.50');
    await page.locator('#qty').fill('3');
    await page.waitForTimeout(500);
    await expect(price(page)).toHaveText('$1,200.50');
});

test('an option chosen before the gallery starts changes the image', async ({ page }) => {
    await page.goto(pages.configurable);
    await ready(page);
    const shown = () => page.locator('[data-html-gallery] img').first().evaluate(image => image.currentSrc || image.src);
    const before = await shown();
    await page.evaluate(() => {
        const gallery = document.querySelector('[data-html-gallery]');
        const saved = gallery.htmlGallery;
        const data = window.jQuery && window.jQuery(gallery).data('gallery');
        gallery.htmlGallery = null;
        if (data) { window.jQuery(gallery).removeData('gallery'); }
        setTimeout(() => { gallery.htmlGallery = saved; }, 1500);
    });
    await color(page).last().click();
    expect(await shown()).toBe(before);
    await expect.poll(shown).not.toBe(before);
});

test('every product of a category brings the script, its HTML is cached alone', async ({ page }) => {
    const html = await (await page.request.get(pages.category)).text();
    const lists = html.match(/data-swatch-list=/g).length;
    expect(lists).toBeGreaterThan(1);
    expect(html.match(/<script[^>]*js\/swatches(\.min)?\.js/g).length).toBe(lists);
});

test('a product opened from the cart has Fotorama and the swatches of Magento with its options', async ({ page }) => {
    await open(page, pages.configurable);
    await size(page).nth(1).click();
    await color(page).nth(1).click();
    await page.locator('#product-addtocart-button').click();
    await expect(page.locator('.message-success, .counter.qty:not(.empty)').first()).toBeAttached({ timeout: 20000 });
    await open(page, pages.cart);
    await page.goto(await page.locator('a.action-edit').first().getAttribute('href'));
    await expect(page.locator('[data-swatches]')).toHaveCount(0);
    await expect(page.locator('.swatch-option.selected')).toHaveCount(2, { timeout: 30000 });
    await expect(page.locator('.fotorama__stage__frame.fotorama__active img').first()).toBeVisible({ timeout: 30000 });
});

/** The files the gallery shows, without the folders */
const images = page => page.locator('[data-html-gallery] a[id^="gallery-image-"] img')
    .evaluateAll(all => all.map(image => image.src.split('/').pop()));

test('a product without images shows the ones of the page, a theme can keep them after the ones of the product', async ({ page }) => {
    const ids = {};
    await openChanged(page, config => {
        const options = Object.entries(config.index);
        const attribute = Object.keys(options[0][1]).find(id => new Set(options.map(([, o]) => o[id])).size === 3 && id === '93')
            || Object.keys(options[0][1])[0];
        ids.without = options[0][1][attribute];
        ids.with = options.map(([, o]) => o[attribute]).find(value => value !== ids.without);
        options.filter(([, o]) => o[attribute] === ids.without).forEach(([id]) => delete config.images[id]);
        config.keepsImages = true;
        return config;
    });
    const option = id => page.locator(`.swatch-attribute .swatch-option[data-option-id="${id}"]`);
    const first = await images(page);
    await option(ids.with).click();
    await expect.poll(async () => (await images(page)).length).toBeGreaterThan(first.length);
    expect((await images(page)).slice(-first.length)).toEqual(first);
    await option(ids.without).click();
    await expect.poll(() => images(page)).toEqual(first);
});

test('the quantity discounts of the chosen product are shown', async ({ page }) => {
    await openChanged(page, config => {
        Object.values(config.optionPrices).forEach(prices => {
            prices.tierPrices = [{ qty: 10, price: 8, percentage: 20 }];
        });
        return config;
    });
    const block = page.locator('[data-role="tier-price-block"]');
    // Magento prints the empty block only for a product that has such prices
    await page.evaluate(() => document.querySelector('.product-info-main').insertAdjacentHTML(
        'beforeend', '<div data-role="tier-price-block"></div>'
    ));
    await size(page).first().click();
    await expect(block).not.toContainText('$8.00');
    await color(page).first().click();
    await expect(block).toContainText(/Buy 10 for \$8\.00 each and\s+save\s+20%/);
    await color(page).first().click();
    await expect(block).toBeHidden();
});

test('a link chooses the options, a reload forgets a choice that is not in the link', async ({ page }) => {
    await open(page, pages.configurable);
    const id = await color(page).nth(1).getAttribute('data-option-id');
    await color(page).first().click();
    await page.reload();
    await ready(page);
    await expect(page.locator('.swatch-option.selected')).toHaveCount(0);
    expect(await page.locator('.super-attribute-select').evaluateAll(all => all.map(field => field.value))).toEqual(['', '']);
    await page.goto(pages.configurable + '?color=' + id);
    await expect(color(page).nth(1)).toHaveAttribute('aria-selected', 'true');
});

test('an attribute that is no swatch is a list and does not break the wish list', async ({ page }) => {
    const problems = watch(page);
    await page.route('**/' + pages.configurable, async route => {
        const response = await route.fetch();
        // the size becomes a list, as the template draws an attribute without swatches
        const body = (await response.text()).replace(
            /<div class="swatch-attribute-options clearfix"[^>]*aria-labelledby="option-label-size-(\d+)">(.*?)<\/div>\s*<input[^>]*>/s,
            (all, id, options) => `<select class="swatch-select super-attribute-select" id="attribute${id}" name="super_attribute[${id}]">`
                + '<option value="">Choose</option>' + [...options.matchAll(/data-option-id="(\d+)"/g)]
                .map(match => `<option value="${match[1]}">${match[1]}</option>`).join('') + '</select>'
        );
        await route.fulfill({ response, body });
    });
    await open(page, pages.configurable);
    const list = page.locator('.swatch-attribute.size select');
    await list.selectOption({ index: 1 });
    await color(page).first().click();
    await expect(page.locator('#product-addtocart-button')).toBeEnabled();
    await list.selectOption({ index: 0 });
    await expect(page.locator('#product-addtocart-button')).toBeDisabled();
    expect(problems).toEqual([]);
});

const cart = page => section(page, 'cart').then(data => data, () => ({}));

// The names of the sample products say what they are: MH01-XS-Black
for (const gallery of ['html', 'fotorama']) {
    test(`exactly the chosen product goes to the cart, ${gallery} gallery`, async ({ page }, info) => {
        test.skip(gallery === 'fotorama' && /removed/.test(info.project.name), 'no scripts of Magento');
        test.setTimeout(90000);
        const choices = [[0, 0], [1, 2], [4, 1]];
        let count = 0;
        for (const [sizeNumber, colorNumber] of choices) {
            await page.goto(`${pages.configurable}?gallery=${gallery}`);
            await ready(page);
            await expect(size(page).first()).toBeVisible();
            // the first choice is changed, only the last one counts
            await size(page).nth(2).click();
            await color(page).nth((colorNumber + 1) % 3).click();
            await color(page).nth(colorNumber).click();
            await size(page).nth(sizeNumber).click();
            const labels = [
                await size(page).nth(sizeNumber).getAttribute('data-option-label'),
                await color(page).nth(colorNumber).getAttribute('data-option-label'),
            ];
            await Promise.all([page.waitForResponse(/cart\/add/), page.locator('#product-addtocart-button').click()]);
            count += 1;
            await expect.poll(async () => (await cart(page)).summary_count).toBe(count);
            const item = (await cart(page)).items[0];
            expect(item.product_sku).toBe(`MH01-${labels.join('-')}`);
            expect(item.options.map(option => option.value).sort()).toEqual([...labels].sort());
        }
    });
}

test('a color chosen in a category stays chosen on the page of the product', async ({ page }) => {
    const choose = async () => {
        await open(page, pages.category);
        const item = page.locator('.product-item').filter({ has: page.locator('.swatch-option.color:nth-child(2)') }).first();
        const option = item.locator('.swatch-option.color').last();
        await option.click();
        return [item, await option.getAttribute('data-option-id')];
    };
    const isChosen = id => expect(page.locator(`.product-info-main .swatch-option[data-option-id="${id}"]`)).toHaveClass(/selected/);

    let [item, id] = await choose();
    await item.locator('a.product-item-link').click();
    await isChosen(id);

    [item, id] = await choose();
    await item.hover();
    await item.locator('.action.tocart').click();
    await isChosen(id);
});

test('a product whose only option is a color goes to the cart from a category', async ({ page }) => {
    await open(page, pages.category);
    const item = page.locator('.product-item').filter({ has: page.locator('.swatch-option.color') }).first();
    await item.locator('[data-swatch-list]').evaluate(root => { root.dataset.attributes = 1; });
    const option = item.locator('.swatch-option.color').last();
    await option.click();
    const id = await option.getAttribute('data-option-id');
    await item.hover();
    const [request] = await Promise.all([page.waitForRequest(/cart\/add/), item.locator('.action.tocart').click()]);
    expect(request.postData()).toMatch(new RegExp(`super_attribute(\\[|%5B)\\d+(\\]|%5D)("\\s+|=)${id}`));
});

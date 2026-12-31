import { test, expect } from '@playwright/test';
import { pages, watch } from './shop.js';

for (const name of ['home', 'category', 'configurable', 'search']) {
    test(`${name} does not download the image of the loader`, async ({ page }) => {
        const images = [];
        page.on('request', request => /loader-1\.gif/.test(request.url()) && images.push(request.url()));
        await page.goto(pages[name]);
        await page.waitForTimeout(3000);
        expect(images).toEqual([]);
    });
}

test('the loader of a block is shown and removed', async ({ page }, info) => {
    test.skip(/removed/.test(info.project.name), 'no scripts of Magento');
    const problems = watch(page);
    await page.goto(pages.home);
    await page.waitForFunction(() => window.require?.defined?.('Magento_Ui/js/block-loader'), null, { timeout: 20000 });
    const size = await page.evaluate(() => new Promise(done => window.require(['ko', 'jquery'], (ko, $) => {
        const block = $('<div id="block" data-bind="blockLoader: loading" style="height:200px"></div>').prependTo('body');
        window.blockLoading = ko.observable(true);
        ko.applyBindings({ loading: window.blockLoading }, block[0]);
        setTimeout(() => { const image = block.find('.loader img')[0]; done([image.naturalWidth, image.offsetWidth, image.src.slice(0, 18)]); }, 300);
    })));
    expect(size).toEqual([64, 64, 'data:image/svg+xml']);
    await page.evaluate(() => window.blockLoading(false));
    await expect(page.locator('#block .loading-mask')).toHaveCount(0);
    expect(problems).toEqual([]);
});

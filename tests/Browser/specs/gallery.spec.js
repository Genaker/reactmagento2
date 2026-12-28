import { test, expect } from '@playwright/test';
import { open, pages } from './shop.js';

const current = page => page.locator('#product-gallery .m-img').evaluate(stage => Math.round(stage.scrollLeft / stage.clientWidth));
const thumbs = page => page.locator('#product-gallery .thumb');

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the gallery is complete and the thumbnails work', async ({ page }) => {
        await page.goto(pages.configurable);
        const count = await thumbs(page).count();
        expect(count, 'the test product has several images').toBeGreaterThan(1);
        expect(await page.locator('#product-gallery .gallery-slide').count()).toBe(count);
        await expect(page.locator('#mImg')).toBeInViewport();
        await expect(page.locator('#gallery-image-1')).not.toBeInViewport();
        await thumbs(page).nth(1).click();
        await expect(page.locator('#gallery-image-1')).toBeInViewport();
        await expect(page.locator('#gallery-image-1')).toHaveAttribute('href', /\/media\/catalog\/product\//);
    });
});

test('Fotorama is not on the page', async ({ page }) => {
    const files = [];
    page.on('request', request => files.push(request.url()));
    await open(page, pages.simple);
    expect(files.filter(file => /fotorama|mage\/gallery/.test(file))).toEqual([]);
});

test('a thumbnail and the arrow keys change the image', async ({ page }) => {
    await open(page, pages.configurable);
    await thumbs(page).nth(2).click();
    await expect.poll(() => current(page)).toBe(2);
    await expect(thumbs(page).nth(2)).toHaveAttribute('aria-current', /.*/);
    await expect(page.locator('#product-gallery .thumb[aria-current]')).toHaveCount(1);
    await page.locator('#product-gallery .m-img').press('ArrowLeft');
    await expect.poll(() => current(page)).toBe(1);
});

test('a swipe changes the thumbnail', async ({ page }) => {
    await open(page, pages.configurable);
    await page.locator('#product-gallery .m-img').evaluate(stage => stage.scrollTo({ left: stage.clientWidth }));
    await expect(thumbs(page).nth(1)).toHaveAttribute('aria-current', /.*/);
});

test('a click shows the full image, the keyboard changes and closes it', async ({ page }) => {
    await open(page, pages.configurable);
    const full = await page.locator('#gallery-image-0').getAttribute('href');
    await page.locator('#gallery-image-0').click();
    const image = page.locator('.gallery-zoom img');
    await expect(image).toHaveAttribute('src', full);
    await page.keyboard.press('ArrowRight');
    await expect(image).not.toHaveAttribute('src', full);
    await page.keyboard.press('Escape');
    await expect(page.locator('.gallery-zoom')).toHaveCount(0);
});

test('another color shows its images', async ({ page }) => {
    await open(page, pages.configurable);
    const main = page.locator('#mImg');
    const first = await main.evaluate(image => image.currentSrc);
    await page.locator('.swatch-attribute.color .swatch-option').last().click();
    await expect.poll(() => main.evaluate(image => image.currentSrc)).not.toBe(first);
    await expect.poll(() => main.evaluate(image => image.complete && image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('#mImg')).toHaveCount(1);
    expect(await page.locator('#product-gallery .gallery-slide').count()).toBe(await thumbs(page).count());
});

test('a video plays in its place and stops when another image is shown', async ({ page }) => {
    await page.route(/youtube-nocookie\.com/, route => route.fulfill({ contentType: 'text/html', body: 'player' }));
    await open(page, pages.configurable);
    await page.locator('#product-gallery').evaluate(element => {
        const image = document.querySelector('#mImg').src;
        element.htmlGallery.updateData([
            { img: image, full: image, thumb: image, caption: 'video', isMain: true, videoUrl: 'https://www.youtube.com/watch?v=abcdefgh123' },
            { img: image, full: image, thumb: image, caption: 'picture', isMain: false, videoUrl: null },
        ]);
    });
    await page.locator('#gallery-image-0').click();
    await expect(page.locator('#gallery-image-0 iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/abcdefgh123/);
    await thumbs(page).nth(1).click();
    await expect(page.locator('#product-gallery iframe')).toHaveCount(0);
});

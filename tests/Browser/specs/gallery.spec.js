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

test('other scripts use the gallery as they use the gallery of Magento', async ({ page }) => {
    await open(page, pages.configurable);
    const count = await thumbs(page).count();
    // with the scripts of Magento the gallery is where they look for it
    const api = () => {
        const element = document.querySelector('[data-gallery-role=gallery-placeholder]');
        return window.jQuery ? window.jQuery(element).data('gallery') : element.htmlGallery.api;
    };
    await page.waitForFunction(api);
    await page.evaluate(() => {
        window.galleryEvents = [];
        ['fotorama:show', 'fotorama:showend', 'fotorama:fullscreenenter', 'fotorama:fullscreenexit'].forEach(name => {
            // as Fotorama does: through jQuery where it is, the second argument is the "fotorama" object
            const element = document.querySelector('#product-gallery');
            window.jQuery
                ? window.jQuery(element).on(name, (event, fotorama) => fotorama.show && window.galleryEvents.push(name))
                : element.addEventListener(name, event => event.detail.show && window.galleryEvents.push(name));
        });
    });
    const call = (method, ...values) => page.evaluate(([api, method, values]) => {
        const target = method.startsWith('fotorama.') ? new Function(`return (${api})()`)().fotorama : new Function(`return (${api})()`)();
        return target[method.replace('fotorama.', '')](...values) && undefined;
    }, [api.toString(), method, values]);
    const read = expression => page.evaluate(([api, expression]) => new Function('gallery', `return ${expression}`)(new Function(`return (${api})()`)()), [api.toString(), expression]);

    expect(await read('Object.keys(gallery).sort()')).toEqual(['first', 'fotorama', 'last', 'next', 'prev', 'returnCurrentImages', 'seek', 'updateData', 'updateOptions']);
    expect((await read('gallery.returnCurrentImages()')).length).toBe(count);
    expect(Object.keys((await read('gallery.returnCurrentImages()'))[0]).sort()).toEqual(['caption', 'full', 'img', 'isMain', 'thumb', 'type', 'videoUrl']);

    await call('seek', 2);
    await expect.poll(() => current(page)).toBe(1);
    await call('next');
    await expect.poll(() => current(page)).toBe(2);
    await call('first');
    await expect.poll(() => current(page)).toBe(0);
    await call('last');
    await expect.poll(() => current(page)).toBe(count - 1);
    expect(await read('gallery.fotorama.activeIndex')).toBe(count - 1);
    expect(await read('gallery.fotorama.activeFrame.i')).toBe(count);
    await call('fotorama.show', 0);
    await expect.poll(() => current(page)).toBe(0);

    await call('fotorama.requestFullScreen');
    await expect(page.locator('.gallery-zoom')).toBeVisible();
    await call('fotorama.cancelFullScreen');
    await expect(page.locator('.gallery-zoom')).toHaveCount(0);
    expect(await page.evaluate(() => [...new Set(window.galleryEvents)].sort()))
        .toEqual(['fotorama:fullscreenenter', 'fotorama:fullscreenexit', 'fotorama:show', 'fotorama:showend']);

    const one = (await read('gallery.returnCurrentImages()')).slice(1, 2);
    await call('updateData', one);
    await expect(page.locator('#product-gallery .gallery-slide')).toHaveCount(1);
    await expect(page.locator('#mImg')).toHaveAttribute('src', one[0].img);
    expect(await read('gallery.fotorama.size')).toBe(1);
});

test('a shop can keep the Fotorama gallery of Magento, with its styles @deferred', async ({ page }) => {
    const files = [];
    page.on('request', request => files.push(request.url()));
    await page.goto(`${pages.configurable}?gallery=fotorama`);
    await expect(page.locator('.fotorama__stage')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-html-gallery]')).toHaveCount(0);
    expect(files.filter(file => /gallery\.(min\.)?css/.test(file))).toHaveLength(1);
    expect(files.filter(file => /html-gallery\.js/.test(file))).toEqual([]);
});

test('the styles of Fotorama do not hold the first paint, the scripts wait for them @deferred', async ({ page }) => {
    await page.goto(`${pages.configurable}?gallery=fotorama`);
    await expect(page.locator('.fotorama__stage')).toBeVisible({ timeout: 20000 });
    expect(await page.locator('head link[href*="gallery/gallery"]').count()).toBe(0);
    expect(await page.locator('body link[data-scripts-wait][href*="gallery/gallery"]').count()).toBe(1);
    // the styles were in before the gallery was built: its frame has its place over the whole stage
    expect(await page.locator('.fotorama__stage__frame.fotorama__active').evaluate(frame => getComputedStyle(frame).position)).toBe('absolute');
});

test('Fotorama keeps the image of the page, a phone gets a smaller picture @deferred', async ({ page, isMobile }) => {
    await page.addInitScript(() => {
        new MutationObserver(() => {
            window.firstImage = window.firstImage || document.querySelector('.gallery-placeholder__image');
        }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(`${pages.configurable}?gallery=fotorama`);
    await expect(page.locator('.fotorama__stage')).toBeVisible({ timeout: 20000 });
    // Only a Fotorama with the option startframe takes the image of the page; an older one works as it always did
    test.skip(await page.locator('[data-gallery-start="frame"]').count() === 0, 'the Fotorama of this Magento makes its own image');

    const image = page.locator('.fotorama__stage__frame.fotorama__active img');
    await expect(image).toHaveCount(1);
    expect(await image.evaluate(element => element === window.firstImage)).toBe(true);
    const shown = await image.evaluate(element => ({ current: element.currentSrc, full: element.src, natural: element.naturalWidth, width: element.getBoundingClientRect().width }));
    if (isMobile) {
        expect(shown.current).not.toBe(shown.full);
        expect(shown.natural).toBeLessThan(700);
        // the smaller picture still fills the frame
        expect(shown.natural).toBeGreaterThanOrEqual(Math.floor(shown.width));
    } else {
        expect(shown.current).toBe(shown.full);
    }
});

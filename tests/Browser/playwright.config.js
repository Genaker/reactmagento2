import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.SHOP_URL || 'http://127.0.0.1:8080/';

// The module has two modes: the scripts of Magento are only deferred, or they are removed on the pages of the shop.
// The cookie chooses the mode, so one shop is enough for both.
const mode = removed => ({
    storageState: {
        cookies: ['js-junk', 'css-react'].map(name => ({
            name, value: name === 'css-react' || removed ? 'true' : 'false', domain: new URL(baseURL).hostname, path: '/',
            expires: -1, httpOnly: false, secure: false, sameSite: 'Lax',
        })),
        origins: [],
    },
});
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } };
const mobile = devices['Pixel 7'];
const onlyMobile = /mobile\.spec/;
const forPhone = /(mobile|pages|css|look|gallery)\.spec/;

export default defineConfig({
    testDir: './specs',
    timeout: 45000,
    expect: { timeout: 10000 },
    workers: Number(process.env.WORKERS || 3),
    fullyParallel: true,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: { baseURL, channel: process.env.BROWSER || 'chrome', screenshot: 'only-on-failure' },
    projects: [
        { name: 'deferred', testIgnore: onlyMobile, grepInvert: /@removed/, use: { ...desktop, ...mode(false) } },
        { name: 'deferred-phone', testMatch: forPhone, grepInvert: /@removed/, use: { ...mobile, ...mode(false) } },
        { name: 'removed', testIgnore: onlyMobile, grepInvert: /@deferred/, use: { ...desktop, ...mode(true) } },
        { name: 'removed-phone', testMatch: forPhone, grepInvert: /@deferred/, use: { ...mobile, ...mode(true) } },
    ],
});

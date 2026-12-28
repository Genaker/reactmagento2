// Pages of the Luma sample data
export const pages = {
    home: '',
    category: 'women/tops-women/jackets-women.html',
    configurable: 'chaz-kangeroo-hoodie.html',
    simple: 'joust-duffle-bag.html',
    search: 'catalogsearch/result/?q=jacket',
    login: 'customer/account/login/',
    register: 'customer/account/create/',
    cart: 'checkout/cart/',
    contact: 'contact/',
};

/** Collects everything the browser complains about: script errors, broken files, refused styles */
export function watch(page) {
    const problems = [];
    page.on('pageerror', error => problems.push(`script: ${error.message}`));
    page.on('response', response => {
        if (response.status() >= 400) {
            problems.push(`${response.status()} ${response.url()}`);
        }
    });
    page.on('console', message => {
        if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
            const text = message.text();
            // The end of a long message says whether the browser blocked something or only reported it
            problems.push(`console: ${text.length > 300 ? `${text.slice(0, 200)} … ${text.slice(-90)}` : text}`);
        }
    });
    return problems;
}

/** Opens a page and waits until its buttons work: the deferred scripts of Magento start after the page is shown */
export async function open(page, path) {
    const response = await page.goto(path);
    await ready(page);
    return response;
}

export async function ready(page) {
    await page.waitForLoadState('load');
    await page.waitForFunction(() => typeof window.requirejs !== 'function' || (window.jQuery
        && !document.querySelector('script[type="text/x-magento-init"], .navigation [data-mage-init]')));
    if (await page.evaluate(() => typeof window.requirejs === 'function')) {
        await page.waitForLoadState('networkidle');
    }
}

export async function addSimple(page, path = pages.simple) {
    await open(page, path);
    await page.locator('#product-addtocart-button').click();
    await page.waitForLoadState('load');
    await page.waitForFunction(() => {
        const cart = JSON.parse(localStorage.getItem('mage-cache-storage') || '{}').cart;
        return cart && cart.summary_count > 0;
    });
}

export async function section(page, name) {
    return page.evaluate(async name =>
        (await (await fetch(`/customer/section/load/?sections=${name}&_=${Math.random()}`)).json())[name], name);
}

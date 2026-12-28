import { test, expect } from '@playwright/test';
import { pages } from './shop.js';

test('a cookie of one visitor does not change the cached page of the others', async ({ request }) => {
    const path = `${pages.category}?cache-test=${Date.now()}`;
    const own = await (await request.get(path, { headers: { Cookie: 'js-junk=true; css-react=false' } })).text();
    expect(own).not.toContain('requirejs/require');
    expect(own).not.toContain('category-styles-m');
    const other = await (await request.get(path, { headers: { Cookie: 'js-junk=false; css-react=true' } })).text();
    expect(other).toContain('requirejs/require');
    expect(other).toContain('category-styles-m');
});

test('the first and the cached answer are the same for the browser', async ({ request }) => {
    const path = `${pages.simple}?cache-test=${Date.now()}`;
    const first = await request.get(path);
    const second = await request.get(path);
    for (const name of ['link']) {
        expect(second.headers()[name], `header ${name}`).toBe(first.headers()[name]);
    }
});

test('an answer with data stays data', async ({ request }) => {
    const answer = await request.get('customer/section/load/?sections=cart,customer');
    expect(answer.headers()['content-type']).toContain('json');
    expect(await answer.json()).toHaveProperty('cart');
});

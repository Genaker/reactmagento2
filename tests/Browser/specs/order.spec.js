import { test, expect } from '@playwright/test';
import { addSimple, open, section } from './shop.js';

test('a guest places an order, the cart is empty after it', async ({ page }) => {
    test.setTimeout(120000);
    await addSimple(page);
    await open(page, 'checkout/');
    await page.locator('#checkout #customer-email').fill(`order-${Date.now()}@example.com`);
    const address = page.locator('#co-shipping-form');
    for (const [name, value] of Object.entries({
        firstname: 'Anna', lastname: 'Test', 'street[0]': '1 Main Street', city: 'Austin', postcode: '78701', telephone: '5125550100',
    })) {
        await address.locator(`[name="${name}"]`).fill(value);
    }
    await address.locator('[name="country_id"]').selectOption('US');
    await address.locator('[name="region_id"]').selectOption({ label: 'Texas' });
    const method = page.locator('#checkout-shipping-method-load input[type="radio"]').first();
    await expect(method).toBeVisible({ timeout: 30000 });
    await method.check();
    await page.locator('#shipping-method-buttons-container button.continue').click();
    const place = page.locator('.payment-method._active button.checkout, .payment-method button.checkout').first();
    await expect(place).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.loading-mask:visible')).toHaveCount(0, { timeout: 30000 });
    await place.click();
    await expect(page).toHaveURL(/checkout\/onepage\/success/, { timeout: 45000 });
    await expect(page.locator('.checkout-success')).toContainText(/order (number|#)/i);

    await open(page, '');
    expect((await section(page, 'cart')).summary_count || 0).toBe(0);
    await expect(page.locator('.minicart-wrapper .counter-number')).toHaveText(/^\s*0?\s*$/);
    await page.locator('.action.showcart').click();
    await expect(page.locator('.block-minicart')).toContainText('You have no items in your shopping cart');
});

/** The price of a product with the chosen custom options when the scripts of Magento are removed. */
(() => {
    'use strict';

    const place = document.getElementById('react-option-prices');
    const form = document.getElementById('product_addtocart_form');
    if (!place || !form) {
        return;
    }
    const config = JSON.parse(place.textContent);
    const box = document.querySelector(`.price-box[data-product-id="${config.productId}"]`);
    if (!box) {
        return;
    }

    function format(amount) {
        const { requiredPrecision, groupLength, groupSymbol, decimalSymbol, pattern } = config.priceFormat;
        const [whole, rest] = Math.abs(amount).toFixed(requiredPrecision).split('.');
        const grouped = whole.replace(new RegExp(`\\B(?=(\\d{${groupLength || 3}})+$)`, 'g'), () => groupSymbol);
        return (amount < 0 ? '-' : '') + pattern.replace('%s', () => grouped + (rest ? decimalSymbol + rest : '')).trim();
    }

    /** The prices of everything that is chosen or written */
    function chosen() {
        const found = [];
        form.querySelectorAll('.product-custom-option').forEach(field => {
            const id = (field.name.match(/^options(?:_|\[)(\d+)/) || [])[1];
            const option = config.options[id];

            if (!option) {
                return;
            }
            if (field.matches('select') && !option.prices) {
                [...field.selectedOptions].forEach(({ value }) => found.push(option[value]));
            } else if (field.type === 'radio' || field.type === 'checkbox') {
                found.push(field.checked && option[field.value]);
            } else if (field.value && !found.includes(option)) {
                // a date has several fields and one price
                found.push(option);
            }
        });
        return found.filter(option => option && option.prices).map(option => option.prices);
    }

    function show() {
        const prices = chosen();
        box.querySelectorAll('[data-price-type]').forEach(element => {
            const type = element.dataset.priceType;
            const extra = prices.reduce((sum, price) => sum + Number((price[type] || {}).amount || 0), 0);
            const text = element.querySelector('.price') || element;
            // the price without the options stays in the attribute, js/swatches.js changes it there
            text.textContent = format(Number(element.dataset.priceAmount) + extra);
        });
    }

    form.addEventListener('change', event => event.target.matches('.product-custom-option') && show());
    box.addEventListener('react:price', show);
    // the browser fills the fields again when the visitor comes back
    window.addEventListener('pageshow', () => chosen().length && show());
})();

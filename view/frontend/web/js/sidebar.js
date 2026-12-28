/**
 * The wish list and the compared products beside a list, from the data of the visitor in the browser.
 * The place has the name of the data and the texts: <div data-visitor-list="wishlist" data-texts="{...}">
 */
(() => {
    'use strict';

    if (window.visitorLists) {
        return;
    }
    window.visitorLists = true;

    const escape = text => String(text ?? '').replace(/[&<>"']/g, sign => `&#${sign.charCodeAt(0)};`);
    const post = (params, name, title, content = title) =>
        `<a href="#" role="button" class="${name}" data-post="${escape(params)}" title="${escape(title)}" rel="nofollow"><span>${escape(content)}</span></a>`;

    const draw = {
        wishlist(data, texts) {
            // the counter is a text: "2 items"
            const items = (data.items || []).slice(0, 3).map(item => {
                const link = `href="${escape(item.product_url)}" rel="nofollow"`;
                const image = item.image && item.image.src
                    ? `<img src="${escape(item.image.src)}" width="${escape(item.image.width)}" height="${escape(item.image.height)}" alt="${escape(item.image.alt)}" class="product-image-photo" loading="lazy">` : '';
                return `<li class="product-item"><div class="product-item-info">
                    <a class="product-item-photo" ${link} title="${escape(item.product_name)}">${image}</a>
                    <div class="product-item-details">
                        <strong class="product-item-name"><a class="product-item-link" ${link}><span>${escape(item.product_name)}</span></a></strong>
                        ${item.product_price || ''}
                        <div class="product-item-actions">
                            ${item.product_is_saleable_and_visible ? `<div class="actions-primary">${post(item.add_to_cart_params, 'action tocart primary', texts.add)}</div>` : ''}
                            <div class="actions-secondary">${post(item.delete_item_params, 'btn-remove action delete', texts.remove)}</div>
                        </div>
                    </div></div></li>`;
            });
            return `<div class="block-title"><strong role="heading" aria-level="2">${escape(texts.title)}</strong>
                    ${data.counter ? `<span class="counter">${escape(data.counter)}</span>` : ''}</div>
                <div class="block-content"><strong class="subtitle">${escape(texts.subtitle)}</strong>
                ${items.length ? `<ol class="product-items" id="wishlist-sidebar">${items.join('')}</ol>
                    <div class="actions-toolbar"><div class="primary"><a class="action details" href="${escape(texts.url)}" rel="nofollow"><span>${escape(texts.open)}</span></a></div></div>`
                : `<div class="empty">${escape(texts.empty)}</div>`}</div>`;
        },
        'compare-products'(data, texts) {
            const items = data.items || [];
            const title = `<strong id="block-compare-heading" role="heading" aria-level="2">${escape(texts.title)}</strong>`;
            if (!items.length) {
                return `<div class="block-title">${title}</div><div class="empty">${escape(texts.empty)}</div>`;
            }
            // Magento has already escaped the name of the product
            return `<div class="block-title">${title}<span class="counter qty">${items.length}</span></div>
                <div class="block-content" aria-labelledby="block-compare-heading">
                <ol id="compare-items" class="product-items product-items-names">${items.map(item => `<li class="product-item">
                    <strong class="product-item-name"><a class="product-item-link" href="${escape(item.product_url)}" rel="nofollow">${item.name}</a></strong>
                    ${post(item.remove_url, 'action delete', texts.remove)}</li>`).join('')}</ol>
                <div class="actions-toolbar">
                    <div class="primary"><a class="action compare primary" href="${escape(data.listUrl || texts.url)}" rel="nofollow"><span>${escape(texts.open)}</span></a></div>
                    <div class="secondary">${post(texts.clear, 'action clear', texts.clearTitle)}</div>
                </div></div>`;
        },
    };

    function show(data) {
        document.querySelectorAll('[data-visitor-list]').forEach(place => {
            const name = place.dataset.visitorList;
            place.innerHTML = draw[name](data[name] || {}, JSON.parse(place.dataset.texts));
        });
    }

    function stored() {
        try {
            return JSON.parse(localStorage.getItem('mage-cache-storage')) || {};
        } catch (error) {
            return {};
        }
    }

    function start() {
        show(stored());
        // react-core.js tells when the data comes, without it the data is Magento's
        document.addEventListener('mage:sections', event => show(event.detail));
        window.addEventListener('storage', event => event.key === 'mage-cache-storage' && show(stored()));
        if (typeof window.requirejs === 'function') {
            window.require(['Magento_Customer/js/customer-data'], sections => {
                const update = () => show(Object.fromEntries(Object.keys(draw).map(name => [name, sections.get(name)()])));
                Object.keys(draw).forEach(name => sections.get(name).subscribe(update));
                update();
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();

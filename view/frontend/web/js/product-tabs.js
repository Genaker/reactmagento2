/** The tabs of the product page when the scripts of Magento are removed. */
(() => {
    'use strict';

    function open(content) {
        const items = content.closest('.product.data.items') || document;

        items.querySelectorAll('.data.item.content').forEach(other => {
            other.style.display = other === content ? 'block' : 'none';
        });
        items.querySelectorAll('.data.item.title').forEach(title => {
            title.classList.toggle('active', title.querySelector(`a[href$="#${CSS.escape(content.id)}"]`) !== null);
        });
    }

    /** Opens the tab that has the element, as #reviews or #review-form inside of it */
    function openFor(hash) {
        const target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
        const content = target && target.closest('.data.item.content');

        if (content) {
            open(content);
        }
        return content ? target : null;
    }

    document.addEventListener('click', event => {
        const title = event.target.closest('.data.item.title');
        const link = title ? title.querySelector('a') : event.target.closest('.reviews-actions a');
        const target = link && openFor(link.hash);

        if (target) {
            event.preventDefault();
            if (!title) {
                target.scrollIntoView({ behavior: 'smooth' });
            }
        }
    });

    function start() {
        const target = openFor(location.hash);
        if (target) {
            target.scrollIntoView();
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();

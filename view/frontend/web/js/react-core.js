/**
 * What the optimised pages need when the scripts of Magento are removed: the data of the visitor, the mini cart, the menu,
 * the toolbar and the filters of a list, the links that send a form, the reviews and the messages.
 *
 * react-core.min.js is made from this file: npm run core
 */
var mage = (() => {
    'use strict';

    const SECTIONS = ['messages', 'customer', 'compare-products', 'last-ordered-items', 'cart', 'wishlist', 'loggedAsCustomer'];
    const HOUR = 3600 * 1000;
    const baseUrl = window.BASE_URL || '/';
    const shopUrl = name => (window.checkout || {})[name];

    /** The storage of the browser can be switched off */
    const storage = (() => {
        try {
            window.localStorage.getItem('mage-cache-storage');
            return window.localStorage;
        } catch (error) {
            const values = {};
            return {
                getItem: name => values[name] ?? null,
                setItem: (name, value) => { values[name] = String(value); },
                removeItem: name => { delete values[name]; },
            };
        }
    })();

    function getCookie(name) {
        const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
        return match ? decodeURIComponent(match[1]) : null;
    }

    function setCookie(name, value, days = 7, path = '/') {
        const expires = days ? '; expires=' + new Date(Date.now() + days * 24 * HOUR).toUTCString() : '';
        document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}${expires}; path=${path}`;
    }

    function onDOM(callback, ...args) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => callback(...args));
        } else {
            callback(...args);
        }
    }

    function onLoad(callback, ...args) {
        window.addEventListener('load', () => callback(...args));
    }

    /** One listener for every element of the kind, also for the ones that come later */
    function on(type, selector, callback) {
        document.addEventListener(type, event => {
            const element = event.target.closest && event.target.closest(selector);
            if (element) {
                callback(event, element);
            }
        });
    }

    /* The form key. The one of a cached page is not the visitor's, a form sent with it is ignored */

    function getFormKey() {
        let formKey = getCookie('form_key');
        // The same form as Magento's own key. A key with a dash is changed by the escaping of Magento and then refused.
        if (!formKey || formKey.includes('-')) {
            const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
            formKey = [...crypto.getRandomValues(new Uint32Array(16))].map(number => letters[number % letters.length]).join('');
            setCookie('form_key', formKey, 1);
        }
        return formKey;
    }

    function updateFormKeys() {
        const formKey = getFormKey();
        document.querySelectorAll('input[name="form_key"]').forEach(input => { input.value = formKey; });
    }

    /** Sends a form, as the links with data-post of Magento do */
    function post(url, data = {}) {
        const form = document.createElement('form');
        form.method = 'post';
        form.action = url;
        for (const [name, value] of Object.entries({ ...data, form_key: getFormKey() })) {
            const input = document.createElement('input');
            input.type = 'hidden';
            input.name = name;
            input.value = value;
            form.append(input);
        }
        document.body.append(form);
        form.submit();
    }

    const getUenc = () => window.curentUenc;
    const addToCompare = product => post(baseUrl + 'catalog/product_compare/add/', { product, uenc: getUenc() });
    const addToWishlist = (product, options = {}) => post(baseUrl + 'wishlist/index/add/', { ...options, product, uenc: getUenc() });

    /* The messages */

    let hideMessages;

    function displayMessages() {
        const container = document.querySelector('.page.messages');
        let messages;
        try {
            // Magento leaves an empty cookie after it has shown the messages
            messages = JSON.parse(getCookie('mage-messages') || '[]');
        } catch (error) {
            console.error('Error parsing messages from cookie:', error);
        }
        if (!container || !Array.isArray(messages) || !messages.length) {
            return;
        }
        container.replaceChildren(...messages.map(message => {
            const element = document.createElement('div');
            element.className = `message-${message.type} ${message.type} message`;
            element.dataset.uiId = `message-${message.type}`;
            element.setAttribute('role', 'alert');
            // the text comes from the server with its links
            element.innerHTML = `<div>${message.text}</div>`;
            return element;
        }));
        container.style.display = 'block';
        setCookie('mage-messages', '', -1);
        clearTimeout(hideMessages);
        hideMessages = setTimeout(() => {
            container.replaceChildren();
            container.style.display = 'none';
        }, 10000);
    }

    /* The data of the visitor. The pages come from the cache and know nothing about the cart and the name */

    function stored() {
        try {
            return JSON.parse(storage.getItem('mage-cache-storage')) || {};
        } catch (error) {
            return {};
        }
    }

    function save(data) {
        storage.setItem('mage-cache-storage', JSON.stringify(data));
        setCookie('section_data_ids', JSON.stringify(Object.fromEntries(
            Object.entries(data).map(([name, section]) => [name, section.data_id])
        )), 0);
    }

    async function requestSections(sections) {
        const response = await fetch(`${baseUrl}customer/section/load/?sections=${encodeURIComponent(sections.join(','))}`, {
            cache: 'no-store',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!response.ok) {
            throw new Error(`Failed to fetch data: ${response.status} ${response.statusText}`);
        }
        return response.json();
    }

    /** Magento changes the cookie private_content_version when the data of the visitor changes */
    function isFresh(version) {
        return version === storage.getItem('private_content_version')
            && new Date(storage.getItem('mage-cache-timeout') || 0) > new Date();
    }

    function show(data) {
        updateCartData(data.cart);
        updateCustomer(data.customer);
        updateFormKeys();
        document.dispatchEvent(new CustomEvent('mage:sections', { detail: data }));
        return data;
    }

    /**
     * @param {Array} sections all of them by default
     * @param {Boolean} isForced asks the server also when the data in the browser is fresh
     */
    async function loadSectionData(sections = SECTIONS, isForced = false) {
        const version = getCookie('private_content_version');
        const isAll = sections === SECTIONS;
        try {
            if (!isForced) {
                // A visitor who has done nothing yet has no data, so the server is not asked on every page
                if (!version && !storage.getItem('private_content_version')) {
                    return show({});
                }
                if (version && isFresh(version)) {
                    return show(stored());
                }
            }
            const answer = await requestSections(sections);
            const data = isAll ? answer : { ...stored(), ...answer };
            save(data);
            // a part of the data does not make the rest fresh
            if (isAll) {
                storage.setItem('mage-cache-timeout', new Date(Date.now() + HOUR).toISOString());
                if (version) {
                    storage.setItem('private_content_version', getCookie('private_content_version') || version);
                } else {
                    storage.removeItem('private_content_version');
                }
            }
            return show(data);
        } catch (error) {
            console.error('Error fetching private content:', error);
            return null;
        }
    }

    function showAll(selector, isShown) {
        document.querySelectorAll(selector).forEach(element => { element.style.display = isShown ? 'block' : 'none'; });
    }

    function updateCustomer(data) {
        const place = document.querySelector('.customer-name');
        const isLoggedIn = Boolean(data && data.firstname && place);

        showAll('.link.logout', !isLoggedIn);
        showAll('.link.login', isLoggedIn);
        if (!isLoggedIn) {
            return;
        }
        let welcome = document.getElementById('customer-account-link');
        if (!welcome) {
            welcome = document.createElement('span');
            welcome.id = 'customer-account-link';
            place.append(welcome);
            place.addEventListener('click', event => {
                const menu = document.querySelector('.customer-menu');
                event.preventDefault();
                if (menu) {
                    menu.style.display = menu.style.display === 'block' ? 'none' : 'block';
                }
            });
        }
        welcome.textContent = 'Welcome, ' + data.firstname;
    }

    function updateCartData(data) {
        const number = document.querySelector('.counter-number');
        const counter = number && number.closest('.counter.qty');
        if (!data || !number) {
            return;
        }
        // The subtotal comes with the currency and the number format of the store, inside of a span
        const subtotal = new DOMParser().parseFromString(data.subtotal || '', 'text/html').body.textContent.trim();
        number.textContent = data.summary_count && parseFloat(data.subtotalAmount) ? subtotal : '';
        if (counter) {
            counter.classList.toggle('empty', !data.summary_count);
        }
    }

    return {
        displayMessages, loadSectionData, updateCartData, updateFormKeys, getFormKey, getCookie, stored,
        addToWishlist, addToCompare, post, getUenc, shopUrl, baseUrl, on, onLoad, onDOM,
        localStorage: storage, getLocalStorage: () => storage, isLoaded: () => document.readyState === 'complete', doc: document,
    };
})();

// Names that a theme could use before
Object.assign(window, {
    getFormKey: mage.getFormKey, updateFormKeys: mage.updateFormKeys, getUenc: mage.getUenc, onLoad: mage.onLoad, onDOM: mage.onDOM,
});

(() => {
    'use strict';

    const { on, onDOM } = mage;
    const find = selector => document.querySelector(selector);

    // The visitor can press a button before the data comes
    mage.updateFormKeys();
    onDOM(mage.updateFormKeys);
    mage.loadSectionData();
    onDOM(mage.displayMessages);
    // The back button shows the page as it was left, with the old cart
    window.addEventListener('pageshow', event => {
        if (event.persisted) {
            mage.loadSectionData();
        }
    });

    /* The menu */

    on('click', '.action.nav-toggle', () => {
        const menu = find('.nav-sections');
        if (menu) {
            menu.classList.toggle('active');
        }
    });
    document.addEventListener('click', event => {
        const menu = find('.nav-sections.active');
        if (menu && !menu.contains(event.target) && !event.target.closest('.action.nav-toggle')) {
            menu.classList.remove('active');
        }
    });

    // The name of a category opens the category, the rest of its line opens the submenu
    on('click', '.navigation .level-top', (event, link) => {
        const href = link.tagName === 'A' && link.getAttribute('href');
        if (!href || event.target !== link) {
            return;
        }
        const submenu = link.closest('li').querySelector('.submenu');
        const isOpen = link.classList.contains('active');

        event.preventDefault();
        document.querySelectorAll('.navigation .level-top.active').forEach(other => {
            const otherMenu = other.closest('li').querySelector('.submenu');
            other.classList.remove('active');
            if (otherMenu) {
                otherMenu.style.display = 'none';
            }
        });
        if (submenu && !isOpen) {
            link.classList.add('active');
            submenu.style.display = 'block';
        }
    });
    onDOM(() => document.querySelectorAll('.navigation .submenu').forEach(submenu => { submenu.style.display = 'none'; }));

    function openSection(title) {
        document.querySelectorAll('.section-item-title').forEach(other => {
            other.classList.toggle('active', other === title);
        });
        const id = title.querySelector('a').getAttribute('href').slice(1);
        document.querySelectorAll('.section-item-content.nav-sections-item-content').forEach(content => {
            content.style.display = content.id === id ? 'block' : 'none';
        });
    }
    on('click', 'a.nav-sections-item-switch', (event, link) => {
        event.preventDefault();
        openSection(link.parentElement);
    });
    onDOM(() => document.querySelectorAll('.section-item-content.nav-sections-item-content').forEach(content => {
        content.style.display = content.id === 'store.menu' ? 'block' : 'none';
    }));

    function toggle(element) {
        if (element) {
            element.style.display = element.style.display === 'block' ? 'none' : 'block';
        }
    }
    on('click', '[data-role="minisearch-label"]', () => toggle(find('form.minisearch .control')));

    /* A list of products */

    on('click', '.filter-options-title', (event, title) => title.closest('.filter-options-item').classList.toggle('active'));
    on('click', '.block.filter strong[data-role="title"]', () => toggle(find('.filter-options')));

    function openList(name, value) {
        const url = new URL(location.href);
        url.searchParams.set(name, value);
        url.searchParams.delete('p');
        location.href = url;
    }
    // A page has two toolbars, above and below the products
    on('change', '[data-role="sorter"]', (event, list) => openList('product_list_order', list.value));
    on('change', '[data-role="limiter"]', (event, list) => openList('product_list_limit', list.value));
    on('click', '[data-role="mode-switcher"]', (event, link) => {
        event.preventDefault();
        openList('product_list_mode', link.dataset.value);
    });
    on('click', '[data-role="direction-switcher"]', (event, link) => {
        event.preventDefault();
        // Magento writes the direction that the link leads to in data-value
        const isUp = (new URL(location.href).searchParams.get('product_list_dir') || 'asc') === 'asc';
        openList('product_list_dir', link.dataset.value || (isUp ? 'desc' : 'asc'));
    });

    /* Buying. Magento sends the buttons disabled and enables them with its scripts */

    onDOM(() => document.querySelectorAll('.action.tocart:disabled').forEach(button => {
        // js/swatches.js enables the button when the options are chosen
        if (window.productType !== 'configurable' || button.id !== 'product-addtocart-button') {
            button.disabled = false;
        }
    }));

    /** The chosen options and the quantity of the product on the page */
    function chosen() {
        const form = document.getElementById('product_addtocart_form');
        const entries = form ? [...new FormData(form)] : [];
        return Object.fromEntries(entries.filter(([name, value]) => typeof value === 'string'
            && /^(qty|super_attribute|options)/.test(name)));
    }
    on('click', '[data-post]', (event, link) => {
        let params;
        event.preventDefault();
        try {
            params = JSON.parse(link.dataset.post);
        } catch (error) {
            return;
        }
        const { confirmation, confirmationMessage, ...data } = params.data || {};
        if (confirmation && !window.confirm(confirmationMessage)) {
            return;
        }
        const isThisProduct = link.dataset.action === 'add-to-wishlist' && link.closest('.product-info-main');
        mage.post(params.action, { ...(isThisProduct ? chosen() : {}), ...data });
    });

    onDOM(() => document.querySelectorAll('.block.related li.item.product.product-item').forEach(item => { item.style.display = ''; }));

    /* The required fields. Magento checks them with its scripts, here the browser does it and has the words for it */

    const REQUIRED = /required(-by-name)?['"]?\s*:\s*(?!\s*false)/;
    document.addEventListener('submit', event => {
        if (window.requirejs) {
            return;
        }
        const form = event.target;
        form.querySelectorAll('[data-validate*="required"], select.required.product-custom-option').forEach(field => {
            const isNeeded = !field.dataset.validate || REQUIRED.test(field.dataset.validate);
            // one box of a group is enough, the browser would ask for every one. A hidden field can not show a message
            if (isNeeded && field.type !== 'checkbox') {
                field.required = field.getClientRects().length > 0;
            }
        });
        if (!form.checkValidity()) {
            event.preventDefault();
            event.stopImmediatePropagation();
            form.reportValidity();
        }
    }, true);

    /* The reviews are a separate page of the shop, it comes when the place for it is seen */

    async function loadReviews(place, url) {
        const response = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        if (response.ok) {
            place.innerHTML = await response.text();
        }
    }
    onDOM(() => {
        const place = document.getElementById('product-review-container');
        if (!place || !window.productId) {
            return;
        }
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                observer.disconnect();
                loadReviews(place, `${mage.baseUrl}review/product/listAjax/id/${window.productId}/`);
            }
        }, { rootMargin: '300px' });
        observer.observe(place);
        place.addEventListener('click', event => {
            const link = event.target.closest('.pages a');
            if (link) {
                event.preventDefault();
                loadReviews(place, link.href).then(() => place.scrollIntoView({ behavior: 'smooth' }));
            }
        });
    });

    /* The mini cart. The server draws it, see CustomerData/Cart.php */

    const cartUrl = () => mage.shopUrl('shoppingCartUrl') || mage.baseUrl + 'checkout/cart/';
    const checkoutUrl = () => mage.shopUrl('checkoutUrl') || mage.baseUrl + 'checkout/';

    function drawCart(data) {
        const place = document.getElementById('minicart-content-wrapper');
        if (place && data && data.cart && data.cart.html_cart) {
            place.innerHTML = data.cart.html_cart;
            return true;
        }
        return false;
    }
    function showCart(isShown) {
        const block = find('.block.block-minicart');
        if (block) {
            block.style.display = isShown ? 'block' : 'none';
        }
    }
    async function openCart() {
        if (drawCart(mage.stored()) || drawCart(await mage.loadSectionData(['cart'], true))) {
            showCart(true);
        } else {
            location.href = cartUrl();
        }
    }
    on('click', '.action.showcart', event => {
        const block = find('.block.block-minicart');
        event.preventDefault();
        if (block && block.style.display === 'block') {
            showCart(false);
        } else {
            openCart();
        }
    });
    on('click', '#btn-minicart-close', () => showCart(false));
    document.addEventListener('click', event => {
        // the cart is drawn again after a change, then the pressed button is not in the page any more
        if (event.target.isConnected && !event.target.closest('.minicart-wrapper')) {
            showCart(false);
        }
    });
    document.addEventListener('keydown', event => event.key === 'Escape' && showCart(false));

    async function changeCart(url, data) {
        const place = document.getElementById('minicart-content-wrapper');
        place.style.opacity = '.5';
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                body: new URLSearchParams({ ...data, form_key: mage.getFormKey() }),
            });
            const answer = await response.json();
            if (!answer.success) {
                window.alert(answer.error_message);
            }
            drawCart(await mage.loadSectionData(['cart'], true));
        } catch (error) {
            location.href = cartUrl();
        } finally {
            place.style.opacity = '';
        }
    }
    function removeItem(item, question) {
        if (window.confirm(question)) {
            changeCart(mage.shopUrl('removeItemUrl') || mage.baseUrl + 'checkout/sidebar/removeItem/', { item_id: item });
            return true;
        }
        return false;
    }
    on('click', '#mini-cart .action.delete', (event, link) => {
        event.preventDefault();
        removeItem(link.dataset.cartItem, link.dataset.confirm);
    });
    on('change', '#mini-cart .cart-item-qty', (event, input) => {
        const quantity = Number(input.value);
        const remove = input.closest('.product-item').querySelector('.action.delete');
        if (quantity > 0) {
            changeCart(mage.shopUrl('updateItemQtyUrl') || mage.baseUrl + 'checkout/sidebar/updateItemQty/', {
                item_id: input.dataset.cartItem, item_qty: quantity,
            });
        } else if (input.value === '' || !removeItem(input.dataset.cartItem, remove.dataset.confirm)) {
            input.value = input.defaultValue;
        }
    });

    // Chrome prepares the checkout while the button is being pressed. The page opens at once, prepared or not
    let isPrepared = false;
    function prepareCheckout() {
        if (isPrepared || !(HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) {
            return;
        }
        isPrepared = true;
        const rules = document.createElement('script');
        rules.type = 'speculationrules';
        rules.textContent = JSON.stringify({ prerender: [{ source: 'list', urls: [checkoutUrl()] }] });
        document.head.append(rules);
    }
    on('pointerover', '#top-cart-btn-checkout', prepareCheckout);
    on('pointerdown', '#top-cart-btn-checkout', prepareCheckout);
    on('click', '#top-cart-btn-checkout', event => {
        event.preventDefault();
        location.href = checkoutUrl();
    });
})();

/**
 * Options of configurable products without the scripts of Magento.
 *
 * On the product page: the choice, the options that are still possible, the price, the images and the button.
 * In a list: the picture of the chosen color, which goes to the cart or to the page of the product.
 */
(function () {
    'use strict';

    if (window.reactSwatches) {
        return;
    }
    window.reactSwatches = true;

    /** Click, Enter and Space on an option inside of the root */
    function onOption(root, selector, choose) {
        function handle(event) {
            var option = event.target.closest && event.target.closest(selector);

            if (option && (event.type === 'click' || event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                choose(option);
            }
        }
        root.addEventListener('click', handle);
        root.addEventListener('keydown', handle);
    }

    function formatPrice(amount, format) {
        var parts = Math.abs(amount).toFixed(format.requiredPrecision).split('.'),
            whole = parts[0].replace(new RegExp('\\B(?=(\\d{' + (format.groupLength || 3) + '})+$)', 'g'), format.groupSymbol);

        return (amount < 0 ? '-' : '') + format.pattern.replace('%s', function () {
            return whole + (parts[1] ? format.decimalSymbol + parts[1] : '');
        }).trim();
    }

    function product(root, config) {
        var attributes = Array.prototype.slice.call(root.querySelectorAll('.swatch-attribute')),
            index = config.index || {},
            prices = config.optionPrices || {},
            box = document.querySelector('.product-info-main [data-role="priceBox"]'),
            button = document.getElementById('product-addtocart-button'),
            isPriceChanged = false,
            waiting,
            firstImages;

        function input(attribute) {
            return attribute.querySelector('.super-attribute-select');
        }

        /** Products with all chosen options, one attribute can be left out and one option can be added */
        function products(without, option) {
            return Object.keys(index).filter(function (id) {
                return attributes.every(function (attribute) {
                    var value = attribute === without ? option : input(attribute).value;

                    return !value || String(index[id][attribute.dataset.attributeId]) === value;
                });
            });
        }

        function isComplete() {
            return attributes.every(function (attribute) { return input(attribute).value; });
        }

        function setOption(attribute, value) {
            var label = '';

            input(attribute).value = value;
            attribute.querySelectorAll('.swatch-option').forEach(function (option) {
                var isSelected = value !== '' && option.dataset.optionId === value;

                option.classList.toggle('selected', isSelected);
                option.setAttribute('aria-selected', isSelected);
                label = isSelected ? option.dataset.optionLabel : label;
            });
            attribute.querySelector('.swatch-attribute-selected-option').textContent = label;
        }

        function showPossible() {
            attributes.forEach(function (attribute) {
                attribute.querySelectorAll('.swatch-option, option[value]:not([value=""])').forEach(function (option) {
                    var isPossible = products(attribute, option.dataset.optionId || option.value).length > 0;

                    if (option.tagName === 'OPTION') {
                        option.disabled = !isPossible;
                    } else {
                        option.classList.toggle('disabled', !isPossible);
                        option.setAttribute('aria-disabled', !isPossible);
                    }
                });
            });
        }

        function showPrice() {
            var $ = window.jQuery,
                widget = box && $ && $(box).data('magePriceBox'),
                isReady = widget && widget.cache && widget.cache.displayPrices,
                price = products().map(function (id) { return prices[id]; }).filter(Boolean).sort(function (a, b) {
                    return a.finalPrice.amount - b.finalPrice.amount;
                })[0],
                changes = {},
                old;

            if (!box || !price || !isPriceChanged) {
                return;
            }
            if (isReady) {
                // the price box of Magento adds the prices of the custom options itself, it wants the difference
                Object.keys(widget.options.prices || {}).forEach(function (code) {
                    if (price[code]) {
                        changes[code] = { amount: price[code].amount - widget.options.prices[code].amount };
                    }
                });
                $(box).trigger('updatePrice', { prices: changes });
            } else if (config.priceFormat) {
                box.querySelectorAll('[data-price-type]').forEach(function (element) {
                    var value = price[element.dataset.priceType],
                        text = element.querySelector('.price') || element;

                    if (value) {
                        element.dataset.priceAmount = value.amount;
                        text.textContent = formatPrice(value.amount, config.priceFormat);
                    }
                });
                // js/option-prices.js adds the custom options
                box.dispatchEvent(new Event('react:price'));
            }
            old = box.querySelector('.sly-old-price');
            if (old) {
                old.style.display = price.oldPrice && price.oldPrice.amount !== price.finalPrice.amount ? 'block' : 'none';
            }
            box.querySelectorAll('.normal-price .price-label').forEach(function (label) {
                label.style.display = isComplete() ? 'none' : '';
            });
        }

        function element(tag, className, content) {
            var node = document.createElement(tag);

            node.className = className;
            [].concat(content).forEach(function (part) { node.append(part); });

            return node;
        }

        /** The quantity discounts of the chosen product, in the markup of Magento */
        function showTierPrices(tiers) {
            var block = document.querySelector('[data-role="tier-price-block"]'),
                list = element('ul', 'prices-tier items', []);

            if (!block || !config.priceFormat || !config.text) {
                return;
            }
            (tiers || []).forEach(function (tier) {
                var price = element('span', 'price-container price-tier_price', element(
                        'span', 'price-wrapper price-including-tax', element('span', 'price', formatPrice(tier.price, config.priceFormat))
                    )),
                    withoutTax,
                    // the text is translated, %1 and %2 can change places
                    text = config.text.tier.split(/(%[12])/).map(function (part) {
                        return { '%1': String(tier.qty), '%2': price }[part] || part;
                    });

                if (tier.basePrice !== undefined) {
                    withoutTax = element('span', 'price-wrapper price-excluding-tax',
                        element('span', 'price', formatPrice(tier.basePrice, config.priceFormat)));
                    withoutTax.dataset.label = config.text.withoutTax;
                    price.append(withoutTax);
                }
                list.append(element('li', 'item', text.concat(' ', element('strong', 'benefit',
                    [config.text.save + ' ', element('span', 'percent', String(tier.percentage)), '%']))));
            });
            block.replaceChildren(list);
            block.style.display = list.children.length ? '' : 'none';
        }

        /** The gallery can start later than the options, the choice waits for it */
        function showImages(attribute, tries) {
            var gallery = document.querySelector('[data-gallery-role="gallery-placeholder"]'),
                value = input(attribute).value,
                found = products().concat(value ? products(attribute, value) : []).filter(function (id) {
                    return config.images && config.images[id];
                })[0],
                api = gallery && (gallery.htmlGallery ? gallery.htmlGallery.api
                    : window.jQuery && window.jQuery(gallery).data('gallery')),
                images = value && found ? config.images[found] : [];

            clearTimeout(waiting);
            if (api) {
                firstImages = firstImages || api.returnCurrentImages();
                // a product without images shows the ones of the page, a theme can keep them after the ones of the product
                if (!images.length || config.keepsImages) {
                    images = images.concat(firstImages.map(function (image) {
                        return Object.assign({}, image, { isMain: !images.length && image.isMain });
                    }));
                }
                api.updateData(images);
            } else if (gallery && (tries || 0) < 50) {
                waiting = setTimeout(function () { showImages(attribute, (tries || 0) + 1); }, 200);
            }
        }

        function changed(attribute) {
            isPriceChanged = true;
            showPossible();
            showPrice();
            showTierPrices(isComplete() && (prices[products()[0]] || {}).tierPrices);
            if (button) {
                button.disabled = !isComplete();
            }
            if (attribute.hasAttribute('data-updates-image')) {
                showImages(attribute);
            }
        }

        onOption(root, '.swatch-option', function (option) {
            var attribute = option.closest('.swatch-attribute');

            if (!option.classList.contains('disabled')) {
                // the second click takes the choice back, or the options of the other attributes stay limited
                setOption(attribute, option.classList.contains('selected') ? '' : option.dataset.optionId);
                changed(attribute);
            }
        });
        root.addEventListener('change', function (event) {
            if (event.target.matches('.swatch-select')) {
                changed(event.target.closest('.swatch-attribute'));
            }
        });

        // a browser can fill the fields again after a reload, the page would not show that choice
        attributes.forEach(function (attribute) { setOption(attribute, ''); });
        showPossible();
        if (button) {
            button.disabled = !isComplete();
        }
        // a link can bring the choice: #93=50 from the cart, ?color=50 or #color=50 from other places
        attributes.forEach(function (attribute) {
            var id = attribute.dataset.attributeId,
                code = attribute.dataset.attributeCode,
                hash = new URLSearchParams(location.hash.slice(1)),
                value = String((config.defaultValues || {})[id] || hash.get(id) || hash.get(code)
                    || new URLSearchParams(location.search).get(code) || '');

            if (value && products(attribute, value).length) {
                setOption(attribute, value);
                changed(attribute);
            }
        });
        // the price box of Magento writes its own price over the chosen one when it starts and when the quantity changes
        function showPriceAfter() {
            setTimeout(showPrice, 0);
        }
        if (box && window.require) {
            window.require(['jquery'], function ($) {
                $(box).on('price-box-initialized', showPriceAfter);
                $('#qty').on('input', showPriceAfter);
                // it could start before this listener
                showPriceAfter();
            });
        }
    }

    /** The chosen options of a product in a list go with its form and its links */
    function takeAlong(item, root, attribute, value) {
        var form = item.querySelector('form[data-role="tocart-form"]'),
            name = 'super_attribute[' + attribute.dataset.attributeId + ']',
            field = form && form.elements[name];

        if (form && !field) {
            field = document.createElement('input');
            field.type = 'hidden';
            field.name = name;
            field.dataset.swatchCode = attribute.dataset.attributeCode;
            form.append(field);
        }
        if (field) {
            field.value = value;
        }
        item.querySelectorAll('a[href]').forEach(function (link) {
            var parts = link.href.split('#'), hash = new URLSearchParams(parts[1] || '');

            if (parts[0] === root.dataset.productUrl) {
                hash.set(attribute.dataset.attributeCode, value);
                link.href = parts[0] + '#' + hash;
            }
        });
    }

    /** A product that needs more options than the list has is chosen on its page, with the options it already has */
    function onListSubmit(event) {
        var form = event.target,
            item = form.matches('form[data-role="tocart-form"]') && form.closest('.product-item'),
            root = item && item.querySelector('[data-swatch-list]'),
            chosen = form.querySelectorAll('[data-swatch-code]'),
            hash = new URLSearchParams();

        if (root && chosen.length && chosen.length < Number(root.dataset.attributes)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            chosen.forEach(function (field) { hash.set(field.dataset.swatchCode, field.value); });
            location.assign(root.dataset.productUrl + '#' + hash);
        }
    }

    function list() {
        var images = {};

        document.addEventListener('submit', onListSubmit, true);

        onOption(document, '[data-swatch-list] .swatch-option[data-product-id]', function (option) {
            var id = option.dataset.productId,
                item = option.closest('.product-item'),
                image = item && item.querySelector('img.product-image-photo');

            if (item) {
                takeAlong(item, option.closest('[data-swatch-list]'), option.closest('.swatch-attribute'), option.dataset.optionId);
            }
            if (!id || !image) {
                return;
            }
            option.closest('.swatch-attribute').querySelectorAll('.swatch-option').forEach(function (other) {
                other.classList.toggle('selected', other === option);
            });
            // clicks on several colors: the last one counts, not the last answer
            image.dataset.swatchProduct = id;
            images[id] = images[id] || fetch(
                option.closest('[data-swatch-list]').dataset.swatchList + '?product_id=' + encodeURIComponent(id) + '&isAjax=true'
            ).then(function (response) { return response.json(); });
            images[id].then(function (data) {
                if (data && data.medium && image.dataset.swatchProduct === id) {
                    image.src = data.medium;
                }
            }).catch(function () {
                delete images[id];
            });
        });
    }

    function start() {
        var root = document.querySelector('[data-swatches]'),
            config = document.querySelector('[data-swatches-config]');

        if (root && config) {
            product(root, JSON.parse(config.textContent));
        }
        list();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();

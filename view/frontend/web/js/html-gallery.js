/**
 * What the HTML gallery cannot do by itself: the current thumbnail, the zoom, the video, other images for another colour.
 * Without this file the gallery still shows, swipes and opens the images.
 *
 * For other scripts the gallery answers as the gallery of Magento does (mage/gallery/gallery with Fotorama):
 * $('[data-gallery-role=gallery-placeholder]').data('gallery') has first, last, prev, next, seek, updateData,
 * updateOptions, returnCurrentImages and "fotorama" with show, load, activeIndex, activeFrame, data, size,
 * requestFullScreen, cancelFullScreen, setOptions. The element triggers gallery:loaded, fotorama:ready, fotorama:show,
 * fotorama:showend, fotorama:fullscreenenter and fotorama:fullscreenexit. Without jQuery: element.htmlGallery.api.
 */
(function () {
    'use strict';

    if (window.HtmlGallery) {
        return;
    }

    const VIDEO = [
        [/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/, 'https://www.youtube-nocookie.com/embed/$1?autoplay=1'],
        [/vimeo\.com\/(?:video\/)?(\d+)/, 'https://player.vimeo.com/video/$1?autoplay=1']
    ];

    function videoPlayer(url) {
        for (const [pattern, player] of VIDEO) {
            const found = url.match(pattern);
            if (found) {
                return player.replace('$1', found[1]);
            }
        }
        return null;
    }

    class HtmlGallery {
        constructor(element) {
            this.element = element;
            this.stage = element.querySelector('[data-gallery-stage]');
            this.thumbs = element.querySelector('[data-gallery-thumbs]');
            this.index = 0;
            this.images = this.slides.map((slide, number) => {
                const video = slide.classList.contains('gallery-video');
                return {
                    img: slide.querySelector('img').src, full: video ? slide.querySelector('img').src : slide.href,
                    thumb: this.thumbs.children[number].querySelector('img').src, caption: slide.querySelector('img').alt,
                    isMain: number === 0, type: video ? 'video' : 'image', videoUrl: video ? slide.href : null,
                };
            });
            this.api = this.createApi();

            this.stage.addEventListener('scroll', () => this.onScroll(), { passive: true });
            this.stage.addEventListener('click', event => this.onSlide(event));
            this.stage.addEventListener('keydown', event => this.onKey(event, step => this.show(this.index + step)));
            this.thumbs.addEventListener('click', event => {
                const thumb = event.target.closest('.thumb');
                if (thumb) {
                    event.preventDefault();
                    this.show([...this.thumbs.children].indexOf(thumb));
                }
            });
        }

        createApi() {
            const gallery = this;
            const fotorama = {
                options: {},
                get activeIndex() { return gallery.index; },
                get activeFrame() { return { ...gallery.images[gallery.index], i: gallery.index + 1 }; },
                get data() { return gallery.images; },
                get size() { return gallery.images.length; },
                /** @param {Number|String|Object} target index from 0, '>' next, '<' previous, '>>' last, '<<' first */
                show(target) {
                    const index = typeof target === 'object' ? target.index : target;
                    const steps = { '>': gallery.index + 1, '<': gallery.index - 1, '>>': gallery.images.length - 1, '<<': 0 };
                    gallery.show(index in steps ? steps[index] : Number(index));
                    return fotorama;
                },
                load(images) { gallery.updateData(images); return fotorama; },
                requestFullScreen() { gallery.zoom(gallery.index); return fotorama; },
                cancelFullScreen() { if (gallery.dialog) gallery.dialog.close(); return fotorama; },
                setOptions(options) { Object.assign(fotorama.options, options); return fotorama; },
            };

            return {
                fotorama,
                first: () => fotorama.show('<<'),
                last: () => fotorama.show('>>'),
                prev: () => fotorama.show('<'),
                next: () => fotorama.show('>'),
                /** @param {Number} number counts from 1, a negative one from the end, as in Magento */
                seek: number => {
                    if (Number.isInteger(number) && number !== 0) {
                        fotorama.show(number > 0 ? number - 1 : gallery.images.length + number);
                    }
                },
                updateOptions: options => { if (options && typeof options === 'object') fotorama.setOptions(options); },
                updateData: images => { if (Array.isArray(images)) gallery.updateData(images); },
                returnCurrentImages: () => gallery.images.map(image => ({ ...image })),
            };
        }

        /** Scripts of Magento look for the gallery in the data of jQuery, which can come after us */
        publish() {
            const ready = () => {
                if (window.jQuery) {
                    window.jQuery(this.element).data('gallery', this.api);
                }
                this.trigger('gallery:loaded');
                this.trigger('fotorama:ready');
            };
            if (!window.jQuery && typeof window.requirejs === 'function') {
                window.requirejs(['jquery'], ready);
            } else {
                ready();
            }
        }

        trigger(name) {
            if (window.jQuery) {
                window.jQuery(this.element).trigger(name, [this.api.fotorama]);
            } else {
                this.element.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: this.api.fotorama }));
            }
        }

        get slides() {
            return [...this.stage.children];
        }

        show(index) {
            const count = this.slides.length;
            index = (index + count) % count;
            this.stage.scrollTo({ left: index * this.stage.clientWidth, behavior: 'smooth' });
            this.select(index);
        }

        select(index) {
            if (index === this.index) {
                return;
            }
            this.stopVideo();
            this.trigger('fotorama:show');
            this.index = index;
            [...this.thumbs.children].forEach((thumb, number) => {
                thumb.toggleAttribute('aria-current', number === index);
            });
            this.trigger('fotorama:showend');
        }

        onScroll() {
            clearTimeout(this.scrolling);
            this.scrolling = setTimeout(() => this.select(Math.round(this.stage.scrollLeft / this.stage.clientWidth)), 100);
        }

        onKey(event, go) {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (step) {
                event.preventDefault();
                go(step);
            }
        }

        onSlide(event) {
            const slide = event.target.closest('.gallery-slide');
            // a new tab is still a new tab
            if (!slide || event.ctrlKey || event.metaKey || event.shiftKey) {
                return;
            }
            if (!slide.classList.contains('gallery-video')) {
                event.preventDefault();
                this.zoom(this.slides.indexOf(slide));
                return;
            }
            const player = videoPlayer(slide.href);
            if (player) {
                event.preventDefault();
                const frame = document.createElement('iframe');
                frame.src = player;
                frame.allow = 'autoplay; fullscreen';
                slide.append(frame);
                slide.classList.add('playing');
            }
        }

        stopVideo() {
            this.stage.querySelectorAll('.playing').forEach(slide => {
                slide.querySelector('iframe').remove();
                slide.classList.remove('playing');
            });
        }

        zoom(index) {
            const pictures = this.slides.filter(slide => !slide.classList.contains('gallery-video'));
            let current = pictures.indexOf(this.slides[index]);
            const dialog = document.createElement('dialog');
            const image = document.createElement('img');
            const show = step => {
                current = (current + step + pictures.length) % pictures.length;
                image.src = pictures[current].href;
                image.alt = pictures[current].querySelector('img').alt;
            };
            const button = (name, sign, label, action) => {
                const element = document.createElement('button');
                element.type = 'button';
                element.className = name;
                element.textContent = sign;
                element.setAttribute('aria-label', label);
                element.addEventListener('click', action);
                dialog.append(element);
            };

            dialog.className = 'gallery-zoom';
            dialog.setAttribute('aria-label', this.element.getAttribute('aria-label') || '');
            button('close', '\u00d7', 'Close', () => dialog.close());
            if (pictures.length > 1) {
                button('previous', '\u2039', 'Previous', () => show(-1));
                button('next', '\u203a', 'Next', () => show(1));
            }
            dialog.append(image);
            dialog.addEventListener('keydown', event => this.onKey(event, show));
            dialog.addEventListener('click', event => event.target.closest('button') || dialog.close());
            dialog.addEventListener('close', () => {
                dialog.remove();
                this.dialog = null;
                this.trigger('fotorama:fullscreenexit');
            });
            show(0);
            document.body.append(dialog);
            dialog.showModal();
            this.dialog = dialog;
            this.trigger('fotorama:fullscreenenter');
        }

        /**
         * Shows other images, for example of the chosen colour.
         *
         * @param {Array} images as in "images" of the configurable product: img, full, thumb, caption, isMain, videoUrl
         */
        updateData(images) {
            if (!images || !images.length) {
                return;
            }
            const main = images.filter(image => image.isMain).slice(0, 1);
            const slide = this.stage.children[0];
            const thumb = this.thumbs.children[0];
            const sorted = main.concat(images.filter(image => image !== main[0]));

            this.stopVideo();
            const slides = sorted.map((image, number) => {
                const copy = slide.cloneNode(true);
                const picture = copy.querySelector('img');
                // the small image for phones was made for the first image only
                copy.querySelectorAll('source').forEach(source => source.remove());
                copy.id = 'gallery-image-' + number;
                copy.href = image.videoUrl || image.full;
                copy.classList.toggle('gallery-video', Boolean(image.videoUrl));
                picture.removeAttribute('srcset');
                picture.src = image.img;
                picture.alt = image.caption || '';
                if (number) {
                    picture.removeAttribute('id');
                    picture.removeAttribute('fetchpriority');
                    picture.loading = 'lazy';
                }
                return copy;
            });
            const thumbs = sorted.map((image, number) => {
                const copy = thumb.cloneNode(true);
                copy.href = '#gallery-image-' + number;
                copy.toggleAttribute('aria-current', number === 0);
                copy.querySelector('img').src = image.thumb;
                copy.querySelector('img').alt = image.caption || '';
                return copy;
            });

            this.stage.replaceChildren(...slides);
            this.thumbs.replaceChildren(...thumbs);
            this.thumbs.hidden = thumbs.length < 2;
            this.stage.scrollLeft = 0;
            this.index = 0;
            this.images = sorted.map((image, number) => ({
                ...image, isMain: number === 0, type: image.videoUrl ? 'video' : 'image', videoUrl: image.videoUrl || null,
            }));
        }
    }

    window.HtmlGallery = HtmlGallery;

    function start() {
        document.querySelectorAll('[data-html-gallery]').forEach(element => {
            if (!element.htmlGallery) {
                element.htmlGallery = new HtmlGallery(element);
                element.htmlGallery.publish();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();

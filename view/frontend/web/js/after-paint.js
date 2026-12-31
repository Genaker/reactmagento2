/**
 * Runs the scripts of the page after its first frame is painted.
 *
 * The scripts wait in <template id="scripts-after-paint">, where the browser neither loads nor runs them,
 * and are preloaded by <link rel="preload">, so nothing is lost on the network.
 */
(function () {
    var holder = document.getElementById('scripts-after-paint'), started = false;

    function isCode(script) {
        return !script.type || /javascript|ecmascript|module/i.test(script.type);
    }

    // A page that is ready does not tell it again, so a late listener is called at once
    function lateListeners(target, event, isPast) {
        var add = target.addEventListener;
        target.addEventListener = function (type, listener) {
            if (type === event && isPast() && typeof listener === 'function') {
                return setTimeout(listener.bind(target, new Event(event)), 0);
            }
            return add.apply(this, arguments);
        };
    }

    function run() {
        if (started || !holder) {
            return;
        }
        started = true;
        var scripts = Array.prototype.slice.call(holder.content.querySelectorAll('script')), index = 0;

        // Data for the scripts (x-magento-init, templates) goes first, the code may look for it
        scripts.filter(function (script) { return !isCode(script); }).forEach(function (script) {
            document.body.appendChild(script);
        });
        scripts = scripts.filter(isCode);
        lateListeners(document, 'DOMContentLoaded', function () { return document.readyState !== 'loading'; });
        lateListeners(window, 'load', function () { return document.readyState === 'complete'; });

        (function next() {
            var source = scripts[index++], script, i;
            if (!source) {
                return;
            }
            script = document.createElement('script');
            for (i = 0; i < source.attributes.length; i++) {
                script.setAttribute(source.attributes[i].name, source.attributes[i].value);
            }
            script.nonce = source.nonce || source.getAttribute('nonce') || '';
            if (source.src) {
                script.async = false;
                script.onload = script.onerror = next;
                document.body.appendChild(script);
            } else {
                script.text = source.text;
                document.body.appendChild(script);
                next();
            }
        })();
    }

    // Styles that only the scripts need stand before them with data-scripts-wait: the scripts start when they are in
    function whenStylesAreIn(start) {
        var links = Array.prototype.filter.call(
                document.querySelectorAll('link[rel="stylesheet"][data-scripts-wait]'),
                function (link) { return !link.sheet; }
            ),
            left = links.length;

        if (!left) {
            return start();
        }
        links.forEach(function (link) {
            var done = function () {
                if (--left === 0) {
                    start();
                }
            };

            link.addEventListener('load', done);
            link.addEventListener('error', done);
        });
        // a stylesheet that never answers must not leave the page without scripts
        setTimeout(start, 3000);
    }

    function runWithStyles() {
        whenStylesAreIn(run);
    }

    if (document.hidden) {
        return runWithStyles();
    }
    requestAnimationFrame(function () { setTimeout(runWithStyles, 0); });
    setTimeout(runWithStyles, 2000);
})();

#!/usr/bin/env node
/**
 * Puts our change into Magento's own knockout.js, so that an update of Magento is merged by running this again:
 *
 *   node knockout-build.js <magento>/lib/web/knockoutjs/knockout.js [output]
 *   npx terser@5 <output> -c -m --comments '/^!/' -o <output without .js>.min.js
 *
 * Knockout applies all bindings of a page in one long task. With the change it stops after
 * ko.options.bindingTimeBudget milliseconds, lets the browser work, and continues in a new task.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPTION = "'foreachHidesDestroyed': false";
const LOOP = `                        while (currentChild = nextInQueue) {
                            // Keep a record of the next child *before* applying bindings, in case the binding removes the current child from its position
                            nextInQueue = ko.virtualElements.nextSibling(currentChild);
                            applyBindingsToNodeAndDescendantsInternal(bindingContext, currentChild);
                        }
                    }
                    ko.bindingEvent.notify(elementOrVirtualElement, ko.bindingEvent.childrenComplete);
                }
`;
const NEW_LOOP = `                        applyBindingsToChildren(bindingContext, elementOrVirtualElement, nextInQueue);
                    } else {
                        ko.bindingEvent.notify(elementOrVirtualElement, ko.bindingEvent.childrenComplete);
                    }
                }

                // React-Luma: the bindings of a page are applied in several short tasks, not in one long task
                function applyBindingsToChildren(bindingContext, parent, child, afterPause) {
                    var pausesBefore = bindingPause.count, next;

                    while (child) {
                        if (bindingPause.isNeeded()) {
                            bindingPause.add(parent, function () {
                                // no parent = the child was replaced while we were waiting
                                applyBindingsToChildren(bindingContext, parent, child.parentNode ? child : null, true);
                            });
                            return;
                        }
                        // Keep a record of the next child *before* applying bindings, in case the binding removes the current child from its position
                        next = ko.virtualElements.nextSibling(child);
                        // during the pause other code could have applied its own bindings to the element
                        if (!afterPause || !(ko.utils.domData.get(child, boundElementDomDataKey) || {}).alreadyBound) {
                            applyBindingsToNodeAndDescendantsInternal(bindingContext, child);
                        }
                        child = next;
                    }

                    if (bindingPause.count !== pausesBefore) {
                        // something inside of us is still waiting, we are complete after it
                        bindingPause.add(parent, function () {
                            ko.bindingEvent.notify(parent, ko.bindingEvent.childrenComplete);
                        });
                    } else {
                        ko.bindingEvent.notify(parent, ko.bindingEvent.childrenComplete);
                    }
                }

                var bindingPause = (function () {
                    var startedAt = null,       // when the current task began to apply bindings
                        queue = [],
                        added = null,           // what the running callback has added
                        channel = window['MessageChannel'] && new MessageChannel();

                    function now() {
                        return window.performance ? performance.now() : +new Date();
                    }

                    function start() {
                        startedAt = now();
                        setTimeout(function () { startedAt = null; }, 0);
                    }

                    function wake() {
                        channel ? channel.port2.postMessage(0) : setTimeout(run, 0);
                    }

                    function run() {
                        start();
                        added = [];
                        try {
                            // many small steps fit into one task
                            while (queue.length && !added.length && !pause.isNeeded()) {
                                queue.shift()();
                            }
                        } finally {
                            // the inner blocks go before the blocks that wait for them
                            queue = added.concat(queue);
                            added = null;
                            if (queue.length) wake();
                        }
                    }

                    if (channel) channel.port1.onmessage = run;

                    var pause = {
                        count: 0,
                        isNeeded: function () {
                            var budget = ko.options['bindingTimeBudget'];
                            if (startedAt === null) start();
                            return budget > 0 && now() - startedAt > budget;
                        },
                        add: function (parent, callback) {
                            var wasInPage = parent.isConnected,
                                step = function () {
                                    // nobody needs the bindings of a block that has left the page
                                    if (!wasInPage || parent.isConnected) callback();
                                };
                            pause.count++;
                            if (added) {
                                added.push(step);
                            } else {
                                queue.push(step);
                                if (queue.length === 1) wake();
                            }
                        }
                    };

                    return pause;
                })();
`;

export function build(source) {
    for (const part of [OPTION, LOOP]) {
        if (source.split(part).length !== 2) {
            throw new Error('Knockout has changed, look at the change by hand. Not found once: ' + part.trim().split('\n')[0]);
        }
    }

    return source
        .replace(OPTION, () => OPTION + ",\n                'bindingTimeBudget': 30  // React-Luma: milliseconds, 0 = never pause")
        .replace(LOOP, () => NEW_LOOP);
}

const file = fileURLToPath(import.meta.url);

if (process.argv[1] && fs.realpathSync(process.argv[1]) === file) {
    const [input, output = path.dirname(file) + '/pub/static/frontend/Magento/luma/en_US/knockoutjs/knockout.js'] = process.argv.slice(2);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, build(fs.readFileSync(input, 'utf8')));
    console.log('Written: ' + output);
}

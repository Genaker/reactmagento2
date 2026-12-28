import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../../knockout-build.js';

const read = path => readFileSync(path, 'utf8');
const magento = process.env.MAGENTO_ROOT && `${process.env.MAGENTO_ROOT}/lib/web/knockoutjs/knockout.js`;

test('our Knockout is the one of Magento with our change', { skip: !magento && 'MAGENTO_ROOT is not set' }, () => {
    const ours = read(new URL('../../pub/static/frontend/Magento/luma/en_US/knockoutjs/knockout.js', import.meta.url));
    assert.ok(ours === build(read(magento)), 'Magento has a new Knockout: run node knockout-build.js <magento>/lib/web/knockoutjs/knockout.js');
});

test('the minified file has the change too', () => {
    assert.match(read(new URL('../../pub/static/frontend/Magento/luma/en_US/knockoutjs/knockout.min.js', import.meta.url)), /bindingTimeBudget/);
});

test('an unknown Knockout is refused, not broken', () => {
    assert.throws(() => build('var ko = {};'), /Knockout has changed/);
});

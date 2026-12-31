<?php

use React\React\Plugin\CacheKeyByCookie;

afterEach(function () {
    unset($_COOKIE['js-junk'], $_COOKIE['css-react']);
});

test('a page is cached apart for each value of the cookies of the module', function () {
    $key = fn () => (new CacheKeyByCookie())->afterGetValue(null, 'abc');

    $none = $key();
    $_COOKIE['css-react'] = 'true';
    $optimised = $key();
    $_COOKIE['css-react'] = 'false';
    $theme = $key();
    $_COOKIE['js-junk'] = 'true';
    $noScripts = $key();

    expect(array_unique([$none, $optimised, $theme, $noScripts]))->toHaveCount(4);
    expect($optimised)->toStartWith('abc')->toMatch('/^\w+$/');
});

test('the key is the same for the same cookies, whatever else the browser sends', function () {
    $_COOKIE = ['css-react' => 'true', 'js-junk' => 'false', 'X-Magento-Vary' => 'old'];
    $first = (new CacheKeyByCookie())->afterGetValue(null, 'abc');
    $_COOKIE = ['js-junk' => 'false', 'css-react' => 'true'];

    expect((new CacheKeyByCookie())->afterGetValue(null, 'abc'))->toBe($first);
});

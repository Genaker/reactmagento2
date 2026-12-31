<?php

use React\React\Settings;

afterEach(function () {
    unset($_GET['gallery'], $_GET['js-junk'], $_COOKIE['js-junk']);
});

test('the gallery of the module is the default, a setting keeps Fotorama of Magento', function () {
    expect((new Settings(new MockScopeConfig()))->isHtmlGallery())->toBeTrue();
    expect((new Settings(new MockScopeConfig(['react_vue_config/product/html_gallery' => '0'])))->isHtmlGallery())->toBeFalse();
});

test('the address chooses the gallery for one request', function () {
    $_GET['gallery'] = 'fotorama';
    expect((new Settings(new MockScopeConfig()))->isHtmlGallery())->toBeFalse();
    $_GET['gallery'] = 'html';
    expect((new Settings(new MockScopeConfig(['react_vue_config/product/html_gallery' => '0'])))->isHtmlGallery())->toBeTrue();
});

test('without the scripts of Magento there is no Fotorama to keep', function () {
    $_GET['gallery'] = 'fotorama';
    $settings = new Settings(new MockScopeConfig(['react_vue_config/junk/remove' => '1', 'react_vue_config/product/html_gallery' => '0']));

    expect($settings->isHtmlGallery())->toBeTrue();
});

test('every setting is read for the store of the page', function () {
    $module = dirname(__DIR__, 2);
    $files = array_merge(glob("$module/*.php"), glob("$module/*/*.php"), glob("$module/view/frontend/templates/*.phtml"));
    foreach ($files as $file) {
        preg_match_all('/onfig->(?:getValue|isSetFlag)\([^,()]+\)/', file_get_contents($file), $withoutStore);
        expect($withoutStore[0])->toBe([], $file);
    }
});

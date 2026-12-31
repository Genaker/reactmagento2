<?php
/**
 * Pest test for React\React\DeferJS
 * Tests styles-l.css deferral logic with ACTUAL class and mocked dependencies
 * 
 * Run: vendor/bin/pest Unit/DeferJS.test.php
 * 
 * APPROACH: Hybrid bootstrap (bootstrap.php)
 * - Loads Pest's PHPUnit 10+ first
 * - Then loads Magento classes via custom autoloader (skips PHPUnit)
 * - Both coexist without conflicts!
 * - We use the ACTUAL DeferJS class
 * - Dependencies are mocked
 * - NO method copying needed!
 */

/**
 * Uses the ACTUAL DeferJS class from Magento!
 * NO method copying - tests the real implementation directly!
 * 
 * The hybrid bootstrap loads both Pest's PHPUnit and Magento classes successfully
 */
class DeferJSTestHelper
{
    private $actualInstance;
    private $reflection;
    
    public function __construct($dependencies = [])
    {
        // Create mock dependencies if not provided
        $scopeConfig = $dependencies['scopeConfig'] ?? new MockScopeConfig();
        
        // Create the ACTUAL DeferJS instance from Magento!
        // The bootstrap autoloader will handle loading interfaces
        $this->actualInstance = new \React\React\DeferJS($scopeConfig);
        $this->reflection = new \ReflectionClass($this->actualInstance);
    }
    
    /**
     * Get the actual instance
     */
    public function getInstance()
    {
        return $this->actualInstance;
    }
    
    /**
     * Call a private/protected method using Reflection API
     */
    public function callMethod($methodName, ...$args)
    {
        $method = $this->reflection->getMethod($methodName);
        $method->setAccessible(true);
        return $method->invoke($this->actualInstance, ...$args);
    }
    
    /**
     * Convenience methods for testing private methods
     */
    public function shouldDeferJS(): bool
    {
        return $this->callMethod('shouldDeferJS');
    }
}

// Mock classes that implement actual Magento interfaces
// MockScopeConfig is loaded from Unit/Mocks.php

beforeEach(function () {
    $this->helper = new DeferJSTestHelper();
});

test('shouldDeferJS returns false when GET parameter defer-js is false', function () {
    $_GET['defer-js'] = 'false';
    $result = $this->helper->callMethod('shouldDeferJS');
    unset($_GET['defer-js']);
    
    expect($result)->toBeFalse();
});

test('shouldDeferJS returns true when GET parameter defer-js is true', function () {
    $_GET['defer-js'] = 'true';
    $result = $this->helper->callMethod('shouldDeferJS');
    unset($_GET['defer-js']);
    
    expect($result)->toBeTrue();
});

test('shouldDeferJS uses config value when GET parameter not set', function () {
    // Clear GET parameter
    unset($_GET['defer-js']);
    
    // Test with config disabled
    $helperDisabled = new DeferJSTestHelper([
        'scopeConfig' => new MockScopeConfig(['react_vue_config/junk/defer_js' => '0'])
    ]);
    expect($helperDisabled->callMethod('shouldDeferJS'))->toBeFalse();
    
    // Test with config enabled
    $helperEnabled = new DeferJSTestHelper([
        'scopeConfig' => new MockScopeConfig(['react_vue_config/junk/defer_js' => '1'])
    ]);
    expect($helperEnabled->callMethod('shouldDeferJS'))->toBeTrue();
});

test('shouldDeferJS defaults to true when config is not set', function () {
    // Clear GET parameter
    unset($_GET['defer-js']);
    
    // Test with config not set (null)
    $helperDefault = new DeferJSTestHelper([
        'scopeConfig' => new MockScopeConfig([])
    ]);
    expect($helperDefault->callMethod('shouldDeferJS'))->toBeTrue();
});



/**
 * Runs the observer over a page and gives the page back
 */
function deferredPage(string $html, array $config = []): string
{
    $response = new class ($html) {
        public function __construct(public string $body)
        {
        }

        public function getBody()
        {
            return $this->body;
        }

        public function setBody($body)
        {
            $this->body = $body;
        }
    };
    $observer = new \Magento\Framework\Event\Observer(['event' => new \Magento\Framework\DataObject(['response' => $response])]);
    (new \React\React\DeferJS(new MockScopeConfig($config + ['react_vue_config/junk/remove' => '0'])))->execute($observer);

    return $response->body;
}

const PAGE_WITH_SCRIPTS = '<html><head><script src="https://shop.test/static/frontend/Magento/luma/en_US/requirejs/require.js"></script><script no-defer>var early = 1;</script></head>'
    . '<body><p>Text</p><script type="text/x-magento-init">{"*":{}}</script><script>require([], function () {});</script></body></html>';

test('the scripts wait for the first paint in a template and their files are preloaded', function () {
    unset($_GET['defer-js']);
    $page = deferredPage(PAGE_WITH_SCRIPTS);

    expect($page)->toContain('<link rel="preload" as="script" href="https://shop.test/static/frontend/Magento/luma/en_US/requirejs/require.js">');
    preg_match('@<template id="scripts-after-paint">(.*)</template>@s', $page, $template);
    expect($template[1])->toContain('<script src="https://shop.test/static/frontend/Magento/luma/en_US/requirejs/require.js"></script>');
    expect($template[1])->toContain('text/x-magento-init');
    expect($template[1])->toContain('require([], function () {});');
    // A script marked no-defer stays where it was, the loader itself is the only script outside the template
    expect($page)->toContain('<head><script no-defer>var early = 1;</script></head>');
    expect($page)->toContain('</template><script async src="https://shop.test/static/frontend/Magento/luma/en_US/React_React/js/after-paint.js"></script>');
    expect($page)->not->toContain('requestAnimationFrame');
    expect(strpos($page, '</template>'))->toBeLessThan(strripos($page, '</body>'));
});

test('the scripts only move to the bottom when waiting for the paint is switched off', function () {
    unset($_GET['defer-js']);
    $page = deferredPage(PAGE_WITH_SCRIPTS, ['react_vue_config/junk/after_paint' => '0']);

    expect($page)->not->toContain('scripts-after-paint');
    expect($page)->toContain('<p>Text</p><script src="https://shop.test/static/frontend/Magento/luma/en_US/requirejs/require.js"></script>');
});

test('the address chooses between the paint and the bottom', function () {
    $_GET['defer-js'] = 'bottom';
    expect(deferredPage(PAGE_WITH_SCRIPTS))->not->toContain('scripts-after-paint');
    $_GET['defer-js'] = 'paint';
    expect(deferredPage(PAGE_WITH_SCRIPTS, ['react_vue_config/junk/after_paint' => '0']))->toContain('scripts-after-paint');
    unset($_GET['defer-js']);
});

test('a page whose scripts are not moved has no loader', function () {
    unset($_GET['defer-js']);
    $page = deferredPage(PAGE_WITH_SCRIPTS, ['react_vue_config/junk/defer_js' => '0']);

    expect($page)->toBe(PAGE_WITH_SCRIPTS);
});

test('a page without require.js keeps its scripts at the bottom', function () {
    unset($_GET['defer-js']);
    $page = deferredPage('<html><head><script src="https://shop.test/other.js"></script></head><body><p>Text</p></body></html>');

    expect($page)->not->toContain('scripts-after-paint');
    expect($page)->toContain('<p>Text</p><script src="https://shop.test/other.js"></script>');
});

const PAGE_WITH_GALLERY_STYLES = '<html><head><link rel="stylesheet" href="https://shop.test/static/styles-m.css" />'
    . '<link rel="stylesheet" type="text/css" media="all" href="https://shop.test/static/frontend/Magento/luma/en_US/mage/gallery/gallery.css" />'
    . '<script src="https://shop.test/static/frontend/Magento/luma/en_US/requirejs/require.js"></script></head>'
    . '<body><p>Text</p><script>require([], function () {});</script></body></html>';

test('the styles of Fotorama leave the head and stand before the scripts that need them', function () {
    unset($_GET['defer-js']);
    $page = deferredPage(PAGE_WITH_GALLERY_STYLES);
    $head = substr($page, 0, strpos($page, '</head>'));
    $link = '<link data-scripts-wait rel="stylesheet" type="text/css" media="all" href="https://shop.test/static/frontend/Magento/luma/en_US/mage/gallery/gallery.css" />';

    expect($head)->not->toContain('gallery.css');
    expect($head)->toContain('styles-m.css');
    expect(substr_count($page, 'gallery.css'))->toBe(1);
    expect(strpos($page, $link))->toBeGreaterThan(strpos($page, '<p>Text</p>'));
    expect(strpos($page, $link))->toBeLessThan(strpos($page, '<template id="scripts-after-paint">'));
});

test('the styles of Fotorama stay in the head when the scripts are not moved', function () {
    $_GET['defer-js'] = 'false';
    $page = deferredPage(PAGE_WITH_GALLERY_STYLES);
    unset($_GET['defer-js']);

    expect($page)->toBe(PAGE_WITH_GALLERY_STYLES);
});

test('the loader is minified where the scripts are', function (string $min) {
    $loaded = (new DeferJSTestHelper())->callMethod(
        'afterPaint',
        '<script src="http://shop/static/frontend/Magento/luma/en_US/requirejs/require' . $min . '.js"></script>'
    );

    expect($loaded)->toContain('src="http://shop/static/frontend/Magento/luma/en_US/React_React/js/after-paint' . $min . '.js"');
})->with(['', '.min']);

test('the loader is found after a compact deploy', function () {
    $loaded = (new DeferJSTestHelper())->callMethod(
        'afterPaint',
        '<script src="http://shop/static/version1/base/Magento/base/default/requirejs/require.min.js"></script>'
    );

    expect($loaded)->toContain('src="http://shop/static/version1/frontend/Magento/base/default/React_React/js/after-paint.min.js"');
});

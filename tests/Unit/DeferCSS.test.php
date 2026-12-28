<?php
/**
 * Pest test for React\React\DeferCSS
 * Tests where the wide-screen stylesheet is put
 * 
 * Run: vendor/bin/pest Unit/DeferCSS.test.php
 */

class DeferCSSTestHelper
{
    private $actualInstance;
    private $reflection;
    
    public function __construct($dependencies = [])
    {
        // Create mock dependencies if not provided
        $scopeConfig = $dependencies['scopeConfig'] ?? new MockScopeConfig();
        
        // Create the ACTUAL DeferCSS instance from Magento!
        $this->actualInstance = new \React\React\DeferCSS($scopeConfig);
        $this->reflection = new \ReflectionClass($this->actualInstance);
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
    public function hasDesktopMediaQuery(string $linkTag): bool
    {
        return $this->callMethod('hasDesktopMediaQuery', $linkTag);
    }
    
    public function deferCSS(string $html): string
    {
        return $this->callMethod('deferCSS', $html);
    }
    
    public function shouldDeferCSS(): bool
    {
        return $this->callMethod('shouldDeferCSS');
    }
}

// Mock classes that implement actual Magento interfaces
// MockScopeConfig is loaded from Unit/Mocks.php

beforeEach(function () {
    $this->helper = new DeferCSSTestHelper();
});

test('hasDesktopMediaQuery detects desktop media query with min-width', function () {
    $linkTag = '<link rel="stylesheet" type="text/css" media="screen and (min-width: 768px)" href="https://react-luma.cnxt.link/static/version1765430810/styles-l.min.css" />';
    
    expect($this->helper->hasDesktopMediaQuery($linkTag))->toBeTrue();
});

test('hasDesktopMediaQuery returns false for mobile media query', function () {
    $linkTag = '<link rel="stylesheet" media="(max-width: 767px)" href="styles-m.css" />';
    
    expect($this->helper->hasDesktopMediaQuery($linkTag))->toBeFalse();
});

test('the wide-screen stylesheet goes after the phone styles as a plain link', function () {
    $wide = '<link rel="stylesheet" type="text/css" media="screen and (min-width: 768px)" href="https://shop.test/static/version1/styles-l.min.css" />';
    $html = '<html><head>' . $wide . '<link rel="stylesheet" href="category-styles-m.min.css" /></head><body>Test</body></html>';

    $result = $this->helper->deferCSS($html);

    // The browser itself loads a stylesheet late when its media does not match the screen
    expect(substr_count($result, $wide))->toBe(1);
    expect(strpos($result, $wide))->toBeGreaterThan(strpos($result, 'category-styles-m.min.css'));
    expect(strpos($result, $wide))->toBeLessThan(strpos($result, '</head>'));
});

test('no script and no document.write is needed for the wide-screen stylesheet', function () {
    $html = '<html><head><link rel="stylesheet" type="text/css" media="screen and (min-width: 768px)" href="styles-l.css" /></head><body>Test</body></html>';

    $result = $this->helper->deferCSS($html);

    expect($result)->not->toContain('<script');
    expect($result)->not->toContain('document.write');
    expect($result)->not->toContain('rel="preload"');
});

test('deferCSS does not defer styles-l.css without desktop media query', function () {
    $html = '<html><head><link rel="stylesheet" href="styles-l.css" /></head><body>Test</body></html>';
    
    $result = $this->helper->deferCSS($html);
    
    // Should remain unchanged (no script added)
    expect($result)->not->toContain('<script');
    expect($result)->toBe($html);
});

test('shouldDeferCSS returns false when GET parameter defer-css is false', function () {
    $_GET['defer-css'] = 'false';
    $result = $this->helper->callMethod('shouldDeferCSS');
    unset($_GET['defer-css']);
    
    expect($result)->toBeFalse();
});

test('shouldDeferCSS returns true when GET parameter defer-css is true', function () {
    $_GET['defer-css'] = 'true';
    $result = $this->helper->callMethod('shouldDeferCSS');
    unset($_GET['defer-css']);
    
    expect($result)->toBeTrue();
});

test('shouldDeferCSS uses config value when GET parameter not set', function () {
    // Clear GET parameter
    unset($_GET['defer-css']);
    
    // Test with config disabled
    $helperDisabled = new DeferCSSTestHelper([
        'scopeConfig' => new MockScopeConfig(['react_vue_config/css/defer_css' => '0'])
    ]);
    expect($helperDisabled->callMethod('shouldDeferCSS'))->toBeFalse();
    
    // Test with config enabled
    $helperEnabled = new DeferCSSTestHelper([
        'scopeConfig' => new MockScopeConfig(['react_vue_config/css/defer_css' => '1'])
    ]);
    expect($helperEnabled->callMethod('shouldDeferCSS'))->toBeTrue();
});

test('shouldDeferCSS defaults to true when config is not set', function () {
    // Clear GET parameter
    unset($_GET['defer-css']);
    
    // Test with config not set (null)
    $helperDefault = new DeferCSSTestHelper([
        'scopeConfig' => new MockScopeConfig([])
    ]);
    expect($helperDefault->callMethod('shouldDeferCSS'))->toBeTrue();
});

<?php
/**
 * Pest test for React\React\Block\Product\View\Gallery
 * Tests image preload functionality
 * 
 * Run: vendor/bin/pest Unit/Gallery.test.php
 */

// Mock classes - define before GalleryTestHelper
// MockScopeConfig is loaded from Unit/Mocks.php

class MockImagePreload extends \React\React\Features\ImagePreload
{
    public $preloadCalled = false;
    public $preloadUrl = null;
    public $preloadIsBase64 = null;
    public $preloadPriority = null;

    public function __construct()
    {
    }
    
    public function preloadImage($imageUrl, $isBase64 = false, $fetchpriority = 'high', $media = '')
    {
        $this->preloadCalled = true;
        $this->preloadUrl = $imageUrl;
        $this->preloadIsBase64 = $isBase64;
        $this->preloadPriority = $fetchpriority;
        // Don't call parent to avoid actual header() calls in tests
    }
    
    public function preloadImages(array $imageUrls, $isBase64 = false, $fetchpriority = 'high')
    {
        // Mock implementation
    }
}

class MockHttpResponse implements \Magento\Framework\App\Response\HttpInterface
{
    public $headers = [];
    
    public function setHeader($name, $value, $replace = false)
    {
        if ($replace || !isset($this->headers[$name])) {
            $this->headers[$name] = $value;
        } else {
            // Append to existing header
            $this->headers[$name] .= ', ' . $value;
        }
    }
    
    public function getHeader($name) 
    { 
        return $this->headers[$name] ?? null; 
    }
    
    public function getHeaders() 
    { 
        return $this->headers; 
    }
    
    public function clearHeader($name) { unset($this->headers[$name]); }
    public function clearHeaders() { $this->headers = []; }
    public function setHttpResponseCode($code) {}
    public function setRedirect($url, $code = 302) {}
    public function sendResponse() {}
    public function setBody($body) {}
    public function appendBody($value) {}
    public function setStatusHeaderCode($httpCode) {}
    public function setStatusHeader($httpCode, $version = null, $phrase = null) {}
    public function getHttpResponseCode() { return 200; }
    public function getBody() { return ''; }
    public function sendHeaders() {}
    public function sendContent() {}
    public function setNoCacheHeaders() {}
    public function representJson($content) {}
}

/**
 * Test helper class that provides access to private methods
 */
class GalleryTestHelper
{
    private $actualInstance;
    private $reflection;
    private $mockScopeConfig;
    public $capturedHeaders;
    
    public function __construct($dependencies = [])
    {
        // Create mock ScopeConfig
        $this->mockScopeConfig = $dependencies['scopeConfig'] ?? new MockScopeConfig();
        
        // Create anonymous classes that extend Magento classes
        $context = $dependencies['context'] ?? new class extends \Magento\Catalog\Block\Product\Context {
            public function __construct() {
                // Skip parent constructor to avoid complex dependencies
            }
        };
        
        $arrayUtils = $dependencies['arrayUtils'] ?? new class extends \Magento\Framework\Stdlib\ArrayUtils {
            public function __construct() {
                // Skip parent constructor
            }
        };
        
        $jsonEncoder = $dependencies['jsonEncoder'] ?? new class implements \Magento\Framework\Json\EncoderInterface {
            public function encode($data) {
                return json_encode($data);
            }
        };
        
        $imagePreload = $dependencies['imagePreload'] ?? new MockImagePreload();
        
        $this->actualInstance = new \React\React\Block\Product\View\Gallery(
            $context,
            $arrayUtils,
            $jsonEncoder,
            $imagePreload,
            new \React\React\Settings($this->mockScopeConfig)
        );
        
        // Inject mock ScopeConfig using reflection
        $reflection = new \ReflectionClass($this->actualInstance);
        $scopeConfigProperty = $reflection->getProperty('_scopeConfig');
        $scopeConfigProperty->setAccessible(true);
        $scopeConfigProperty->setValue($this->actualInstance, $this->mockScopeConfig);
        
        $this->reflection = $reflection;
    }
    
    /**
     * Get the mock ScopeConfig for setting values
     */
    public function getMockScopeConfig()
    {
        return $this->mockScopeConfig;
    }
    
    /**
     * Get the actual instance
     */
    public function getInstance()
    {
        return $this->actualInstance;
    }
    
    /**
     * Call a public method
     */
    public function callMethod($methodName, ...$args)
    {
        $method = $this->reflection->getMethod($methodName);
        return $method->invoke($this->actualInstance, ...$args);
    }
    
    /**
     * Convenience method for preloadMobileImage
     */
    public function preloadMobileImage($imageUrl, $isBase64 = false)
    {
        return $this->callMethod('preloadMobileImage', $imageUrl, $isBase64);
    }
}

beforeEach(function () {
    $this->imagePreload = new MockImagePreload();
    $this->httpResponse = new MockHttpResponse();
    $this->helper = new GalleryTestHelper([
        'imagePreload' => $this->imagePreload,
        'httpResponse' => $this->httpResponse
    ]);
});

test('preloadMobileImage passes the picture on with high priority', function () {
    $this->helper->preloadMobileImage('https://example.com/image.jpg');

    expect($this->imagePreload->preloadUrl)->toBe('https://example.com/image.jpg')
        ->and($this->imagePreload->preloadIsBase64)->toBeFalse()
        ->and($this->imagePreload->preloadPriority)->toBe('high');
});

test('Gallery block extends Magento Gallery', function () {
    $instance = $this->helper->getInstance();
    
    expect($instance)->toBeInstanceOf(\Magento\Catalog\Block\Product\View\Gallery::class);
    expect($instance)->toBeInstanceOf(\React\React\Block\Product\View\Gallery::class);
});

test('isBase64ImageEnabled returns false when config is disabled', function () {
    $mockScopeConfig = new MockScopeConfig([
        'react_vue_config/product/base64_image' => '0'
    ]);
    $helper = new GalleryTestHelper([
        'scopeConfig' => $mockScopeConfig
    ]);
    
    $result = $helper->callMethod('isBase64ImageEnabled');
    
    expect($result)->toBeFalse();
});

test('isBase64ImageEnabled returns true when config is enabled', function () {
    $mockScopeConfig = new MockScopeConfig([
        'react_vue_config/product/base64_image' => '1'
    ]);
    $helper = new GalleryTestHelper([
        'scopeConfig' => $mockScopeConfig
    ]);
    
    $result = $helper->callMethod('isBase64ImageEnabled');
    
    expect($result)->toBeTrue();
});

test('isBase64ImageEnabled returns false by default when config is not set', function () {
    $mockScopeConfig = new MockScopeConfig([]);
    $helper = new GalleryTestHelper([
        'scopeConfig' => $mockScopeConfig
    ]);
    
    $result = $helper->callMethod('isBase64ImageEnabled');
    
    expect($result)->toBeFalse();
});

test('isBase64ImageEnabled handles string values correctly', function () {
    // Test with string "1"
    $mockScopeConfig1 = new MockScopeConfig([
        'react_vue_config/product/base64_image' => '1'
    ]);
    $helper1 = new GalleryTestHelper([
        'scopeConfig' => $mockScopeConfig1
    ]);
    expect($helper1->callMethod('isBase64ImageEnabled'))->toBeTrue();
    
    // Test with string "0"
    $mockScopeConfig2 = new MockScopeConfig([
        'react_vue_config/product/base64_image' => '0'
    ]);
    $helper2 = new GalleryTestHelper([
        'scopeConfig' => $mockScopeConfig2
    ]);
    expect($helper2->callMethod('isBase64ImageEnabled'))->toBeFalse();
});

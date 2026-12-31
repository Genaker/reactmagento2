<?php
/**
 * Shared mock classes for tests
 * Prevents duplicate class declarations when running all tests
 */

if (!class_exists('MockScopeConfig')) {
    class MockScopeConfig implements \Magento\Framework\App\Config\ScopeConfigInterface
    {
        private $values = [];
        
        public function __construct($values = [])
        {
            $this->values = $values;
        }
        
        public function getValue($path, $scopeType = \Magento\Store\Model\ScopeInterface::SCOPE_STORE, $scopeCode = null)
        {
            return $this->values[$path] ?? null;
        }
        
        public function isSetFlag($path, $scopeType = \Magento\Store\Model\ScopeInterface::SCOPE_STORE, $scopeCode = null)
        {
            return (bool) $this->getValue($path, $scopeType, $scopeCode);
        }
        
        public function setValue($path, $value)
        {
            $this->values[$path] = $value;
        }
    }
}

// Mock classes that implement actual Magento interfaces
class MockPageConfig extends \Magento\Framework\View\Page\Config
{
    public function __construct()
    {
        // Skip parent constructor
    }
}

class MockAssetMergeService extends \Magento\Framework\View\Asset\MergeService
{
    public function __construct()
    {
        // Skip parent constructor
    }
}

class MockUrlBuilder implements \Magento\Framework\UrlInterface
{
    public function getUseSession()
    {
        return true;
    }
    
    public function getBaseUrl($params = [])
    {
        return 'http://localhost/';
    }
    
    public function getCurrentUrl()
    {
        return 'http://localhost/test';
    }
    
    public function getRouteUrl($routePath = null, $routeParams = null)
    {
        return '/test-route';
    }
    
    public function addSessionParam()
    {
        return $this;
    }
    
    public function addQueryParams(array $data)
    {
        return $this;
    }
    
    public function setQueryParam($key, $data)
    {
        return $this;
    }
    
    public function getUrl($routePath = null, $routeParams = null)
    {
        return '/test-url';
    }
    
    public function escape($value)
    {
        return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
    }
    
    public function getDirectUrl($url, $params = [])
    {
        return $url;
    }
    
    public function sessionUrlVar($html)
    {
        return $html;
    }
    
    public function isOwnOriginUrl()
    {
        return true;
    }
    
    public function getRedirectUrl($url)
    {
        return $url;
    }
    
    public function setScope($params)
    {
        return $this;
    }
}

class MockEscaper extends \Magento\Framework\Escaper
{
    public function __construct()
    {
        // Skip parent constructor
    }
}

class MockStringUtils extends \Magento\Framework\Stdlib\StringUtils
{
    public function __construct()
    {
        // Skip parent constructor
    }
}

// MockScopeConfig is loaded from Unit/Mocks.php

class MockState extends \Magento\Framework\App\State
{
    public function __construct()
    {
        // Skip parent constructor
    }
    
    public function getAreaCode()
    {
        return 'frontend';
    }
    
    public function setAreaCode($code)
    {
        return $this;
    }
    
    public function isAreaCodeEmulated()
    {
        return false;
    }
    
    public function emulateAreaCode($areaCode, $callback, $params = [])
    {
        return call_user_func_array($callback, $params);
    }
}

class MockStoreManager implements \Magento\Store\Model\StoreManagerInterface
{
    public function getStore($storeId = null)
    {
        return new class implements \Magento\Store\Api\Data\StoreInterface {
            public function getId() { return 1; }
            public function getCode() { return 'default'; }
            public function getName() { return 'Default Store'; }
            public function getWebsiteId() { return 1; }
            public function getStoreGroupId() { return 1; }
            public function getIsActive() { return true; }
            public function getSortOrder() { return 0; }
            // Required setters
            public function setId($id) { return $this; }
            public function setCode($code) { return $this; }
            public function setName($name) { return $this; }
            public function setWebsiteId($websiteId) { return $this; }
            public function setStoreGroupId($storeGroupId) { return $this; }
            public function setIsActive($isActive) { return $this; }
            public function setSortOrder($sortOrder) { return $this; }
            // Extension attributes
            public function getExtensionAttributes() { return null; }
            public function setExtensionAttributes(\Magento\Store\Api\Data\StoreExtensionInterface $extensionAttributes) { return $this; }
        };
    }
    
    public function getStores($withDefault = false, $codeKey = false)
    {
        return [];
    }
    
    public function getWebsites($withDefault = false, $codeKey = false)
    {
        return [];
    }
    
    public function getWebsite($websiteId = null)
    {
        return null;
    }
    
    public function getGroups($withDefault = false)
    {
        return [];
    }
    
    public function getGroup($groupId = null)
    {
        return null;
    }
    
    public function getDefaultStoreView()
    {
        return $this->getStore();
    }
    
    public function setIsSingleStoreModeAllowed($value)
    {
        return $this;
    }
    
    public function hasSingleStore()
    {
        return false;
    }
    
    public function isSingleStoreMode()
    {
        return false;
    }
    
    public function getCurrentStore()
    {
        return $this->getStore();
    }
    
    public function setCurrentStore($store)
    {
        return $this;
    }
    
    public function reinitStores()
    {
        return $this;
    }
}

class MockTemplate extends \React\React\Template
{
    public function __construct($config = null)
    {
        // Create minimal mocks for parent constructor
        $mockContext = new class extends \Magento\Framework\View\Element\Template\Context {
            public function __construct() {
                // Skip parent constructor
            }
        };
        
        $mockObjectManager = new class implements \Magento\Framework\ObjectManagerInterface {
            public function get($type) { return null; }
            public function create($type, array $arguments = []) { return new $type(...$arguments); }
            public function configure(array $configuration) { return $this; }
            public function setSharedInstance(\Magento\Framework\ObjectManagerInterface $objectManager) {}
            public function getSharedInstance($type, $arguments = []) { return null; }
            public function reset() {}
        };
        
        $mockRegistry = new class extends \Magento\Framework\Registry {
            public function __construct() {
                // Skip parent constructor
            }
        };
        
        $mockConfig = $config ?? new MockScopeConfig();
        
        // Call parent constructor with mocks
        parent::__construct($mockContext, $mockObjectManager, $mockRegistry, $mockConfig, []);
    }
    
    // Don't override removeAdobeJSJunk() and removeAdobeCSSJunk() - use parent implementation
    // This allows us to test the actual GET parameter override logic
}

class MockLogger implements \Psr\Log\LoggerInterface
{
    public $logs = [];
    
    public function emergency(\Stringable|string $message, array $context = []): void {}
    public function alert(\Stringable|string $message, array $context = []): void {}
    public function critical(\Stringable|string $message, array $context = []): void {}
    public function error(\Stringable|string $message, array $context = []): void
    {
        $this->logs[] = ['level' => 'error', 'message' => (string)$message];
    }
    public function warning(\Stringable|string $message, array $context = []): void {}
    public function notice(\Stringable|string $message, array $context = []): void {}
    public function info(\Stringable|string $message, array $context = []): void
    {
        $this->logs[] = ['level' => 'info', 'message' => (string)$message];
    }
    public function debug(\Stringable|string $message, array $context = []): void {}
    public function log($level, \Stringable|string $message, array $context = []): void
    {
        $this->logs[] = ['level' => $level, 'message' => (string)$message];
    }
}

<?php
/**
 * HYBRID BOOTSTRAP: Load Magento classes WITHOUT PHPUnit conflict
 * 
 * Strategy:
 * 1. Load Pest's autoloader FIRST (with its PHPUnit 10+)
 * 2. Manually register Magento's autoloader BUT exclude PHPUnit classes
 * 3. Both can coexist - Pest's PHPUnit runs tests, Magento classes are available
 */

echo "\n========== HYBRID BOOTSTRAP: PEST + MAGENTO ==========\n";

// Set PEST environment variable to prevent die() calls in tested code
$_ENV['PEST'] = true;
echo "PEST mode enabled: die() calls will return values instead\n";

// Define BP constant: MAGENTO_ROOT, or the first folder above the module that has app/etc/di.xml
if (!defined('BP')) {
    $magentoRoot = rtrim((string)getenv('MAGENTO_ROOT'), '/');
    for ($folder = dirname(__DIR__); !$magentoRoot && $folder !== dirname($folder); $folder = dirname($folder)) {
        if (is_file($folder . '/app/etc/di.xml')) {
            $magentoRoot = $folder;
        }
    }
    if (!is_file($magentoRoot . '/app/etc/di.xml')) {
        fwrite(STDERR, "Magento is not found. Set MAGENTO_ROOT to its folder.\n");
        exit(1);
    }
    define('BP', $magentoRoot);
    echo "BP defined as: " . BP . "\n";
} else {
    echo "BP already defined: " . BP . "\n";
}

// STEP 1: Load Pest's autoloader FIRST (includes PHPUnit 10+)
echo "Loading Pest dependencies (with PHPUnit 10+)...\n";
require_once __DIR__ . '/vendor/autoload.php';
echo "Pest's PHPUnit loaded\n";

// STEP 2: Register custom autoloader for Magento classes (SKIP Magento's vendor/autoload.php!)
// We don't load Magento's vendor/autoload.php because it would override Pest's PHPUnit
echo "Registering custom Magento class autoloader (PHPUnit excluded)...\n";

// STEP 3: Custom autoloader for Magento classes only
spl_autoload_register(function ($class) {
    // SKIP PHPUnit classes - use Pest's version
    if (strpos($class, 'PHPUnit\\') === 0) {
        return false;
    }
    
    // SKIP SebastianBergmann classes (PHPUnit dependencies) - use Pest's version
    if (strpos($class, 'SebastianBergmann\\') === 0) {
        return false;
    }
    
    // SKIP other PHPUnit-related classes
    $excludedNamespaces = [
        'phar-io\\',
        'phpunit\\',
        'myclabs\\deepcopy\\',
        'doctrine\\instantiator\\',
        'phpdocumentor\\reflection-',
        'webmozart\\assert\\',
    ];
    
    foreach ($excludedNamespaces as $namespace) {
        if (stripos($class, $namespace) === 0) {
            return false; // Use Pest's version
        }
    }
    
    // Load any custom module from app/code (generic, no hardcoded vendors)
    // Try: app/code/Vendor/Module/... from namespace Vendor\Module\...
    $file = BP . '/app/code/' . str_replace('\\', '/', $class) . '.php';
    if (file_exists($file)) {
        require_once $file;
        return true;
    }
    
    // Load Magento framework classes
    if (strpos($class, 'Magento\\') === 0) {
        // A Git checkout of Magento keeps the framework in lib/internal
        $file = BP . '/lib/internal/' . str_replace('\\', '/', $class) . '.php';
        if (file_exists($file)) {
            require_once $file;
            return true;
        }

        // Try generated code first
        $file = BP . '/generated/code/' . str_replace('\\', '/', $class) . '.php';
        if (file_exists($file)) {
            require_once $file;
            return true;
        }
        
        // Try app/code for custom Magento framework extensions
        $file = BP . '/app/code/' . str_replace('\\', '/', $class) . '.php';
        if (file_exists($file)) {
            require_once $file;
            return true;
        }
        
        // Try vendor/magento - convert CamelCase to module-name format
        // Example: Magento\Store\Model\ScopeInterface -> vendor/magento/module-store/Model/ScopeInterface.php
        $parts = explode('\\', $class);
        if (count($parts) >= 2) {
            // Convert second part to module name: Store -> module-store
            $moduleName = 'module-' . strtolower(preg_replace('/([a-z])([A-Z])/', '$1-$2', $parts[1]));
            $subPath = implode('/', array_slice($parts, 2));
            $file = BP . '/vendor/magento/' . $moduleName . '/' . $subPath . '.php';
            if (!file_exists($file) && strpos(BP, '/vendor/genaker') !== false) {
                // Try going up 2 levels from BP to react-luma root
                $file = dirname(BP, 2) . '/vendor/magento/' . $moduleName . '/' . $subPath . '.php';
            }
            if (file_exists($file)) {
                require_once $file;
                return true;
            }
            
            // Also try framework path: Magento\Framework\... -> vendor/magento/framework/...
            if ($parts[1] === 'Framework') {
                $subPath = implode('/', array_slice($parts, 2));
                // BP might be vendor/genaker, so try going up to react-luma root
                $file = BP . '/vendor/magento/framework/' . $subPath . '.php';
                if (!file_exists($file) && strpos(BP, '/vendor/genaker') !== false) {
                    // Try going up 2 levels from BP to react-luma root
                    $file = dirname(BP, 2) . '/vendor/magento/framework/' . $subPath . '.php';
                }
                if (file_exists($file)) {
                    require_once $file;
                    return true;
                }
            }
        }
    }
    
    // Load PSR interfaces (needed for LoggerInterface, etc.)
    if (strpos($class, 'Psr\\') === 0) {
        $file = BP . '/vendor/' . strtolower(str_replace('\\', '/', $class)) . '.php';
        if (file_exists($file)) {
            require_once $file;
            return true;
        }
    }
    
    return false;
}, true, false); // Prepend = true, throw = false (don't throw on failure)

echo "✓ Magento class autoloader registered (PHPUnit excluded)\n";

// STEP 4: Verify our class is available (skip if class doesn't exist to avoid autoload errors)
$classExists = @class_exists('React\React\ReactInjectPlugin', false);
if ($classExists) {
    echo "ReactInjectPlugin class exists: YES\n";
}

// Check PHPUnit version
$reflection = new ReflectionClass('PHPUnit\Framework\TestCase');
$phpunitFile = $reflection->getFileName();
echo "PHPUnit loaded from: " . (strpos($phpunitFile, 'reactmagento2/vendor') !== false ? 'PEST' : 'MAGENTO') . "\n";
echo "PHPUnit file: " . $phpunitFile . "\n";

echo "========== BOOTSTRAP COMPLETE ==========\n\n";

// Mock ObjectManager for tests (set before any class uses ObjectManager::getInstance())
if (class_exists('Magento\Framework\App\ObjectManager')) {
    // Create a mock ObjectManager that returns mock objects
    $mockObjectManager = new class implements \Magento\Framework\ObjectManagerInterface {
        public function get($type) {
            // Return mock Request when requested (without extending real class to avoid dependencies)
            if ($type === \Magento\Framework\App\Request\Http::class) {
                return new class {
                    public function getFullActionName($delimiter = '_') {
                        return $GLOBALS['reactTestAction'] ?? 'catalog_product_view';
                    }
                };
            }
            if ($type === \Magento\Framework\App\Config\ScopeConfigInterface::class) {
                return new MockScopeConfig();
            }
            return null;
        }
        
        public function create($type, array $arguments = []) {
            try {
                return new $type(...$arguments);
            } catch (\Exception $e) {
                return null;
            }
        }
        
        public function configure(array $configuration) {
            return $this;
        }
        
        public function setSharedInstance(\Magento\Framework\ObjectManagerInterface $objectManager) {}
        
        public function getSharedInstance($type, $arguments = []) {
            return null;
        }
        
        public function reset() {}
    };
    
    // Use reflection to set the private static property
    try {
        $reflection = new ReflectionClass('Magento\Framework\App\ObjectManager');
        $property = $reflection->getProperty('_instance');
        $property->setAccessible(true);
        $property->setValue(null, $mockObjectManager);
        echo "Mock ObjectManager initialized\n";
    } catch (\Exception $e) {
        echo "WARNING: Could not set mock ObjectManager: " . $e->getMessage() . "\n";
    }
}

// Load shared mock classes
require_once __DIR__ . '/Unit/Mocks.php';

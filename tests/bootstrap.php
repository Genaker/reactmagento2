<?php
/**
 * Unit tests with the classes of Magento but with the PHPUnit of Pest.
 *
 * MAGENTO_ROOT is the folder of Magento, a Git checkout or an installed shop; no database is needed.
 * Without it the first folder above the module that has app/etc/di.xml is taken.
 */
$_ENV['PEST'] = true;

$magento = rtrim((string)getenv('MAGENTO_ROOT'), '/');
for ($folder = dirname(__DIR__); !$magento && $folder !== dirname($folder); $folder = dirname($folder)) {
    if (is_file($folder . '/app/etc/di.xml')) {
        $magento = $folder;
    }
}
if (!is_file($magento . '/app/etc/di.xml')) {
    fwrite(STDERR, "Magento is not found. Set MAGENTO_ROOT to its folder.\n");
    exit(1);
}

// The tests write and delete CSS files, so BP is an empty folder and never the shop
define('BP', sys_get_temp_dir() . '/react-luma-' . getmypid());
mkdir(BP . '/pub/static', 0777, true);
register_shutdown_function(function () {
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(BP, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($files as $file) {
        $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
    rmdir(BP);
});

require_once __DIR__ . '/vendor/autoload.php';

// Not the autoloader of Magento, because it would bring its own PHPUnit
spl_autoload_register(function (string $class) use ($magento): void {
    $path = str_replace('\\', '/', $class) . '.php';
    $files = [];
    if (str_starts_with($class, 'React\\React\\')) {
        $files[] = dirname(__DIR__) . '/' . substr($path, strlen('React/React/'));
    } elseif (str_starts_with($class, 'Magento\\Framework\\')) {
        $files[] = "$magento/lib/internal/$path";
        $files[] = "$magento/vendor/magento/framework/" . substr($path, strlen('Magento/Framework/'));
    } elseif (str_starts_with($class, 'Magento\\')) {
        [, $module, $rest] = explode('/', $path, 3) + [2 => ''];
        $files[] = "$magento/app/code/$path";
        $files[] = "$magento/vendor/magento/module-" . strtolower(preg_replace('/([a-z])([A-Z])/', '$1-$2', $module)) . "/$rest";
    } elseif (str_starts_with($class, 'Psr\\Log\\')) {
        $files[] = "$magento/vendor/psr/log/src/" . substr($path, strlen('Psr/Log/'));
        $files[] = "$magento/vendor/$path";
    } elseif (str_starts_with($class, 'Laminas\\')) {
        // Laminas\Http\... is in laminas/laminas-http/src
        [, $package, $rest] = explode('/', $path, 3) + [2 => ''];
        $files[] = "$magento/vendor/laminas/laminas-" . strtolower($package) . "/src/$rest";
    }
    foreach ($files as $file) {
        if (is_file($file)) {
            require_once $file;
            return;
        }
    }
}, true, true);

require_once __DIR__ . '/Unit/Mocks.php';

// Some classes of the module still ask the object manager
$objectManager = new class implements \Magento\Framework\ObjectManagerInterface {
    public function get($type)
    {
        return match ($type) {
            \Magento\Framework\App\Request\Http::class => new class {
                public function getFullActionName($delimiter = '_')
                {
                    return $GLOBALS['reactTestAction'] ?? 'catalog_product_view';
                }
            },
            \Magento\Framework\App\Config\ScopeConfigInterface::class => new MockScopeConfig(),
            default => null,
        };
    }

    public function create($type, array $arguments = [])
    {
        return new $type(...$arguments);
    }

    public function configure(array $configuration)
    {
        return $this;
    }
};
(new ReflectionProperty(\Magento\Framework\App\ObjectManager::class, '_instance'))->setValue(null, $objectManager);

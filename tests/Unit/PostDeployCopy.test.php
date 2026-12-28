<?php
/**
 * After the deployment the files of the module are in pub/static of the shop.
 */

use React\React\Plugin\PostDeployCopy;

afterEach(function () {
    // the other tests expect an empty pub/static
    $files = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator(BP . '/pub/static', FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($files as $file) {
        $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
});

test('our Knockout replaces the one of every theme, minified where the shop has a minified one', function () {
    $static = BP . '/pub/static';
    $themes = ['Magento/luma/en_US' => 'knockout.js', 'Vendor/theme/de_DE' => 'knockout.min.js'];
    foreach ($themes as $theme => $file) {
        mkdir("$static/frontend/$theme/knockoutjs", 0777, true);
        file_put_contents("$static/frontend/$theme/knockoutjs/$file", 'the one of Magento');
    }
    mkdir("$static/frontend/Vendor/no-knockout/en_US", 0777, true);

    $filesystem = $this->createMock(\Magento\Framework\Filesystem::class);
    $filesystem->method('getDirectoryWrite')->willReturn($this->createMock(\Magento\Framework\Filesystem\Directory\WriteInterface::class));
    (new PostDeployCopy($filesystem, new MockLogger()))
        ->afterDeploy($this->createMock(\Magento\Deploy\Service\DeployStaticContent::class), null, []);

    foreach ($themes as $theme => $file) {
        expect(file_get_contents("$static/frontend/$theme/knockoutjs/$file"))->toContain('bindingTimeBudget');
    }
    expect(is_file("$static/frontend/Vendor/theme/de_DE/knockoutjs/knockout.js"))->toBeFalse()
        ->and(is_dir("$static/frontend/Vendor/no-knockout/en_US/knockoutjs"))->toBeFalse()
        ->and(is_file("$static/home-styles-m.min.css"))->toBeTrue();
});

test('the replaced Knockout gets its new integrity hash, or the checkout page refuses it', function () {
    $static = BP . '/pub/static';
    mkdir("$static/frontend/Magento/luma/en_US/knockoutjs", 0777, true);
    file_put_contents("$static/frontend/Magento/luma/en_US/knockoutjs/knockout.js", 'the one of Magento');
    $filesystem = $this->createMock(\Magento\Framework\Filesystem::class);
    $filesystem->method('getDirectoryWrite')->willReturn($this->createMock(\Magento\Framework\Filesystem\Directory\WriteInterface::class));
    $plugin = new class ($filesystem, new MockLogger()) extends PostDeployCopy {
        public array $saved = [];

        protected function saveIntegrity(string $path, string $hash): void
        {
            $this->saved[$path] = $hash;
        }
    };

    $plugin->afterDeploy($this->createMock(\Magento\Deploy\Service\DeployStaticContent::class), null, []);

    $file = 'frontend/Magento/luma/en_US/knockoutjs/knockout.js';
    // The module also brings a minified copy for Luma, each replaced file gets the hash of its own content
    expect(array_keys($plugin->saved))->toBe([$file, 'frontend/Magento/luma/en_US/knockoutjs/knockout.min.js']);
    foreach ($plugin->saved as $path => $hash) {
        expect($hash)->toBe('sha256-' . base64_encode(hash('sha256', file_get_contents("$static/$path"), true)));
    }
    expect(file_get_contents("$static/$file"))->toContain('bindingTimeBudget');
});

/** The storages of the hashes that Magento has, each knows its own files */
function integrityContexts(array $known): array
{
    $pool = new class ($known) {
        public function __construct(private array $known)
        {
        }

        public function get(string $context): object
        {
            return new class ($context, $this->known[$context] ?? []) {
                public function __construct(public string $context, private array $paths)
                {
                }

                public function getByPath(string $path)
                {
                    return in_array($path, $this->paths, true) ? new stdClass() : null;
                }
            };
        }
    };
    $filesystem = test()->createMock(\Magento\Framework\Filesystem::class);
    $filesystem->method('getDirectoryWrite')->willReturn(test()->createMock(\Magento\Framework\Filesystem\Directory\WriteInterface::class));
    $plugin = new class ($filesystem, new MockLogger()) extends PostDeployCopy {
        public function storages(object $pool, string $path): array
        {
            return $this->integrityStorages($pool, $path);
        }
    };

    return array_column($plugin->storages($pool, 'frontend/Magento/luma/en_US/knockoutjs/knockout.js'), 'context');
}

test('the hash is written where this version of Magento keeps it', function () {
    $file = 'frontend/Magento/luma/en_US/knockoutjs/knockout.js';

    expect(integrityContexts(['frontend' => [$file]]))->toBe(['frontend'])
        ->and(integrityContexts(['frontend/Magento/luma/en_US' => [$file]]))->toBe(['frontend/Magento/luma/en_US'])
        ->and(integrityContexts([]))->toBe(['frontend/Magento/luma/en_US']);
});

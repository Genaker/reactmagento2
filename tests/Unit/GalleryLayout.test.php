<?php

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Filesystem\DirectoryList;
use React\React\FotoramaSupport;
use React\React\Observer\GalleryLayout;
use React\React\Settings;

afterEach(function () {
    unset($_GET['gallery']);
});

/** A cache that keeps what it is given, and counts the reads of the file through its saves */
function memoryCache(): CacheInterface
{
    return new class implements CacheInterface {
        public array $saved = [];

        public function getFrontend()
        {
            return null;
        }

        public function load($identifier)
        {
            return $this->saved[$identifier] ?? false;
        }

        public function save($data, $identifier, $tags = [], $lifeTime = null)
        {
            $this->saved[$identifier] = $data;

            return true;
        }

        public function remove($identifier)
        {
            unset($this->saved[$identifier]);

            return true;
        }

        public function clean($tags = [])
        {
            $this->saved = [];

            return true;
        }
    };
}

/** A Magento root whose Fotorama has the given code */
function shopWithFotorama(?string $code): string
{
    $root = sys_get_temp_dir() . '/react-fotorama-' . uniqid();
    mkdir($root . '/lib/web/fotorama', 0777, true);
    if ($code !== null) {
        file_put_contents($root . '/lib/web/fotorama/fotorama.js', $code);
    }

    return $root;
}

/** The layout handles that a page gets */
function galleryHandles(string $page, array $config, string $fotorama): array
{
    $update = new class {
        public array $handles = [];

        public function addHandle($handle)
        {
            $this->handles[] = $handle;
        }
    };
    $layout = new class ($update) {
        public function __construct(private object $update)
        {
        }

        public function getUpdate()
        {
            return $this->update;
        }
    };
    $support = new FotoramaSupport(memoryCache(), new DirectoryList(shopWithFotorama($fotorama)));
    (new GalleryLayout(new Settings(new MockScopeConfig($config)), $support))->execute(
        new \Magento\Framework\Event\Observer(['full_action_name' => $page, 'layout' => $layout])
    );

    return $update->handles;
}

test('Fotorama is asked once for what it can do', function () {
    $cache = memoryCache();
    $root = shopWithFotorama('opts = {startimg: null, startframe: null}');
    $support = new FotoramaSupport($cache, new DirectoryList($root));

    expect($support->keepsPageImage())->toBeTrue();
    file_put_contents($root . '/lib/web/fotorama/fotorama.js.other', '');
    expect($support->keepsPageImage())->toBeTrue();
    expect($cache->saved)->toHaveCount(1);
});

test('an older Fotorama and a shop without the file do not keep the image of the page', function () {
    expect((new FotoramaSupport(memoryCache(), new DirectoryList(shopWithFotorama('opts = {startindex: 0}'))))->keepsPageImage())->toBeFalse();
    expect((new FotoramaSupport(memoryCache(), new DirectoryList(shopWithFotorama(null))))->keepsPageImage())->toBeFalse();
});

test('a product page gets the HTML gallery by default', function () {
    expect(galleryHandles('catalog_product_view', [], 'startframe'))->toBe([GalleryLayout::HANDLE]);
});

test('a shop that keeps Fotorama gets the picture for phones when Fotorama keeps the image of the page', function () {
    $keepFotorama = ['react_vue_config/product/html_gallery' => '0'];

    expect(galleryHandles('catalog_product_view', $keepFotorama, 'startframe'))->toBe([GalleryLayout::FOTORAMA_HANDLE]);
    expect(galleryHandles('catalog_product_view', $keepFotorama, 'old'))->toBe([]);
});

test('other pages get no gallery', function () {
    expect(galleryHandles('catalog_category_view', [], 'startframe'))->toBe([]);
});

<?php
/**
 * Which CSS files a page gets, depending on the settings and on the optimised files that exist in pub/static.
 */

use Magento\Framework\View\Asset\GroupedCollection;
use React\React\ReactInjectPlugin;

class CssAsset implements \Magento\Framework\View\Asset\AssetInterface
{
    public function __construct(private string $url)
    {
    }

    public function getUrl()
    {
        return $this->url;
    }

    public function getContentType()
    {
        return pathinfo($this->url, PATHINFO_EXTENSION);
    }

    public function getSourceContentType()
    {
        return $this->getContentType();
    }
}

class PluginWithFiles extends ReactInjectPlugin
{
    public array $files = [];
    public $mergedInto = null;

    public function checkFile($path)
    {
        return in_array(str_replace(BP . '/pub/static/', '', $path), $this->files, true);
    }

    protected function processMerge($groupAssets, $group)
    {
        return $this->mergedInto ? new ArrayIterator([new CssAsset($this->mergedInto)]) : $groupAssets;
    }

    public function render(array $urls, string $type = 'css'): string
    {
        $group = new \Magento\Framework\View\Asset\PropertyGroup([
            GroupedCollection::PROPERTY_CONTENT_TYPE => $type,
            GroupedCollection::PROPERTY_CAN_MERGE => true,
        ]);
        foreach ($urls as $url) {
            $group->add($url, new CssAsset($url));
        }

        return $this->renderAssetHtml($group);
    }
}

/** The styles that a visitor gets: address => media. What waits for the full CSS is separate. */
function styles(string $html): array
{
    preg_match_all('/<link[^>]*>/', $html, $links);
    $styles = [];
    foreach ($links[0] as $link) {
        if (preg_match('/ href="([^"]*)"/', $link, $href)) {
            preg_match('/media="([^"]*)"/', $link, $media);
            $styles[basename($href[1])] = $media[1] ?? 'all';
        }
    }

    return $styles;
}

function cssPage(string $action, array $files, array $config = [], string $store = 'default'): PluginWithFiles
{
    $GLOBALS['reactTestAction'] = $action;
    $config = new MockScopeConfig($config + [
        'react_vue_config/junk/remove' => '0',
        'react_vue_config/css/remove' => '1',
        'react_vue_config/css/critical' => '1',
    ]);
    $dependencies = [
        new MockPageConfig(), new MockAssetMergeService(), new MockUrlBuilder(), new MockEscaper(),
        new MockStringUtils(), new MockLogger(), $config, new MockState(),
        new class($store) extends MockStoreManager {
            public function __construct(private string $code)
            {
            }

            public function getStore($storeId = null)
            {
                return new class($this->code) {
                    public function __construct(private string $code)
                    {
                    }

                    public function getCode()
                    {
                        return $this->code;
                    }

                    public function getBaseUrl()
                    {
                        return 'http://shop/static/';
                    }
                };
            }
        },
        new MockTemplate($config),
    ];
    $plugin = new PluginWithFiles(...$dependencies);
    $plugin->files = $files;

    return $plugin;
}

const THEME_CSS = [
    'http://shop/static/luma/mage/calendar.css',
    'http://shop/static/luma/css/styles-m.css',
];
const THEME_LARGE = ['http://shop/static/luma/css/styles-l.css'];

beforeEach(function () {
    unset($_GET['css-react'], $_COOKIE['css-react'], $_GET['js-junk'], $_COOKIE['js-junk']);
});
afterEach(function () {
    unset($GLOBALS['reactTestAction']);
});

test('without the optimised files the page keeps the CSS of the theme', function (string $action) {
    $plugin = cssPage($action, []);

    expect(array_keys(styles($plugin->render(THEME_CSS))))->toBe(['styles-m.css'])
        ->and($plugin->render(THEME_CSS))->toContain('luma/css/styles-m.css')
        ->and($plugin->render(THEME_LARGE))->toContain('luma/css/styles-l.css')
        ->and($plugin->render(THEME_CSS))->not->toContain('data-full-css');
})->with(['cms_index_index', 'catalog_category_view', 'catalog_product_view', 'cms_page_view', 'catalogsearch_result_index']);

test('a page gets its own optimised file', function (string $action, string $file) {
    $html = cssPage($action, ['styles-m.css', 'home-styles-m.css', 'category-styles-m.css', 'product-styles-m.css'])
        ->render(THEME_CSS);

    expect(styles($html))->toBe([$file => 'all']);
})->with([
    ['cms_index_index', 'home-styles-m.css'],
    ['catalog_category_view', 'category-styles-m.css'],
    ['catalogsearch_result_index', 'category-styles-m.css'],
    ['catalog_product_view', 'product-styles-m.css'],
    ['cms_page_view', 'styles-m.css'],
    ['customer_account_create', 'styles-m.css'],
]);

test('a page without its own file gets the general optimised one', function () {
    expect(styles(cssPage('catalog_product_view', ['styles-m.css'])->render(THEME_CSS)))->toBe(['styles-m.css' => 'all']);
});

test('the minified file is used only if it exists', function () {
    $both = cssPage('cms_index_index', ['styles-l.css', 'styles-l.min.css', 'home-styles-m.css', 'home-styles-m.min.css']);
    $plain = cssPage('cms_index_index', ['styles-l.css', 'home-styles-m.css']);
    foreach ([$both, $plain] as $plugin) {
        $template = (new ReflectionClass(ReactInjectPlugin::class))->getProperty('template');
        $template->getValue($plugin)->setData('minify', true);
    }

    expect(array_keys(styles($both->render(THEME_CSS))))->toBe(['home-styles-m.min.css'])
        ->and(array_keys(styles($both->render(THEME_LARGE))))->toBe(['styles-l.min.css'])
        ->and(array_keys(styles($plain->render(THEME_CSS))))->toBe(['home-styles-m.css'])
        ->and(array_keys(styles($plain->render(THEME_LARGE))))->toBe(['styles-l.css']);
});

test('with a critical file the rest of the CSS does not block the page', function () {
    $html = cssPage('catalog_product_view', ['product-styles-m.css', 'product-critical-m.css'])->render(THEME_CSS);

    expect(styles($html))->toBe(['product-styles-m.css' => 'print'])
        ->and($html)->toContain("this.media='all'");
});

test('another page type keeps the CSS of the theme', function () {
    $html = cssPage('checkout_cart_index', ['styles-m.css', 'styles-l.css'])->render(THEME_CSS);

    expect(array_keys(styles($html)))->toBe(['calendar.css', 'styles-m.css'])
        ->and($html)->toContain('luma/css/styles-m.css');
});

test('the optimised CSS has its own setting', function () {
    $files = ['home-styles-m.css'];
    $off = ['react_vue_config/css/remove' => '0', 'react_vue_config/junk/remove' => '1'];

    expect(cssPage('cms_index_index', $files, $off)->render(THEME_CSS))->toContain('luma/css/styles-m.css')
        ->and(styles(cssPage('cms_index_index', $files)->render(THEME_CSS)))->toBe(['home-styles-m.css' => 'all']);
});

test('a store uses its own folder if it has one', function () {
    $own = cssPage('cms_index_index', ['fr', 'fr/home-styles-m.css', 'fr/styles-l.css', 'home-styles-m.css', 'styles-l.css'], [], 'fr');
    $common = cssPage('cms_index_index', ['home-styles-m.css', 'styles-l.css'], [], 'de');

    expect($own->render(THEME_CSS))->toContain('href="http://shop/static/fr/home-styles-m.css"')
        ->and($own->render(THEME_LARGE))->toContain('href="http://shop/static/fr/styles-l.css"')
        ->and($common->render(THEME_CSS))->toContain('href="http://shop/static/home-styles-m.css"');
});

test('the replaced files of the theme stand before the optimised ones and are not loaded by themselves', function () {
    $html = cssPage('cms_index_index', ['home-styles-m.css', 'styles-l.css'])->render(THEME_CSS);

    expect($html)->toContain('data-full-css="http://shop/static/luma/css/styles-m.css" media="all"')
        ->and(strpos($html, 'data-full-css'))->toBeLessThan(strpos($html, 'home-styles-m.css'))
        ->and(array_keys(styles($html)))->toBe(['home-styles-m.css']);
});

test('merged files do not stop the page', function () {
    $render = function (string $action, array $urls, string $type) {
        $plugin = cssPage($action, ['home-styles-m.css']);
        $plugin->mergedInto = 'http://shop/static/_cache/merged/abc.' . $type;
        return $plugin->render($urls, $type);
    };

    expect(array_keys(styles($render('cms_index_index', THEME_CSS, 'css'))))->toBe(['home-styles-m.css'])
        ->and(array_keys(styles($render('checkout_cart_index', THEME_CSS, 'css'))))->toBe(['abc.css'])
        ->and($render('cms_index_index', ['http://shop/a.js', 'http://shop/b.js'], 'js'))->toContain('merged/abc.js');
});

test('the scripts of Magento are removed only from the optimised pages', function () {
    $scripts = ['http://shop/static/luma/requirejs/require.js', 'http://shop/static/luma/requirejs-config.js', 'http://shop/static/luma/own.js'];
    $on = ['react_vue_config/junk/remove' => '1'];

    expect(cssPage('cms_index_index', [], $on)->render($scripts, 'js'))->not->toContain('require')->toContain('own.js')
        ->and(cssPage('checkout_index_index', [], $on)->render($scripts, 'js'))->toContain('requirejs-config.js')
        ->and(cssPage('cms_index_index', [])->render($scripts, 'js'))->toContain('requirejs/require.js');
});

test('a word of the domain or the theme does not remove the files', function () {
    $base = 'http://calendar-gallery-vue-require.shop/static/version1/frontend/Gallery/calendar/en_US/';
    $files = ['mage/calendar.css', 'mage/gallery/gallery.css', 'css/styles-m.css', 'css/print.css', 'My_Module/css/gallery-list.css'];
    $html = cssPage('catalog_category_view', ['category-styles-m.css'])->render(array_map(fn ($file) => $base . $file, $files));
    expect(array_keys(styles($html)))->toEqualCanonicalizing(['category-styles-m.css', 'print.css', 'gallery-list.css']);

    $config = ['react_vue_config/junk/remove' => '1'];
    $html = cssPage('catalog_category_view', [], $config)->render([$base . 'requirejs/require.js', $base . 'js/theme.js'], 'js');
    expect($html)->toContain('js/theme.js')->not->toContain('requirejs/require.js');
});

test('a file of a module with the same name stays', function () {
    $base = 'http://shop/static/version1/frontend/Magento/luma/en_US/';
    $html = cssPage('catalog_category_view', ['category-styles-m.css'])
        ->render([$base . 'My_Module/css/gallery.css', $base . 'My_Module/css/styles-m.css', $base . 'mage/calendar.min.css']);

    expect($html)->toContain('href="' . $base . 'My_Module/css/gallery.css"')
        ->toContain('href="' . $base . 'My_Module/css/styles-m.css"')
        ->not->toContain('calendar');
});

test('RequireJS is removed from a shop that merges its scripts, the other pages keep the merged file', function () {
    $render = function (string $action, string $removed) {
        $plugin = cssPage($action, [], ['react_vue_config/junk/remove' => $removed]);
        $plugin->mergedInto = 'http://shop/static/_cache/merged/abc.js';
        return $plugin->render(['http://shop/requirejs/require.js', 'http://shop/own.js'], 'js');
    };

    expect($render('cms_index_index', '1'))->toContain('own.js')->not->toContain('require')->not->toContain('merged')
        ->and($render('checkout_index_index', '1'))->toContain('merged/abc.js')
        ->and($render('cms_index_index', '0'))->toContain('merged/abc.js');
});

test('files are known by their path after a compact deploy', function () {
    $module = 'http://shop/static/version1/frontend/Magento/base/default/';
    $library = 'http://shop/static/version1/base/Magento/base/default/';
    $html = cssPage('catalog_category_view', [])->render([$module . 'My_Module/css/gallery.css', $library . 'mage/gallery/gallery.css']);
    expect($html)->toContain('My_Module/css/gallery.css')->not->toContain('mage/gallery');

    $html = cssPage('catalog_category_view', [], ['react_vue_config/junk/remove' => '1', 'react_vue_config/react/enable' => '0'])
        ->render([$module . 'React_React/js/react.production.min.js', $module . 'js/own.js'], 'js');
    expect($html)->toContain('own.js')->not->toContain('react.production');
});

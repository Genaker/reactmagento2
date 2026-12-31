<?php
/**
 * What the observers and plugins do with the finished page.
 */

use React\React\DeferJS;
use React\React\Features\ImagePreload;
use React\React\FullCSS;
use React\React\RemoveMagentoInitScripts;

class PageResponse implements \Magento\Framework\App\Response\HttpInterface
{
    public array $set = [];

    public function __construct(private string $body = '')
    {
    }

    public function getBody()
    {
        return $this->body;
    }

    public function setBody($value)
    {
        $this->body = $value;
        return $this;
    }

    public function setHeader($name, $value, $replace = false)
    {
        $this->set[] = [$name, $value, $replace];
        return $this;
    }

    public function setHttpResponseCode($code) {}
    public function getHttpResponseCode() {}
    public function getHeader($name) {}
    public function clearHeader($name) {}
    public function setStatusHeader($httpCode, $version = null, $phrase = null) {}
    public function appendBody($value) {}
    public function setRedirect($url, $code = 302) {}
    public function sendResponse() {}
}

function observe($observer, string $html): string
{
    $response = new PageResponse($html);
    $event = new \Magento\Framework\Event(['response' => $response]);
    $observer->execute((new \Magento\Framework\Event\Observer())->setEvent($event));

    return $response->getBody();
}

function fullCss(string $html, $mode): string
{
    return observe(new FullCSS(new MockScopeConfig(['react_vue_config/css/full' => $mode])), $html);
}

const PAGE = '<html><head>' . '<link rel="stylesheet" data-full-css="/m.css" media="all" />' . "\n"
    . '<link rel="stylesheet" href="/home.css"></head><body>%s</body></html>';

beforeEach(function () {
    unset($_GET['full-css'], $_GET['defer-js'], $_GET['js-junk'], $_COOKIE['js-junk']);
});
afterEach(function () {
    unset($_GET['full-css'], $_GET['defer-js'], $_GET['js-junk'], $_COOKIE['js-junk']);
});

test('the full CSS is loaded on the pages of the setting', function ($mode, string $content, bool $loaded) {
    $html = fullCss(sprintf(PAGE, $content), $mode);

    expect(str_contains($html, 'data-full-css="/m.css"'))->toBe($loaded)
        ->and(str_contains($html, 'link.dataset.fullCss'))->toBe($loaded)
        ->and($html)->toContain('<link rel="stylesheet" href="/home.css">');
})->with([
    'never' => ['0', '<div data-content-type="row">', false],
    'not set' => [null, '<div data-content-type="row">', false],
    'Page Builder on its page' => ['1', '<div data-content-type="row">', true],
    'Page Builder on another page' => ['1', '<p>text</p>', false],
    'always' => ['2', '<p>text</p>', true],
]);

test('the full CSS can be switched by the address', function () {
    $_GET['full-css'] = 'true';
    expect(fullCss(sprintf(PAGE, ''), '0'))->toContain('data-full-css');
    $_GET['full-css'] = 'false';
    expect(fullCss(sprintf(PAGE, ''), '2'))->not->toContain('data-full-css');
});

test('scripts move to the end of the page in their order', function () {
    $html = '<html><head><script src="a.js"></script><script no-defer>keep()</script></head><body><p>x</p><script>b()</script></body></html>';

    expect(observe(new DeferJS(new MockScopeConfig(['react_vue_config/junk/after_paint' => '0'])), $html))->toBe(
        '<html><head><script no-defer>keep()</script></head><body><p>x</p><script src="a.js"></script><script>b()</script>' . "\n</body></html>"
    );
});

test('an answer that is not a page stays as it is', function (string $body) {
    expect(observe(new DeferJS(new MockScopeConfig()), $body))->toBe($body)
        ->and(fullCss($body, '2'))->toBe($body);
})->with(['{"html":"<script>a()</script><p>b</p>"}', '<div><script>a()</script><p>b</p></div>', '']);

test('scripts stay in their places if the setting is off or they are removed', function (array $config) {
    $html = '<html><head><script src="a.js"></script></head><body><p>x</p></body></html>';

    expect(observe(new DeferJS(new MockScopeConfig($config)), $html))->toBe($html);
})->with([[['react_vue_config/junk/defer_js' => '0']], [['react_vue_config/junk/remove' => '1']]]);

test('the init scripts are removed only when the scripts of Magento are', function () {
    $html = '<body><script type="text/x-magento-init">{"a":1}</script><script>b()</script></body>';
    $plugin = new RemoveMagentoInitScripts();

    expect($plugin->afterGetContent(new PageResponse(), $html))->toBe($html);
    $_GET['js-junk'] = 'true';
    expect($plugin->afterGetContent(new PageResponse(), $html))->toBe('<body><script>b()</script></body>');
});

test('all preloads are in one header of the response, each once', function () {
    $response = new PageResponse();
    $preload = new ImagePreload($response);
    $preload->preloadImage('/a.jpg');
    $preload->preloadImages(['/a.jpg', '', '/b.jpg'], false, 'low');
    $preload->preloadImage('data:image/png;base64,x', true);
    $preload->preloadImage('/a.jpg');

    expect(end($response->set))->toBe(['Link', '</a.jpg>; rel=preload; as=image; fetchpriority=high, '
        . '</a.jpg>; rel=preload; as=image; fetchpriority=low, </b.jpg>; rel=preload; as=image; fetchpriority=low', true]);
});

test('the cookies make a separate page in the cache', function () {
    $context = new \Magento\Framework\App\Http\Context([], [], new \Magento\Framework\Serialize\Serializer\Json());
    $plugin = new \React\React\Plugin\VaryByCookie();
    $plugin->beforeGetVaryString($context);
    expect($context->getData())->toBe([]);

    $_COOKIE['js-junk'] = 'false';
    $plugin->beforeGetVaryString($context);
    expect($context->getData())->toBe(['react_js-junk' => 'false']);
});

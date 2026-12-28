<?php
/**
 * Pest test for React\React\LoaderImage
 */
function pageWithoutLoaderImage(string $body): string
{
    $response = new class($body) {
        public function __construct(private string $body)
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
    $event = new \Magento\Framework\Event(['response' => $response]);
    (new \React\React\LoaderImage())->execute(new \Magento\Framework\Event\Observer(['event' => $event]));

    return $response->getBody();
}

test('the address of the loader becomes an image inside the page', function (string $before) {
    $html = pageWithoutLoaderImage('<body>' . $before . '</body>');

    expect($html)->not->toContain('loader-1.gif')->not->toContain('u002D1.gif')->toContain('"data:image/svg+xml,%3Csvg');
})->with([
    'an attribute' => '<img src="https://shop.test/static/images/loader-1.gif" alt="Loading...">',
    'a script' => '{"*": {"Magento_Ui/js/block-loader": "https\u003A\u002F\u002Fshop.test\u002Fimages\u002Floader\u002D1.gif"}}',
    'a Magento with a CSS loader' => '{"*": {"Magento_Ui/js/block-loader": {}}}',
]);

test('the script stays valid JSON', function () {
    $html = pageWithoutLoaderImage('<body>{"*": {"Magento_Ui/js/block-loader": "a\u002Fimages\u002Floader\u002D1.gif"}}</body>');

    expect(json_decode(strip_tags($html), true)['*']['Magento_Ui/js/block-loader'])->toStartWith('data:image/svg+xml,');
});

test('other images and answers without a page stay as they are', function (string $html) {
    expect(pageWithoutLoaderImage($html))->toBe($html);
})->with([
    'the small loader' => '<body><img src="/images/loader-2.gif"></body>',
    'an own loader' => '<body>{"Magento_Ui/js/block-loader": "/images/my.gif"}</body>',
    'data' => '{"image": "/images/loader-1.gif"}',
]);

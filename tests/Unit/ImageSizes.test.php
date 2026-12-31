<?php
/**
 * Pictures of the content get the size of their files, so the page does not jump.
 */

use React\React\ImageSizes;

function imageSizes(): ImageSizes
{
    $folder = BP . '/pub/media';
    if (!is_dir($folder . '/wysiwyg')) {
        mkdir($folder . '/wysiwyg', 0777, true);
    }
    // the smallest PNG: only the head is read
    file_put_contents($folder . '/wysiwyg/big one.png', "\x89PNG\r\n\x1a\n" . pack('N', 13) . 'IHDR' . pack('NN', 640, 480) . "\x08\x02\0\0\0");
    file_put_contents($folder . '/wysiwyg/text.png', str_repeat('no picture ', 20));

    $media = test()->createMock(\Magento\Framework\Filesystem\Directory\ReadInterface::class);
    $media->method('isFile')->willReturnCallback(fn ($path) => is_file("$folder/$path"));
    $media->method('getAbsolutePath')->willReturnCallback(fn ($path) => "$folder/$path");
    $filesystem = test()->createMock(\Magento\Framework\Filesystem::class);
    $filesystem->method('getDirectoryRead')->willReturn($media);
    $store = test()->createMock(\Magento\Store\Model\Store::class);
    $store->method('getBaseUrl')->willReturn('https://shop.test/media/');
    $stores = test()->createMock(\Magento\Store\Model\StoreManagerInterface::class);
    $stores->method('getStore')->willReturn($store);

    return new ImageSizes($filesystem, $stores);
}

test('a picture without a size gets the size of its file', function (string $before, string $after) {
    expect(imageSizes()->process($before))->toBe($after);
})->with([
    'absolute' => ['<img src="https://shop.test/media/wysiwyg/big%20one.png" alt="a" />', '<img src="https://shop.test/media/wysiwyg/big%20one.png" width="640" height="480" alt="a" />'],
    'without a protocol' => ['<img class="x" src="//shop.test/media/wysiwyg/big%20one.png?v=1">', '<img class="x" src="//shop.test/media/wysiwyg/big%20one.png?v=1" width="640" height="480">'],
]);

test('other pictures stay as they are', function (string $html) {
    expect(imageSizes()->process($html))->toBe($html);
})->with([
    'has a width' => ['<img width="10" src="https://shop.test/media/wysiwyg/big%20one.png">'],
    'has a height after the address' => ['<img src="https://shop.test/media/wysiwyg/big%20one.png" height="10">'],
    'no such file' => ['<img src="https://shop.test/media/wysiwyg/none.png">'],
    'not a picture' => ['<img src="https://shop.test/media/wysiwyg/text.png">'],
    'another site' => ['<img src="https://other.test/media/wysiwyg/big%20one.png">'],
    'in a script' => ['<script>var t = \'<img src="https://shop.test/media/wysiwyg/big%20one.png">\';</script>'],
]);

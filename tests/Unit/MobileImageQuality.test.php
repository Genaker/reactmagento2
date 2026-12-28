<?php

use React\React\Model\MobileImage;
use React\React\Plugin\MobileImageQuality;

/** The picture for phones is 400 x 400 with quality 75 here */
function mobileImageQualityPlugin(): MobileImageQuality
{
    $image = new class extends MobileImage {
        public function __construct()
        {
        }

        public function getQualityFor($type, $width, $height): ?int
        {
            return [$type, (int)$width, (int)$height] === ['image', 400, 400] ? 75 : null;
        }
    };

    return new MobileImageQuality($image);
}

/** The parameter builder itself is not asked by the plugin */
function paramsBuilder(): \Magento\Catalog\Model\Product\Image\ParamsBuilder
{
    return (new ReflectionClass(\Magento\Catalog\Model\Product\Image\ParamsBuilder::class))->newInstanceWithoutConstructor();
}

test('the picture for phones gets its own quality', function () {
    $params = mobileImageQualityPlugin()->afterBuild(
        paramsBuilder(),
        ['image_width' => 400, 'image_height' => 400, 'quality' => 80],
        ['type' => 'image', 'width' => '400', 'height' => '400']
    );

    expect($params)->toBe(['image_width' => 400, 'image_height' => 400, 'quality' => 75]);
});

test('the other images keep the quality of the shop', function () {
    $plugin = mobileImageQualityPlugin();

    expect($plugin->afterBuild(paramsBuilder(), ['quality' => 80], ['type' => 'image', 'width' => 700, 'height' => 700]))->toBe(['quality' => 80]);
    expect($plugin->afterBuild(paramsBuilder(), ['quality' => 80], ['type' => 'thumbnail', 'width' => 400, 'height' => 400]))->toBe(['quality' => 80]);
    expect($plugin->afterBuild(paramsBuilder(), ['quality' => 80], []))->toBe(['quality' => 80]);
});

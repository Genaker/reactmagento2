<?php

use Magento\Framework\Config\View;
use React\React\Model\ImageQuality;
use React\React\Model\MobileImage;
use React\React\Plugin\ApplyImageQuality;
use React\React\Plugin\ImageQualityByRole;

/** The view.xml of a theme with this quality for the picture for phones */
function themeConfig($quality): View
{
    return new class ($quality) extends View {
        public function __construct(private $quality)
        {
        }

        public function getVarValue($module, $var)
        {
            return $module === 'React_React' && $var === 'image_quality/' . MobileImage::ID ? $this->quality : false;
        }
    };
}

function imageQualityByRole(): ImageQualityByRole
{
    return new ImageQualityByRole(new ImageQuality());
}

/** The parameter builder itself is not asked by the plugin */
function paramsBuilder(): \Magento\Catalog\Model\Product\Image\ParamsBuilder
{
    return (new ReflectionClass(\Magento\Catalog\Model\Product\Image\ParamsBuilder::class))->newInstanceWithoutConstructor();
}

const PHONE_IMAGE = ['type' => 'image', 'width' => '400', 'height' => '400'];

test('the picture for phones is known by its id and gets the quality of the theme', function () {
    $attributes = imageQualityByRole()->afterGetMediaAttributes(themeConfig('75'), PHONE_IMAGE, 'Magento_Catalog', 'images', MobileImage::ID);

    expect($attributes)->toBe(PHONE_IMAGE + [ImageQuality::KEY => 75]);
    expect((new ApplyImageQuality())->afterBuild(paramsBuilder(), ['image_width' => '400', 'quality' => 80], $attributes))
        ->toBe(['image_width' => '400', 'quality' => 75]);
});

test('another image of the same size keeps the quality of the shop', function () {
    $attributes = imageQualityByRole()->afterGetMediaAttributes(themeConfig('75'), PHONE_IMAGE, 'Magento_Catalog', 'images', 'category_page_grid');

    expect($attributes)->toBe(PHONE_IMAGE);
    expect((new ApplyImageQuality())->afterBuild(paramsBuilder(), ['quality' => 80], $attributes))->toBe(['quality' => 80]);
});

test('the list of all images, which the resize command reads, carries the quality too', function () {
    $images = ['category_page_grid' => PHONE_IMAGE, MobileImage::ID => PHONE_IMAGE];
    $result = imageQualityByRole()->afterGetMediaEntities(themeConfig('60'), $images, 'Magento_Catalog', 'images');

    expect($result)->toBe(['category_page_grid' => PHONE_IMAGE, MobileImage::ID => PHONE_IMAGE + [ImageQuality::KEY => 60]]);
});

test('a theme without the var, with a wrong one, or without the image changes nothing', function () {
    $plugin = imageQualityByRole();

    expect($plugin->afterGetMediaAttributes(themeConfig(false), PHONE_IMAGE, 'Magento_Catalog', 'images', MobileImage::ID))->toBe(PHONE_IMAGE);
    expect($plugin->afterGetMediaAttributes(themeConfig('150'), PHONE_IMAGE, 'Magento_Catalog', 'images', MobileImage::ID))->toBe(PHONE_IMAGE);
    expect($plugin->afterGetMediaAttributes(themeConfig('75'), [], 'Magento_Catalog', 'images', MobileImage::ID))->toBe([]);
    expect($plugin->afterGetMediaAttributes(themeConfig('75'), PHONE_IMAGE, 'Magento_Catalog', 'videos', MobileImage::ID))->toBe(PHONE_IMAGE);
    expect($plugin->afterGetMediaEntities(themeConfig('75'), ['other' => PHONE_IMAGE], 'Magento_Catalog', 'images'))->toBe(['other' => PHONE_IMAGE]);
});

test('any image can have its own quality', function () {
    $theme = new class extends View {
        public function __construct()
        {
        }

        public function getVarValue($module, $var)
        {
            return ['image_quality/category_page_grid' => '70', 'image_quality/' . MobileImage::ID => '75'][$var] ?? false;
        }
    };
    $images = ['category_page_grid' => PHONE_IMAGE, MobileImage::ID => PHONE_IMAGE, 'cart_page_product_thumbnail' => PHONE_IMAGE];

    expect(array_map(
        fn ($image) => $image[ImageQuality::KEY] ?? null,
        imageQualityByRole()->afterGetMediaEntities($theme, $images, 'Magento_Catalog', 'images')
    ))->toBe(['category_page_grid' => 70, MobileImage::ID => 75, 'cart_page_product_thumbnail' => null]);
});

test('the quality given to the image helper names the file too', function () {
    expect((new ApplyImageQuality())->afterBuild(paramsBuilder(), ['quality' => 80], PHONE_IMAGE + ['quality' => '60']))->toBe(['quality' => 60]);
});

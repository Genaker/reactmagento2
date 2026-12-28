<?php

namespace React\React\Plugin;

use Magento\Catalog\Model\Product\Image\ParamsBuilder;
use React\React\Model\MobileImage;

/**
 * Gives the picture for phones its own JPEG quality.
 *
 * Magento has one quality for all product images. The parameters built here name the file of a resized image
 * and tell how to make it, on a page, in bin/magento catalog:images:resize and in pub/get.php alike,
 * so the address and the file always agree.
 */
class MobileImageQuality
{
    public function __construct(private MobileImage $mobileImage)
    {
    }

    public function afterBuild(ParamsBuilder $subject, array $result, array $imageArguments): array
    {
        $quality = $this->mobileImage->getQualityFor(
            $imageArguments['type'] ?? '',
            $imageArguments['width'] ?? 0,
            $imageArguments['height'] ?? 0
        );
        if ($quality !== null) {
            $result['quality'] = $quality;
        }

        return $result;
    }
}

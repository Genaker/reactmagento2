<?php

namespace React\React\Plugin;

use Magento\Catalog\Model\Product\Image\ParamsBuilder;
use React\React\Model\ImageQuality;

/**
 * Applies the JPEG quality of an image. Magento has one quality for all product images.
 *
 * The parameters built here name the file of a resized image and tell how to make it, on a page,
 * in bin/magento catalog:images:resize and in pub/get.php alike, so the address and the file always agree.
 */
class ApplyImageQuality
{
    public function afterBuild(ParamsBuilder $subject, array $result, array $imageArguments): array
    {
        // 'quality' comes from the image helper of Magento, which makes the file with it
        // but would name the file by the quality of the shop
        $quality = (int)($imageArguments[ImageQuality::KEY] ?? $imageArguments['quality'] ?? 0);
        if ($quality > 0) {
            $result['quality'] = $quality;
        }

        return $result;
    }
}

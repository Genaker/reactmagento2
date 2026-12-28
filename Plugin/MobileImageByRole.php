<?php

namespace React\React\Plugin;

use Magento\Framework\Config\View;
use React\React\Model\MobileImage;

/**
 * Adds the JPEG quality of the picture for phones to its attributes, where etc/view.xml is read by the id of an image.
 *
 * The code that resizes images gets the attributes without the id, so this is the last place that knows
 * which image it is. The theme of the given view.xml decides the quality.
 */
class MobileImageByRole
{
    public function __construct(private MobileImage $mobileImage)
    {
    }

    public function afterGetMediaAttributes(View $subject, $result, $module, $mediaType, $mediaId)
    {
        if ($mediaId === MobileImage::ID && $this->isProductImage($module, $mediaType) && $result) {
            $result = $this->withQuality($subject, $result);
        }

        return $result;
    }

    public function afterGetMediaEntities(View $subject, $result, $module, $mediaType)
    {
        if ($this->isProductImage($module, $mediaType) && !empty($result[MobileImage::ID])) {
            $result[MobileImage::ID] = $this->withQuality($subject, $result[MobileImage::ID]);
        }

        return $result;
    }

    private function isProductImage($module, $mediaType): bool
    {
        return $module === 'Magento_Catalog' && $mediaType === 'images';
    }

    private function withQuality(View $themeConfig, array $image): array
    {
        $quality = $this->mobileImage->getQuality($themeConfig);

        return $quality === null ? $image : $image + [MobileImage::QUALITY_KEY => $quality];
    }
}

<?php

namespace React\React\Plugin;

use Magento\Framework\Config\View;
use React\React\Model\ImageQuality;

/**
 * Adds the JPEG quality of an image to its attributes, where etc/view.xml is read by the id of the image.
 *
 * The code that resizes images gets the attributes without the id, so this is the last place that knows
 * which image it is. The theme of the given view.xml decides the quality.
 */
class ImageQualityByRole
{
    public function __construct(private ImageQuality $quality)
    {
    }

    public function afterGetMediaAttributes(View $subject, $result, $module, $mediaType, $mediaId)
    {
        return $result && $this->isProductImage($module, $mediaType)
            ? $this->withQuality($subject, (string)$mediaId, $result)
            : $result;
    }

    public function afterGetMediaEntities(View $subject, $result, $module, $mediaType)
    {
        if ($this->isProductImage($module, $mediaType)) {
            foreach ($result as $imageId => $image) {
                $result[$imageId] = $this->withQuality($subject, (string)$imageId, $image);
            }
        }

        return $result;
    }

    private function isProductImage($module, $mediaType): bool
    {
        return $module === 'Magento_Catalog' && $mediaType === 'images';
    }

    private function withQuality(View $themeConfig, string $imageId, array $image): array
    {
        $quality = $this->quality->get($themeConfig, $imageId);

        return $quality === null ? $image : $image + [ImageQuality::KEY => $quality];
    }
}

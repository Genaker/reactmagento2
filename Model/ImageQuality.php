<?php

namespace React\React\Model;

use Magento\Framework\Config\View;

/**
 * JPEG quality of a product image by its id in etc/view.xml:
 * <vars module="React_React"><var name="image_quality"><var name="category_page_grid">70</var></var></vars>
 */
class ImageQuality
{
    /** Under this name the quality travels with the attributes of an image to the code that resizes it */
    public const KEY = 'react_quality';

    /**
     * The quality that a theme sets for an image, null when it sets none
     */
    public function get(View $themeConfig, string $imageId): ?int
    {
        $quality = (int)$themeConfig->getVarValue('React_React', 'image_quality/' . $imageId);

        return $quality > 0 && $quality <= 100 ? $quality : null;
    }
}

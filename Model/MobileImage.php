<?php

namespace React\React\Model;

use Magento\Framework\Config\View;
use Magento\Framework\View\ConfigInterface;

/**
 * The first picture of a product page for phones, as etc/view.xml describes it:
 * the image product_page_image_mobile_small and the vars of React_React
 */
class MobileImage
{
    /** The id of the image in etc/view.xml */
    public const ID = 'product_page_image_mobile_small';

    /** Under this name the JPEG quality travels with the attributes of the image to the code that resizes it */
    public const QUALITY_KEY = 'react_quality';

    public function __construct(private ConfigInterface $viewConfig)
    {
    }

    /**
     * The screens that get the picture, as a media query
     */
    public function getMedia(): string
    {
        $width = (int)$this->viewConfig->getViewConfig()->getVarValue('React_React', 'mobile_small_image_max_screen');

        return '(max-width: ' . ($width ?: 430) . 'px)';
    }

    /**
     * JPEG quality that a theme sets for the picture, null when it sets none
     */
    public function getQuality(View $themeConfig): ?int
    {
        $quality = (int)$themeConfig->getVarValue('React_React', 'mobile_small_image_quality');

        return $quality > 0 && $quality <= 100 ? $quality : null;
    }
}

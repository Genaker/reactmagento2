<?php

namespace React\React\Plugin;

use Magento\Catalog\Helper\Image;
use Magento\Framework\View\ConfigInterface;
use React\React\Model\ImageQuality;

/**
 * The image helper of Magento copies only the attributes it knows, so it gets the quality of the image here
 */
class ImageHelperQuality
{
    public function __construct(private ConfigInterface $viewConfig, private ImageQuality $quality)
    {
    }

    public function afterInit(Image $subject, $result, $product, $imageId)
    {
        $quality = $this->quality->get($this->viewConfig->getViewConfig(), (string)$imageId);
        if ($quality !== null) {
            $subject->setQuality($quality);
        }

        return $result;
    }
}

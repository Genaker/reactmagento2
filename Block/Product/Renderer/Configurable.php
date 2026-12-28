<?php

namespace React\React\Block\Product\Renderer;

use Magento\Swatches\Block\Product\Renderer\Configurable as SwatchConfigurable;
use React\React\Observer\GalleryLayout;

/**
 * The options of a configurable product: the ones of the module go with the HTML gallery,
 * the ones of Magento go with Fotorama. A product opened from the cart or a wish list has Fotorama too
 */
class Configurable extends SwatchConfigurable
{
    private const TEMPLATE = 'React_React::product/view/renderer.phtml';

    /**
     * @return string
     */
    protected function getRendererTemplate()
    {
        return in_array(GalleryLayout::HANDLE, $this->getLayout()->getUpdate()->getHandles(), true)
            ? self::TEMPLATE
            : parent::getRendererTemplate();
    }

    /**
     * The options that one customer chose in the cart must not get into the cache for the others
     *
     * @return int|null
     */
    protected function getCacheLifetime()
    {
        return $this->getProduct()->hasPreconfiguredValues() ? null : parent::getCacheLifetime();
    }
}

<?php

namespace React\React\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use React\React\FotoramaSupport;
use React\React\Settings;

/**
 * A product page gets the HTML gallery of the module through its own layout handle,
 * so that a shop can keep the Fotorama gallery of Magento with one setting
 */
class GalleryLayout implements ObserverInterface
{
    public const HANDLE = 'react_html_gallery';
    public const FOTORAMA_HANDLE = 'react_fotorama_gallery';

    public function __construct(private Settings $settings, private FotoramaSupport $fotorama)
    {
    }

    public function execute(Observer $observer)
    {
        if ($observer->getData('full_action_name') !== 'catalog_product_view') {
            return;
        }
        if ($this->settings->isHtmlGallery()) {
            $observer->getData('layout')->getUpdate()->addHandle(self::HANDLE);
        } elseif ($this->fotorama->keepsPageImage()) {
            // Fotorama stays, with the smaller first picture for phones that the HTML gallery has
            $observer->getData('layout')->getUpdate()->addHandle(self::FOTORAMA_HANDLE);
        }
    }
}

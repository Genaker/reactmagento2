<?php

namespace React\React\Block\Product\View;

use Magento\Framework\Locale\FormatInterface;
use Magento\Framework\View\Element\Template;
use React\React\Settings;

/**
 * The prices of the custom options, for the page without the scripts of Magento
 */
class OptionPrices extends Template
{
    public function __construct(
        Template\Context $context,
        private Settings $settings,
        private FormatInterface $format,
        array $data = []
    ) {
        parent::__construct($context, $data);
    }

    /**
     * JSON for a script tag, empty when there is nothing to count
     */
    public function getConfig(): string
    {
        $options = $this->getLayout()->getBlock('product.info.options');
        if (!$this->settings->isMagentoJsRemoved() || !$options || !$options->getOptions()) {
            return '';
        }

        return (string)json_encode([
            'productId' => $options->getProduct()->getId(),
            'options' => json_decode($options->getJsonConfig(), true),
            'priceFormat' => $this->format->getPriceFormat(),
        ], JSON_HEX_TAG);
    }
}

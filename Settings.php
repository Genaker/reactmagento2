<?php

namespace React\React;

use Magento\Framework\App\Config\ScopeConfigInterface;

/**
 * The settings of the module. A cookie or the address can change some of them for one visitor, to compare the pages.
 */
class Settings
{
    public function __construct(private ScopeConfigInterface $config)
    {
    }

    /** The scripts of Magento are removed, the module has its own */
    public function isMagentoJsRemoved(): bool
    {
        return $this->override('js-junk', $_COOKIE) ?? $this->override('js-junk', $_GET)
            ?? $this->isSet('react_vue_config/junk/remove');
    }

    /** The main picture of a product is a part of the page, not a file */
    public function isImageInPage(): bool
    {
        return $this->isSet('react_vue_config/product/base64_image');
    }

    /**
     * The gallery of a product is the HTML one of the module, not Fotorama of Magento.
     * ?gallery=html or ?gallery=fotorama chooses for one request. Fotorama needs the scripts of Magento
     */
    public function isHtmlGallery(): bool
    {
        if ($this->isMagentoJsRemoved()) {
            return true;
        }
        $value = $this->config->getValue('react_vue_config/product/html_gallery', 'store');

        return ['html' => true, 'fotorama' => false][$_GET['gallery'] ?? ''] ?? ($value === null || (bool)$value);
    }

    private function isSet(string $path): bool
    {
        return (bool)$this->config->getValue($path, 'store');
    }

    private function override(string $name, array $values): ?bool
    {
        return ['true' => true, 'false' => false][$values[$name] ?? ''] ?? null;
    }
}

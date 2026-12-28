<?php

namespace React\React;

use Magento\Framework\App\Config\ScopeConfigInterface as Config;
use Magento\Framework\Event\ObserverInterface;

class DeferCSS implements ObserverInterface
{
    public function __construct(
        protected Config $config
    ) {
    }

    public function execute(\Magento\Framework\Event\Observer $observer)
    {
        // Check if defer CSS is enabled (config or GET parameter)
        if (!$this->shouldDeferCSS()) {
            return;
        }

        $response = $observer->getEvent()->getData('response');
        if (!$response) {
            return;
        }
        $html = $response->getBody();
        if ($html == '') {
            return;
        }
        
        $html = $this->deferCSS($html);
        $response->setBody($html);
    }

    private function shouldDeferCSS(): bool
    {
        // Check GET parameter first
        if (isset($_GET['defer-css']) && $_GET['defer-css'] === "false") {
            return false;
        }
        if (isset($_GET['defer-css']) && $_GET['defer-css'] === "true") {
            return true;
        }
        
        // Fall back to config (default to true if not set)
        $configValue = $this->config->getValue('react_vue_config/css/defer_css', 'store');
        return $configValue === null || $configValue === '' ? true : boolval($configValue);
    }

    private function deferCSS(string $html): string
    {
        // Match link tags with styles-l.css (handles both /> and > closing, with or without whitespace)
        $stylesLPattern = '@<link[^>]*href=["\'][^"\']*styles-l[^"\']*\.css[^"\']*["\'][^>]*\s*/?>@i';
        
        $scriptsToInsert = [];
        
        if (preg_match_all($stylesLPattern, $html, $allMatches, PREG_OFFSET_CAPTURE)) {
            // Process matches in reverse order to maintain correct offsets when replacing
            $matches = array_reverse($allMatches[0]);
            
            foreach ($matches as $match) {
                $stylesLTag = $match[0];
                
                // Check if stylesheet has desktop-only media query (safe to defer on mobile)
                if (!$this->hasDesktopMediaQuery($stylesLTag)) {
                    continue;
                }
                
                // Remove original link tag
                $html = str_replace($stylesLTag, '', $html);
                
                // A stylesheet whose media does not match the screen does not block the page, a phone loads it late
                $scriptsToInsert[] = $stylesLTag;
            }
        }
        
        // Insert scripts after mobile styles (styles-m.css, category-styles-m.min.css, etc.)
        // but before desktop styles
        if (!empty($scriptsToInsert) && preg_match('/<head[^>]*>/i', $html, $headMatch, PREG_OFFSET_CAPTURE)) {
            $headPos = $headMatch[0][1] + strlen($headMatch[0][0]);
            $headContent = substr($html, $headPos);
            
            // Find the last mobile stylesheet (styles-m.css or category-styles-m.min.css, etc.)
            // Pattern: link tags with styles-m or category-styles-m or product-styles-m, etc.
            $mobileStylesPattern = '@<link[^>]*href=["\'][^"\']*(?:styles-m|category-styles-m|product-styles-m|home-styles-m)[^"\']*\.css[^"\']*["\'][^>]*\s*/?>@i';
            
            $insertPosition = 0;
            if (preg_match_all($mobileStylesPattern, $headContent, $mobileMatches, PREG_OFFSET_CAPTURE)) {
                // Find the position after the last mobile stylesheet
                $lastMobileMatch = end($mobileMatches[0]);
                $insertPosition = $lastMobileMatch[1] + strlen($lastMobileMatch[0]);
            }
            
            // Insert scripts after mobile styles (or at beginning of head if no mobile styles found)
            $beforeScripts = substr($headContent, 0, $insertPosition);
            $afterScripts = substr($headContent, $insertPosition);
            
            $html = substr($html, 0, $headPos) . $beforeScripts . implode('', $scriptsToInsert) . $afterScripts;
        }
        
        return $html;
    }

    private function hasDesktopMediaQuery(string $linkTag): bool
    {
        if (preg_match('/media=["\']([^"\']+)["\']/i', $linkTag, $matches)) {
            $media = $matches[1];
            // Check if media query contains min-width (desktop-only)
            return preg_match('/min-width\s*:\s*(\d+)/i', $media) === 1;
        }
        return false;
    }
}

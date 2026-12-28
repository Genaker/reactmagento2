<?php

namespace React\React;

use Magento\Framework\App\Config\ScopeConfigInterface as Config;
use Magento\Framework\Event\ObserverInterface;

class DeferJS implements ObserverInterface
{
    public function __construct(
        protected Config $config
    ) {
    }

    public function execute(\Magento\Framework\Event\Observer $observer)
    {
        $removeAdobeJSJunk = boolval($this->config->getValue('react_vue_config/junk/remove'));
        if (isset($_GET['js-junk']) && in_array($_GET['js-junk'], ['true', 'false'], true)) {
            $removeAdobeJSJunk = $_GET['js-junk'] === 'true';
        }
        if (isset($_COOKIE['js-junk'])) {
            $removeAdobeJSJunk = $_COOKIE['js-junk'] === 'true';
        }

        $response = $observer->getEvent()->getData('response');
        if (!$response) {
            return;
        }
        $html = $response->getBody();
        // Only a whole page has a place for the scripts, an answer with data stays as it is
        if (strripos((string)$html, '</body>') === false) {
            return;
        }
        
        if ($removeAdobeJSJunk) {
            $response->setBody($html);
            return;
        }
        
        // Check if defer JS is enabled (config or GET parameter)
        $deferJS = $this->shouldDeferJS();
        if ($deferJS) {
            // Move scripts to bottom, but preserve scripts with no-defer attribute
            $conditionalJsPattern = '@(?:<script type="text/javascript"|<script)(?![^>]*no-defer)(.*)</script>@msU';
            preg_match_all($conditionalJsPattern, $html, $_matches);
            $jsHtml = implode('', $_matches[0]);
            $html = preg_replace($conditionalJsPattern, '', $html);
            $html = substr_replace($html, $jsHtml . "\n", strripos($html, '</body>'), 0);
        }
        
        $response->setBody($html);
    }

    private function shouldDeferJS(): bool
    {
        // Check GET parameter first
        if (isset($_GET['defer-js']) && $_GET['defer-js'] === "false") {
            return false;
        }
        if (isset($_GET['defer-js']) && $_GET['defer-js'] === "true") {
            return true;
        }
        
        // Fall back to config (default to true if not set)
        $configValue = $this->config->getValue('react_vue_config/junk/defer_js');
        return $configValue === null || $configValue === '' ? true : boolval($configValue);
    }

}

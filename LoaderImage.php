<?php

namespace React\React;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;

/**
 * Puts a small animated SVG into the page instead of the address of loader-1.gif.
 *
 * Magento makes the element of the loader when a page starts, so the browser downloads the image (17 KB) on every page,
 * also when no loader is shown. The SVG needs no request and no styles, so it also works with the optimised CSS.
 */
class LoaderImage implements ObserverInterface
{
    private const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none"'
        . ' stroke="#000" stroke-width="6"><circle cx="32" cy="32" r="29" stroke-opacity=".15"/>'
        . '<path d="M32 3a29 29 0 0 1 29 29" stroke-opacity=".5"><animateTransform attributeName="transform"'
        . ' type="rotate" from="0 32 32" to="360 32 32" dur="1s" repeatCount="indefinite"/></path></svg>';

    public function execute(Observer $observer)
    {
        $response = $observer->getEvent()->getData('response');
        $html = $response ? (string)$response->getBody() : '';
        // Only a whole page: an answer with data stays as it is
        if (strripos($html, '</body>') === false) {
            return;
        }
        $image = '"data:image/svg+xml,' . rawurlencode(self::SVG) . '"';
        // the address is plain in an attribute and has \u002D for the dash in a script;
        // a Magento that draws the loader with CSS gives {}, the optimised CSS has no styles for it
        $result = preg_replace(
            ['@"[^"<>\s]*/images/loader-1\.gif"@', '@"[^"<>\s]*\\\\u002Fimages\\\\u002Floader\\\\u002D1\.gif"@',
                '@(?<="Magento_Ui/js/block-loader": )\{\}@'],
            $image,
            $html
        );
        if ($result !== null && $result !== $html) {
            $response->setBody($result);
        }
    }
}

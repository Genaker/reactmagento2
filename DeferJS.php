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
        $removeAdobeJSJunk = boolval($this->config->getValue('react_vue_config/junk/remove', 'store'));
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
            if ($this->isAfterPaint()) {
                $jsHtml = $this->afterPaint($jsHtml);
            }
            $jsHtml = $this->stylesOfScripts($html) . $jsHtml;
            $html = substr_replace($html, $jsHtml . "\n", strripos($html, '</body>'), 0);
        }
        
        $response->setBody($html);
    }

    /**
     * Takes the styles that only a script needs out of the head and gives them back for the place before the scripts.
     *
     * The page before the scripts does not use the styles of Fotorama, so they must not hold its first paint.
     * The scripts wait for them: a stylesheet before a script holds the script, and the loader of the module
     * waits for every link with data-scripts-wait.
     */
    private function stylesOfScripts(string &$html): string
    {
        $pattern = '@<link\b[^>]*\shref="[^"]*/mage/gallery/gallery(?:\.min)?\.css"[^>]*>@i';
        if (!preg_match_all($pattern, $html, $links)) {
            return '';
        }
        $html = preg_replace($pattern, '', $html);

        return implode('', array_map(
            static fn (string $link) => preg_replace('@^<link\b@i', '<link data-scripts-wait', $link),
            array_unique($links[0])
        ));
    }

    /**
     * The scripts wait in a template until the first frame is painted, the files are preloaded meanwhile
     */
    private function afterPaint(string $scripts): string
    {
        preg_match_all('@<script[^>]*\ssrc="([^"]+)"@', $scripts, $files);
        $preload = '';
        foreach (array_unique($files[1]) as $file) {
            $preload .= '<link rel="preload" as="script" href="' . $file . '">';
        }
        // The loader is a file of the module: a strict Content Security Policy, as on the checkout, blocks inline code.
        // Its address is made from the address of require.js, a page from the cache has no theme to ask
        if (!preg_match('@<script[^>]*\ssrc="([^"]+/)requirejs/require(\.min)?\.js"@', $scripts, $theme)) {
            return $scripts;
        }
        // A shop that minifies its scripts has only the minified file. The compact deploy keeps the files of Magento
        // libraries under base and the ones of modules under frontend
        $path = str_replace('/base/Magento/base/default/', '/frontend/Magento/base/default/', $theme[1]);
        $loader = $path . 'React_React/js/after-paint' . ($theme[2] ?? '') . '.js';

        return $preload . '<template id="scripts-after-paint">' . $scripts . '</template>'
            . '<script async src="' . $loader . '"></script>';
    }

    /**
     * Whether the moved scripts also wait for the first frame: ?defer-js=paint or ?defer-js=bottom, then the setting
     */
    private function isAfterPaint(): bool
    {
        if (in_array($_GET['defer-js'] ?? '', ['paint', 'bottom'], true)) {
            return $_GET['defer-js'] === 'paint';
        }
        $configValue = $this->config->getValue('react_vue_config/junk/after_paint', 'store');

        return $configValue === null || $configValue === '' ? true : boolval($configValue);
    }

    private function shouldDeferJS(): bool
    {
        // Check GET parameter first
        if (isset($_GET['defer-js']) && $_GET['defer-js'] === "false") {
            return false;
        }
        if (isset($_GET['defer-js']) && in_array($_GET['defer-js'], ['true', 'paint', 'bottom'], true)) {
            return true;
        }
        
        // Fall back to config (default to true if not set)
        $configValue = $this->config->getValue('react_vue_config/junk/defer_js', 'store');
        return $configValue === null || $configValue === '' ? true : boolval($configValue);
    }

}

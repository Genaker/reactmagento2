<?php

namespace React\React;

use Magento\Framework\App\Config\ScopeConfigInterface as Config;
use Magento\Framework\Event\ObserverInterface;

/**
 * Loads the full CSS of the theme after the page, without blocking it.
 *
 * The optimised files hold only the rules that were used when they were made. Content that is changed in the admin,
 * above all by Page Builder, can need more.
 */
class FullCSS implements ObserverInterface
{
    public const NEVER = 0;
    public const PAGE_BUILDER = 1;
    public const ALWAYS = 2;

    /** Address and media of a file of the theme. There is no href, so the browser does not load it by itself. */
    public const LINK = '<link rel="stylesheet" data-full-css="%s" media="%s" />';

    private const LINK_PATTERN = '@<link rel="stylesheet" data-full-css="[^>]*>\n?@';

    private const SCRIPT = <<<'HTML'
<script>
(function () {
    function load() {
        document.querySelectorAll('link[data-full-css]').forEach(function (link) {
            if (window.matchMedia(link.media).matches) {
                link.href = link.dataset.fullCss;
            }
        });
    }
    if (document.readyState === 'complete') {
        load();
    } else {
        window.addEventListener('load', load);
    }
})();
</script>
HTML;

    public function __construct(private Config $config)
    {
    }

    public function execute(\Magento\Framework\Event\Observer $observer)
    {
        $response = $observer->getEvent()->getData('response');
        $html = $response ? (string)$response->getBody() : '';
        if (!str_contains($html, 'data-full-css=')) {
            return;
        }
        $response->setBody($this->process($html));
    }

    public function process(string $html): string
    {
        $end = strripos($html, '</body>');
        if ($end === false || !$this->isNeeded($html)) {
            return preg_replace(self::LINK_PATTERN, '', $html);
        }

        return substr_replace($html, self::SCRIPT . "\n", $end, 0);
    }

    private function isNeeded(string $html): bool
    {
        if (isset($_GET['full-css']) && in_array($_GET['full-css'], ['true', 'false'], true)) {
            return $_GET['full-css'] === 'true';
        }
        $mode = (int)$this->config->getValue('react_vue_config/css/full', 'store');

        return $mode === self::ALWAYS
            || ($mode === self::PAGE_BUILDER && str_contains($html, 'data-content-type='));
    }
}

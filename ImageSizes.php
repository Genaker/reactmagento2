<?php

namespace React\React;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\Filesystem;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\StoreManagerInterface;

/**
 * Writes the size of the picture into <img> tags that have none, above all in CMS blocks and Page Builder.
 *
 * Without a size the browser does not know how much place to keep, and the page jumps when the picture arrives.
 */
class ImageSizes implements ObserverInterface
{
    public function __construct(
        private Filesystem $filesystem,
        private StoreManagerInterface $storeManager
    ) {
    }

    public function execute(\Magento\Framework\Event\Observer $observer)
    {
        $response = $observer->getEvent()->getData('response');
        $html = $response ? (string)$response->getBody() : '';
        if (strripos($html, '</body>') === false || !str_contains($html, '<img')) {
            return;
        }
        $response->setBody($this->process($html));
    }

    public function process(string $html): string
    {
        $url = preg_replace('@^https?:@', '', $this->storeManager->getStore()->getBaseUrl(UrlInterface::URL_TYPE_MEDIA));

        // a script can hold a template of a picture, it is not touched
        return preg_replace_callback(
            '@<script\b.*?</script>(*SKIP)(*FAIL)|<img\b(?![^>]*\s(?:width|height)=)[^>]*?\ssrc="(?:https?:)?'
                . preg_quote($url, '@') . '([^"?]+)[^"]*"@is',
            function (array $found) {
                $size = $this->getSize(rawurldecode($found[1]));

                return $size ? $found[0] . sprintf(' width="%d" height="%d"', ...$size) : $found[0];
            },
            $html
        ) ?? $html;
    }

    /** @return int[]|null width and height */
    private function getSize(string $path): ?array
    {
        $media = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        try {
            // isFile() refuses a path that leaves the folder
            $size = $media->isFile($path) ? @getimagesize($media->getAbsolutePath($path)) : false;
        } catch (\Magento\Framework\Exception\LocalizedException $e) {
            return null;
        }

        return $size && $size[0] && $size[1] ? [$size[0], $size[1]] : null;
    }
}

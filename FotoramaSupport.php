<?php

namespace React\React;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Filesystem\DirectoryList;

/**
 * Tells what the Fotorama of this Magento can do
 */
class FotoramaSupport
{
    private const CACHE_KEY = 'react_fotorama_keeps_page_image_';

    public function __construct(private CacheInterface $cache, private DirectoryList $directories)
    {
    }

    /**
     * Whether Fotorama takes the image of the page as its first frame (option startframe).
     *
     * An older Fotorama makes its own image, so a smaller picture for phones on the page
     * would only be one more download there.
     */
    public function keepsPageImage(): bool
    {
        $file = $this->directories->getRoot() . '/lib/web/fotorama/fotorama.js';
        $key = self::CACHE_KEY . (int)@filemtime($file);
        $answer = $this->cache->load($key);
        if ($answer === false) {
            $answer = is_file($file) && str_contains((string)file_get_contents($file), 'startframe') ? '1' : '0';
            $this->cache->save($answer, $key, [], 86400);
        }

        return $answer === '1';
    }
}

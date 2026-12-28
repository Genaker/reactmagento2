<?php

namespace React\React\Model;

use Magento\Framework\App\Cache\Type\Config as ConfigCache;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\View\ConfigInterface;
use Magento\Theme\Model\ResourceModel\Theme\CollectionFactory as ThemeCollectionFactory;

/**
 * The first picture of a product page for phones, as etc/view.xml describes it:
 * the image product_page_image_mobile_small and the vars of React_React
 */
class MobileImage
{
    public const ID = 'product_page_image_mobile_small';

    private const CACHE_KEY = 'react_mobile_small_image_qualities';

    private ?array $qualities = null;

    public function __construct(
        private ConfigInterface $viewConfig,
        private ThemeCollectionFactory $themes,
        private CacheInterface $cache
    ) {
    }

    /**
     * JPEG quality for the theme of the page, 0 when the theme sets none
     */
    public function getQuality(): int
    {
        return (int)$this->viewConfig->getViewConfig()->getVarValue('React_React', 'mobile_small_image_quality');
    }

    /**
     * The screens that get the picture, as a media query
     */
    public function getMedia(): string
    {
        $width = (int)$this->viewConfig->getViewConfig()->getVarValue('React_React', 'mobile_small_image_max_screen');

        return '(max-width: ' . ($width ?: 430) . 'px)';
    }

    /**
     * JPEG quality for an image of this type and size, null when it is not the picture for phones.
     *
     * Asked where no page and no theme is known (bin/magento catalog:images:resize, pub/get.php),
     * so the sizes of all frontend themes are looked up, once.
     */
    public function getQualityFor($type, $width, $height): ?int
    {
        return $this->getQualities()[$type . ':' . (int)$width . 'x' . (int)$height] ?? null;
    }

    private function getQualities(): array
    {
        if ($this->qualities !== null) {
            return $this->qualities;
        }
        $cached = $this->cache->load(self::CACHE_KEY);
        if ($cached !== false) {
            return $this->qualities = (array)json_decode($cached, true);
        }
        $this->qualities = [];
        foreach ($this->themes->create()->loadRegisteredThemes() as $theme) {
            if ($theme->getArea() !== 'frontend') {
                continue;
            }
            $config = $this->viewConfig->getViewConfig(['area' => 'frontend', 'themeModel' => $theme]);
            $image = $config->getMediaAttributes('Magento_Catalog', 'images', self::ID);
            $quality = (int)$config->getVarValue('React_React', 'mobile_small_image_quality');
            if ($image && $quality > 0 && $quality <= 100) {
                $key = ($image['type'] ?? '') . ':' . (int)($image['width'] ?? 0) . 'x' . (int)($image['height'] ?? 0);
                $this->qualities[$key] = $quality;
            }
        }
        $this->cache->save(json_encode($this->qualities), self::CACHE_KEY, [ConfigCache::CACHE_TAG]);

        return $this->qualities;
    }
}

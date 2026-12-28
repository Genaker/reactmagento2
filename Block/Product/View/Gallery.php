<?php

namespace React\React\Block\Product\View;

use Magento\Catalog\Block\Product\View\Gallery as MagentoGallery;
use Magento\Framework\App\Filesystem\DirectoryList;
use React\React\Features\ImagePreload;
use React\React\Model\MobileImage;
use React\React\Settings;

class Gallery extends MagentoGallery
{
    /**
     * @var ImagePreload
     */
    protected $imagePreload;

    /**
     * @var \Magento\Catalog\Model\Product\Image\UrlBuilder|null
     */
    private $imageUrls;

    /**
     * @param \Magento\Catalog\Block\Product\Context $context
     * @param \Magento\Framework\Stdlib\ArrayUtils $arrayUtils
     * @param \Magento\Framework\Json\EncoderInterface $jsonEncoder
     * @param ImagePreload $imagePreload
     * @param Settings $settings
     * @param array $data
     * @param \Magento\Catalog\Model\Product\Gallery\ImagesConfigFactoryInterface|null $imagesConfigFactory
     * @param array $galleryImagesConfig
     * @param \Magento\Catalog\Model\Product\Image\UrlBuilder|null $urlBuilder
     */
    public function __construct(
        \Magento\Catalog\Block\Product\Context $context,
        \Magento\Framework\Stdlib\ArrayUtils $arrayUtils,
        \Magento\Framework\Json\EncoderInterface $jsonEncoder,
        ImagePreload $imagePreload,
        private Settings $settings,
        array $data = [],
        ?\Magento\Catalog\Model\Product\Gallery\ImagesConfigFactoryInterface $imagesConfigFactory = null,
        array $galleryImagesConfig = [],
        ?\Magento\Catalog\Model\Product\Image\UrlBuilder $urlBuilder = null,
        private ?MobileImage $mobileImage = null
    ) {
        $this->imagePreload = $imagePreload;
        $this->imageUrls = $urlBuilder;
        parent::__construct($context, $arrayUtils, $jsonEncoder, $data, $imagesConfigFactory, $galleryImagesConfig, $urlBuilder);
    }

    /**
     * The images in the order of the gallery: the main one is first, because it is shown before any script runs
     *
     * @return array[] thumb, img, full, caption, videoUrl
     */
    public function getSlides(): array
    {
        $images = json_decode((string)$this->getGalleryImagesJson(), true) ?: [];
        foreach ($images as $number => $image) {
            if (!empty($image['isMain'])) {
                unset($images[$number]);
                array_unshift($images, $image);
                break;
            }
        }

        return array_values($images);
    }

    /**
     * The first picture for a phone: the image product_page_image_mobile_small of etc/view.xml
     */
    public function getMobileImageUrl(): string
    {
        $file = $this->getProduct()->getImage();
        if (!$file || $file === 'no_selection') {
            return '';
        }
        // The address by the id of the image, as Magento makes the addresses of its gallery;
        // the file is made at its first request
        $urls = $this->imageUrls ?? \Magento\Framework\App\ObjectManager::getInstance()
            ->get(\Magento\Catalog\Model\Product\Image\UrlBuilder::class);
        $url = $urls->getUrl($file, MobileImage::ID);
        if ($this->settings->isImageInPage() && ($data = $this->readImage($url))) {
            return $data;
        }
        $this->preloadMobileImage($url, false, $this->getMobileImageMedia());

        return $url;
    }

    /**
     * The screens that get the first picture for a phone, as a media query
     */
    public function getMobileImageMedia(): string
    {
        return $this->getMobileImage()->getMedia();
    }

    private function getMobileImage(): MobileImage
    {
        return $this->mobileImage
            ?? $this->mobileImage = \Magento\Framework\App\ObjectManager::getInstance()->get(MobileImage::class);
    }

    public function isMagentoJsRemoved(): bool
    {
        return $this->settings->isMagentoJsRemoved();
    }

    /**
     * The styles are a part of the page: the gallery is the largest thing on the first screen and must not wait
     */
    public function getGalleryCss(): string
    {
        return trim((string)file_get_contents(dirname(__DIR__, 3) . '/view/frontend/web/css/html-gallery.css'));
    }

    /**
     * Preload mobile hero image using HTTP Link header
     *
     * @param string $imageUrl The URL of the image to preload
     * @param bool $isBase64 Whether the image is base64 encoded
     * @return void
     */
    public function preloadMobileImage($imageUrl, $isBase64 = false, $media = '(max-width: 600px)')
    {
        $this->imagePreload->preloadImage($imageUrl, $isBase64, 'high', $media);
    }

    /**
     * Check if base64 image encoding is enabled
     *
     * @return bool
     */
    public function isBase64ImageEnabled()
    {
        return $this->settings->isImageInPage();
    }

    private function readImage(string $url): string
    {
        $media = $this->_filesystem->getDirectoryRead(DirectoryList::MEDIA);
        $path = explode('/media/', (string)parse_url($url, PHP_URL_PATH), 2)[1] ?? '';
        if ($path === '' || !$media->isFile($path)) {
            return '';
        }

        return 'data:' . (mime_content_type($media->getAbsolutePath($path)) ?: 'image/jpeg')
            . ';base64,' . base64_encode($media->readFile($path));
    }
}

<?php

namespace React\React\Features;

class ImagePreload
{
    /** @var string[] */
    private $links = [];

    public function __construct(private \Magento\Framework\App\ResponseInterface $response)
    {
    }

    /**
     * Add a value of the Link header. It is set in the response and not by header(), so the page cache keeps it.
     */
    public function add(string $link): void
    {
        if ($this->response instanceof \Magento\Framework\App\Response\HttpInterface && !in_array($link, $this->links, true)) {
            $this->links[] = $link;
            $this->response->setHeader('Link', implode(', ', $this->links), true);
        }
    }

    /**
     * Preload image using HTTP Link header
     * 
     * @param string $imageUrl The URL of the image to preload
     * @param bool $isBase64 Whether the image is base64 encoded (skip preload if true)
     * @param string $fetchpriority Priority level: 'high', 'low', or 'auto' (default: 'high')
     * @param string $media For which screens, otherwise a computer loads the image of a phone too
     * @return void
     */
    public function preloadImage($imageUrl, $isBase64 = false, $fetchpriority = 'high', $media = '')
    {
        if (!$isBase64 && !empty($imageUrl)) {
            $this->add("<" . $imageUrl . ">; rel=preload; as=image; fetchpriority=" . $fetchpriority
                . ($media === '' ? '' : '; media="' . $media . '"'));
        }
    }

    /**
     * Preload multiple images using HTTP Link header
     * 
     * @param array $imageUrls Array of image URLs to preload
     * @param bool $isBase64 Whether the images are base64 encoded (skip preload if true)
     * @param string $fetchpriority Priority level: 'high', 'low', or 'auto' (default: 'high')
     * @return void
     */
    public function preloadImages(array $imageUrls, $isBase64 = false, $fetchpriority = 'high')
    {
        foreach ($imageUrls as $imageUrl) {
            $this->preloadImage($imageUrl, $isBase64, $fetchpriority);
        }
    }
}

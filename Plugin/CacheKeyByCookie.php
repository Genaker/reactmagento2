<?php

namespace React\React\Plugin;

/**
 * Makes the cookies of the module a part of the key of a cached page
 */
class CacheKeyByCookie
{
    /**
     * The cached page is also kept under the cookies themselves.
     *
     * Magento looks a page up by the X-Magento-Vary cookie of the browser and reads the context only when
     * there is none. A visitor who changes a cookie of the module still sends the old X-Magento-Vary,
     * so the page made for the new cookie was saved as the page of the old one, for every visitor.
     *
     * @param \Magento\Framework\App\PageCache\IdentifierInterface $subject
     * @param string $result
     * @return string
     */
    public function afterGetValue($subject, $result)
    {
        foreach (['js-junk', 'css-react'] as $name) {
            if (isset($_COOKIE[$name])) {
                $result .= '_' . ($_COOKIE[$name] === 'true' ? '1' : '0');
            } else {
                $result .= '_n';
            }
        }

        return $result;
    }
}

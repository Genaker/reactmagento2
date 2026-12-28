<?php

namespace React\React\Plugin;

use Magento\Framework\App\Http\Context;

/**
 * The cookies js-junk and css-react change the page, so the page cache keeps such pages separately.
 */
class VaryByCookie
{
    public function beforeGetVaryString(Context $subject)
    {
        foreach (['js-junk', 'css-react'] as $name) {
            if (isset($_COOKIE[$name])) {
                $subject->setValue('react_' . $name, $_COOKIE[$name] === 'true' ? 'true' : 'false', '');
            }
        }
    }
}

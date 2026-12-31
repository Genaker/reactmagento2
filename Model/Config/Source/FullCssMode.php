<?php

namespace React\React\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;
use React\React\FullCSS;

class FullCssMode implements OptionSourceInterface
{
    public function toOptionArray()
    {
        return [
            ['value' => FullCSS::NEVER, 'label' => __('Never')],
            ['value' => FullCSS::PAGE_BUILDER, 'label' => __('Only on pages with Page Builder content')],
            ['value' => FullCSS::ALWAYS, 'label' => __('Always')],
        ];
    }
}

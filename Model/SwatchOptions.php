<?php

namespace React\React\Model;

/**
 * The options of a configurable product in the form the templates draw them
 */
class SwatchOptions
{
    private const CLASSES = [0 => 'text', 1 => 'color', 2 => 'image'];

    /**
     * Takes the two configurations Magento makes for its own scripts: jsonConfig and jsonSwatchConfig.
     *
     * An attribute that is no swatch has isSwatch = false and all its options, a page shows it as a list.
     * updatesImage is the setting "Update Product Preview Image" of a swatch, a list always changes the image.
     */
    public function get(array $config, array $swatches, array $sizes = []): array
    {
        $attributes = [];
        foreach ($config['attributes'] ?? [] as $id => $attribute) {
            $isSwatch = !empty($swatches[$id]);
            $options = [];
            foreach ($attribute['options'] ?? [] as $option) {
                $swatch = $swatches[$id][$option['id']] ?? null;
                if ($isSwatch && !isset($swatch['type'])) {
                    continue;
                }
                $options[] = $this->option($option, $swatch ?? ['type' => 0], $sizes['swatchImage'] ?? []);
            }
            $attributes[] = [
                'id' => (string)$id,
                'code' => (string)($attribute['code'] ?? ''),
                'label' => (string)($attribute['label'] ?? ''),
                'isSwatch' => $isSwatch,
                'updatesImage' => !$isSwatch || $this->updatesImage($swatches[$id]),
                'options' => $options,
            ];
        }

        return $attributes;
    }

    /**
     * Which options each product has, only for the products that can be bought: product id => attribute id => option id.
     *
     * The index of Magento has the products that are out of stock too.
     */
    public function salableIndex(array $config): array
    {
        $salable = [];
        foreach ($config['attributes'] ?? [] as $id => $attribute) {
            foreach ($attribute['options'] ?? [] as $option) {
                $salable[$id][$option['id']] = empty($config['canDisplayShowOutOfStockStatus'])
                    ? $option['products'] ?? []
                    : $config['salable'][$id][$option['id']] ?? [];
            }
        }

        return array_filter(
            $config['index'] ?? [],
            static function (array $options, $product) use ($salable): bool {
                foreach ($salable as $id => $products) {
                    if (!in_array((string)$product, array_map('strval', $products[$options[$id] ?? ''] ?? []), true)) {
                        return false;
                    }
                }

                return true;
            },
            ARRAY_FILTER_USE_BOTH
        );
    }

    private function updatesImage(array $swatch): bool
    {
        $settings = json_decode((string)($swatch['additional_data'] ?? ''), true) ?: [];

        return (bool)($settings['update_product_preview_image'] ?? false);
    }

    private function option(array $option, array $swatch, array $size): array
    {
        $type = (int)$swatch['type'];
        $label = (string)($option['label'] ?? $swatch['label'] ?? '');
        $value = (string)($swatch['value'] ?? '');
        $style = '';
        if ($type === 1) {
            $style = 'background:' . $value . ' no-repeat center';
        } elseif ($type === 2 && $value !== '') {
            $style = sprintf(
                "background:url('%s') no-repeat center;width:%dpx;height:%dpx",
                strtr($value, ["'" => '%27', '\\' => '%5C']),
                $size['width'] ?? 30,
                $size['height'] ?? 20
            );
        }

        return [
            'id' => (string)$option['id'],
            'label' => $label,
            'type' => $type,
            'class' => self::CLASSES[$type] ?? '',
            'text' => $type === 0 ? ($value !== '' ? $value : $label) : '',
            'style' => $style,
            'productId' => (string)($option['products'][0] ?? ''),
        ];
    }
}

<?php
/**
 * Pest test for React\React\Model\SwatchOptions
 */
function swatchAttributes(array $options, array $swatches, array $sizes = []): array
{
    return (new \React\React\Model\SwatchOptions())->get(
        ['attributes' => ['93' => ['code' => 'color', 'label' => 'Color', 'options' => $options]]],
        $swatches,
        $sizes
    );
}

test('every type of a swatch is drawn', function (array $swatch, string $class, string $text, string $style) {
    $option = swatchAttributes([['id' => '5', 'label' => 'Red', 'products' => ['7', '8']]], ['93' => ['5' => $swatch]])[0]['options'][0];

    expect($option)->toMatchArray(['id' => '5', 'label' => 'Red', 'class' => $class, 'text' => $text, 'productId' => '7'])
        ->and($option['style'])->toBe($style);
})->with([
    'text' => [['type' => '0', 'value' => 'XS'], 'text', 'XS', ''],
    'text without a value' => [['type' => '0', 'value' => ''], 'text', 'Red', ''],
    'color' => [['type' => '1', 'value' => '#f00'], 'color', '', 'background:#f00 no-repeat center'],
    'image' => [['type' => '2', 'value' => "https://s.test/a'b.jpg"], 'image', '',
        "background:url('https://s.test/a%27b.jpg') no-repeat center;width:30px;height:20px"],
    'empty' => [['type' => '3'], '', '', ''],
]);

test('an attribute that is no swatch keeps all its options for a list', function () {
    $attribute = swatchAttributes([['id' => '1', 'label' => 'Wool'], ['id' => '2', 'label' => 'Silk']], [])[0];

    expect($attribute['isSwatch'])->toBeFalse()
        ->and(array_column($attribute['options'], 'text'))->toBe(['Wool', 'Silk']);
});

test('an option without a product has no product, the additional data of the attribute is no option', function () {
    $attribute = swatchAttributes(
        [['id' => '1', 'label' => 'Red', 'products' => []]],
        ['93' => ['1' => ['type' => '1', 'value' => '#f00'], 'additional_data' => '{}']],
        ['swatchImage' => ['width' => 40, 'height' => 40]]
    )[0];

    expect($attribute['options'])->toHaveCount(1)->and($attribute['options'][0]['productId'])->toBe('');
});

/** Two products, M is there but out of stock */
function stockConfig(bool $showsOutOfStock): array
{
    $options = fn (array $m) => [['id' => '1', 'products' => ['7']], ['id' => '2', 'products' => $m]];

    return [
        'canDisplayShowOutOfStockStatus' => $showsOutOfStock,
        'salable' => $showsOutOfStock ? ['93' => ['1' => ['7']]] : [],
        'attributes' => ['93' => ['options' => $options($showsOutOfStock ? ['8'] : [])]],
        'index' => ['7' => ['93' => '1'], '8' => ['93' => '2'], '9' => ['93' => null]],
    ];
}

test('a product that is out of stock can not be chosen', function (bool $showsOutOfStock) {
    expect((new \React\React\Model\SwatchOptions())->salableIndex(stockConfig($showsOutOfStock)))
        ->toBe(['7' => ['93' => '1']]);
})->with(['hidden' => [false], 'shown' => [true]]);

test('the setting of the attribute says whether it changes the image, a list always does', function () {
    $swatch = ['1' => ['type' => '1', 'value' => '#f00']];
    $updates = fn (array $swatches) => swatchAttributes([['id' => '1', 'label' => 'Red']], $swatches)[0]['updatesImage'];

    expect($updates(['93' => $swatch + ['additional_data' => '{"update_product_preview_image":"1"}']]))->toBeTrue()
        ->and($updates(['93' => $swatch + ['additional_data' => '{"update_product_preview_image":"0"}']]))->toBeFalse()
        ->and($updates(['93' => $swatch]))->toBeFalse()
        ->and($updates([]))->toBeTrue();
});

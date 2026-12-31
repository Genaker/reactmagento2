<?php
/**
 * Products that the Luma sample data do not have. Run it once in the root of the shop, a second time changes nothing:
 *
 *   php app/code/React/React/tests/Browser/fixtures.php && bin/magento indexer:reindex && bin/magento cache:flush
 */
declare(strict_types=1);

use Magento\Catalog\Api\CategoryRepositoryInterface;
use Magento\Catalog\Api\Data\ProductCustomOptionInterfaceFactory;
use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\CategoryFactory;
use Magento\Catalog\Model\ProductFactory;
use Magento\Framework\App\Area;
use Magento\Framework\App\Bootstrap;
use Magento\Framework\App\State;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Registry;
use Magento\Store\Model\StoreManagerInterface;

require getcwd() . '/app/bootstrap.php';

$objects = Bootstrap::create(BP, $_SERVER)->getObjectManager();
$objects->get(State::class)->setAreaCode(Area::AREA_ADMINHTML);
$objects->get(Registry::class)->register('isSecureArea', true);
$objects->get(StoreManagerInterface::class)->setCurrentStore(0);
$products = $objects->get(ProductRepositoryInterface::class);
$categories = $objects->get(CategoryRepositoryInterface::class);

$category = function (string $name, int $parent, bool $isActive) use ($objects, $categories): int {
    $found = $objects->create(\Magento\Catalog\Model\ResourceModel\Category\Collection::class)
        ->addAttributeToFilter('name', $name)->getFirstItem();
    if ($found->getId()) {
        return (int)$found->getId();
    }
    $new = $objects->get(CategoryFactory::class)->create();
    $new->setName($name)->setParentId($parent)->setIsActive($isActive)->setIncludeInMenu(false);
    return (int)$categories->save($new)->getId();
};
$shelf = $category('Test shelf', 2, true);
// deeper than the open one, so breadcrumbs that take the deepest category would lead to a page that does not exist
$hidden = $category('Hidden test shelf', $shelf, false);

$product = function (string $sku, string $name, array $data = [], array $options = []) use ($objects, $products, $shelf, $hidden) {
    try {
        $products->get($sku);
        echo "$sku exists\n";
        return;
    } catch (NoSuchEntityException) {
        $new = $objects->get(ProductFactory::class)->create();
    }
    $new->setData($data + [
        'sku' => $sku, 'name' => $name, 'url_key' => $sku, 'type_id' => 'simple', 'attribute_set_id' => 4, 'price' => 20,
        'weight' => 1, 'status' => 1, 'visibility' => 4, 'website_ids' => [1], 'category_ids' => [$shelf, $hidden],
        'tax_class_id' => 0, 'stock_data' => ['qty' => 1000, 'is_in_stock' => 1, 'use_config_manage_stock' => 1],
    ]);
    if ($options) {
        $factory = $objects->get(ProductCustomOptionInterfaceFactory::class);
        $new->setHasOptions(1)->setRequiredOptions((int)in_array(true, array_column($options, 'is_require'), true))->setCanSaveCustomOptions(true);
        $new->setOptions(array_map(fn ($option) => $factory->create(['data' => $option])->setProductSku($sku), $options));
    }
    $products->save($new);
    echo "$sku is made\n";
};

$value = fn (string $title, float $price, int $order) =>
    ['title' => $title, 'price' => $price, 'price_type' => 'fixed', 'sort_order' => $order];
$product('react-options', 'Product with options', [], [
    ['title' => 'Engraving', 'type' => 'drop_down', 'is_require' => true, 'sort_order' => 1,
        'values' => [$value('None', 0, 1), $value('Gold', 5, 2)]],
    ['title' => 'Text', 'type' => 'field', 'is_require' => false, 'sort_order' => 2, 'price' => 0, 'price_type' => 'fixed',
        'max_characters' => 100],
]);
$product('react-extras', 'Product with extras', ['price' => 1000], [
    ['title' => 'Extras', 'type' => 'checkbox', 'is_require' => false, 'sort_order' => 1,
        'values' => [$value('Box', 3, 1), $value('Ribbon', 4, 2)]],
    ['title' => 'Delivery', 'type' => 'radio', 'is_require' => false, 'sort_order' => 2,
        'values' => [$value('Slow', 0, 1), $value('Fast', 10.5, 2)]],
    ['title' => 'Card', 'type' => 'field', 'is_require' => false, 'sort_order' => 3, 'price' => 2, 'price_type' => 'fixed',
        'max_characters' => 100],
]);
$product('react-sold-out', 'Sold out product', ['stock_data' => ['qty' => 0, 'is_in_stock' => 0, 'use_config_manage_stock' => 1]]);
$product('react-quotes', 'Tom & "Jerry" <b>5\'</b>');

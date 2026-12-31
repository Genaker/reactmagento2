The React-Luma Module is a Faster and Free Open-Source Magento 2 Luma or another Theme Optimiser and Hyva Theme Alternative. Actually, you don’t even need to change the Theme. It works as a composer module to improve your existing theme without re-platforming to Hyva, or it can be used to improve Hyva.

React-Luma is 20% faster than any M2 front-end, including Hyva, today!

100% Vanilla.JS(no framework was used to improve performance) and default magento CSS without LESS compilation. However, it can be easily extended by any JS (ReactJS, VueJS) or CSS(Tilewind) library of your choice.

<img width="781" alt="image" src="https://github.com/user-attachments/assets/adad25f3-d394-4b00-8661-52e3165f6af7" />

## How the CSS works

Luma loads the CSS of the whole theme on every page. The module has small files with only the rules that a page uses:

| File in `pub/static` | Page |
|---|---|
| `home-styles-m.css` | Home |
| `category-styles-m.css` | Category and search |
| `product-styles-m.css` | Product |
| `styles-m.css` | All other pages |
| `styles-l.css` | The part for wide screens, all pages |

`bin/magento setup:static-content:deploy` copies them from `pub/static` of the module to `pub/static` of the shop. In
developer mode copy them once by hand:

```
cp -R vendor/genaker/react-luma/pub/static/* pub/static/
```

**A file that is not there is not used.** The page then keeps the CSS of the theme, nothing breaks. So you can use only
some of the files, or add `category-critical-m.css`, `product-critical-m.css` and `home-critical-m.css`: with a critical
file the rest of the CSS does not block the page.

If your theme or your pages differ from Luma, make the files again from your own pages: see [PURGE_README.md](PURGE_README.md).

### The full CSS after the page

Content that is changed in the admin, above all in Page Builder, can need rules that were not used when the files were
made. As a safety net the full CSS of the theme can be loaded after the page, without blocking it. It is **off by
default**, because it loads again what the page already has. Better make the small files again.

```
bin/magento config:set react_vue_config/css/full 1   # 0 never (default), 1 pages with Page Builder content, 2 always
```

Add `?full-css=true` or `?full-css=false` to an address to compare.

### Your own SCSS

`npm install && node css-compile.js` in the folder of the module (`vendor/genaker/react-luma`) compiles the `.scss` files
of `pub/static` to `.min.css`.

## Product gallery without Fotorama

The gallery comes from the server as finished HTML. Swiping and the thumbnails are CSS and work without JavaScript; a small
script adds the zoom, the keyboard, the video and the images of another colour. The main image is the largest element of
the page, so nothing delays the LCP.

### The first picture for phones

A phone gets a smaller first picture, in both galleries. It is the image `product_page_image_mobile_small`
of `etc/view.xml`, so a theme changes it in its own `etc/view.xml`:

```xml
<media>
    <images module="Magento_Catalog">
        <image id="product_page_image_mobile_small" type="image">
            <width>400</width>
            <height>400</height>
        </image>
    </images>
</media>
<vars module="React_React">
    <var name="image_quality">
        <var name="product_page_image_mobile_small">75</var>
    </var>
    <var name="mobile_small_image_max_screen">430</var>
</vars>
```

- The size has the shape of `product_page_image_medium` and is as wide as the gallery on the widest screen that gets it.
- `mobile_small_image_max_screen` is the widest screen in px that gets it; wider ones get `product_page_image_medium`.

With Fotorama (setting "HTML gallery" off) the picture is used only when the Fotorama of the shop can take the image
of the page as its first frame (option `startframe`). An older Fotorama makes its own image, and a second picture
would only be one more download there.

### JPEG quality of any product image

Magento has one JPEG quality for all product images. With this module a theme sets it for any image id
in its `etc/view.xml`:

```xml
<vars module="React_React">
    <var name="image_quality">
        <var name="category_page_grid">70</var>
        <var name="product_page_image_large">90</var>
    </var>
</vars>
```

An image without a value keeps the quality of the shop. The quality is a part of the file name, so a changed value
makes new files, and `bin/magento catalog:images:resize` and the page make the same ones.

## Pictures of CMS blocks

Pictures without `width` and `height` make the page jump when they arrive (CLS). The module writes the size of the file
into the tag.

## Options of configurable products

With the HTML gallery the module draws the options itself, `js/swatches.js` (no jQuery) does the rest: the price of the
chosen product and its quantity discounts, its images, a choice from a link (`?color=50`), options that can not be bought with the current choice, and the button. Text, color, image
and empty swatches work, an attribute that is no swatch is shown as a list. In a category a color changes the picture
and goes along to the cart or to the page of the product.

Fotorama needs the scripts of Magento, and the module removes them by default. To have Fotorama switch both settings,
with the first one alone at 1 the product page keeps the HTML gallery:

```bash
php bin/magento config:set react_vue_config/junk/remove 0
php bin/magento config:set react_vue_config/product/html_gallery 0
php bin/magento cache:flush
```

With Fotorama (`product/html_gallery` = 0 or `?gallery=fotorama`) a product page has the swatches of Magento. So does
a product that is opened from the cart or a wish list to change its options.

## Loader image

Magento downloads `images/loader-1.gif` (17 KB) on every page, although the loader is not shown: the mini cart and the
login popup make its element when the page starts. The module puts a small animated SVG into the page instead, so there
is no request for it. This works on all pages, the checkout too.

If your theme has its own `images/loader-1.gif` and you want to keep it, switch the observer off in `etc/frontend/events.xml`
of your module: `<observer name="react_loaderimage" disabled="true" />` in the event `controller_front_send_response_before`.

## Knockout in short tasks

Knockout applies all bindings of a page in one task. Our copy pauses every 30 ms (`ko.options.bindingTimeBudget`), so the
page answers in between. After an update of Magento merge its file again:

```
npm run knockout -- <magento>/lib/web/knockoutjs/knockout.js
npx terser@5 pub/static/frontend/Magento/luma/en_US/knockoutjs/knockout.js -c -m --comments '/^!/' \
    -o pub/static/frontend/Magento/luma/en_US/knockoutjs/knockout.min.js
```

`setup:static-content:deploy` puts it into every theme and language of the shop.

## Tests

| What | How |
|---|---|
| Unit | `cd tests && composer install && MAGENTO_ROOT=<magento> vendor/bin/pest` |
| Purge tool, Knockout | `npm install && MAGENTO_ROOT=<magento> npm test` |
| Browser, on a shop with the Luma sample data | `cd tests/Browser && npm install && SHOP_URL=http://shop.test/ npx playwright test` |
| PageSpeed (Lighthouse) with limits | `cd tests/PageSpeed && npm install && SHOP_URL=http://shop.test/ npm test` |

The browser tests need a few more products: run `php <module>/tests/Browser/fixtures.php` once in the root of the test shop,
then `bin/magento indexer:reindex` and `bin/magento cache:flush`.

GitHub runs all of them for every push and pull request.

# Video overview of the React-Luma

Video is here -> https://www.youtube.com/watch?v=TJPNAgDCkWk

# Have you questions about integrating ReactJS or VueJS with Magento 2 frontend? This Magento module will help you
React Magento 2 implementation. This module explains how to add and use ReactJS or any other framework micro-frontend UI Components with Magento 2 and forget about Knockout/JQuery Magento 2 UI without migration to a new theme(Works with existing theme and designs). Checkout, admin, customer account, and any other part of your store can work using legacy Magento 2 JS implementation

# No Magento CSS and Magento JS
Enable only CSS Junk settings and 
```
php bin/magento config:set dev/js/move_script_to_bottom 1
```

![React + Magento 2](https://github.com/Genaker/reactmagento2/blob/master/KnockoutMagento2React.png)

## JavaScript Optimization Configuration

To optimize JavaScript performance with existing Magento JS no JS changes needed!!, configure the following settings:

**Important:** This module uses native Magento JavaScript methods and APIs. You do not have to change your JavaScript - all optimizations work with Magento's existing JavaScript implementation out of the box. The module leverages Magento's built-in JavaScript functionality (`requirejs`, `mage/requirejs/mixins.js`, `requirejs-config.js`, etc.) only Knockout is replaced by a copy that works in short tasks.

### 1. Move JS to Bottom (Defer JS)
Enable the module's "Defer JS" feature to move JavaScript files to the bottom of the page for better performance. Scripts with `no-defer` attribute are preserved in their original position.

**Via Admin Panel:**
- Go to: Stores > Configuration > React-Luma integration > Configuration > Magento JS configuration
- Set "Defer JS (Move Scripts to Bottom)" to "Yes"
- Save config and clear cache

**Via CLI:**
```bash
php bin/magento config:set react_vue_config/junk/defer_js 1
php bin/magento cache:clean
```

**Via GET Parameter (for testing):**
- Add `?defer-js=true` to any URL to enable temporarily
- Add `?defer-js=false` to disable temporarily

**The scripts start after the first paint.** The scripts at the bottom of a page are usually loaded before the browser
paints it, so RequireJS starts first and the page and its largest picture appear later. The module keeps the moved
scripts in a `<template>`, preloads their files, and the small `React_React/js/after-paint.js` runs them in their order
right after the first frame. It does not wait for the `load` event or for a click, the page is interactive as early as
before. A script that listens for `DOMContentLoaded` or `load` is still called. On by default:

```bash
php bin/magento config:set react_vue_config/junk/after_paint 1   # 0: the scripts only move to the bottom
```

`?defer-js=paint` and `?defer-js=bottom` choose it for one request. Measured with Lighthouse (mobile) on Luma with the
sample data: product page LCP 2.9 s to 1.9 s, home page 2.1 s to 1.4 s, FCP 1.5 s to 0.9 s.

### 2. Disable JavaScript Bundling (!Important)
**Important:** Disable Magento's JavaScript bundling to prevent conflicts and ensure proper script loading order.

**Why disable bundling?**
Magento's JavaScript bundling or any other MAgento bundlings creates large combined JavaScript files that block page rendering and increase blocking time. When bundling is enabled:
- Multiple JavaScript files are combined into large bundles that must be downloaded and parsed before the page can become interactive
- This increases **Total Blocking Time (TBT)** and delays **Time to Interactive (TTI)**
- Large bundles prevent parallel script loading and caching optimization
- Scripts that could load asynchronously are forced to load synchronously in the bundle
- Individual script updates require re-downloading the entire bundle

By disabling bundling:
- Scripts can load in parallel, reducing blocking time
- Individual scripts can be cached independently
- Smaller files load faster and parse quicker
- Better browser caching - only changed scripts need to be re-downloaded
- Improved performance metrics (LCP, FCP, TBT, TTI)

**Note:** Never use Magento JavaScript bundling - it doesn't have a positive influence on Core Web Vitals and actually degrades performance metrics.

**Via CLI:**
```bash
php bin/magento config:set dev/js/enable_js_bundling 0
php bin/magento cache:clean
```

**Via Admin Panel:**
- Go to: Stores > Configuration > Advanced > Developer > JavaScript Settings
- Set "Enable JavaScript Bundling" to "No"
- Save config and clear cache

### 3. Enable JavaScript Minification
Enable JavaScript minification to reduce file sizes and improve page load times.

**Via CLI:**
```bash
php bin/magento config:set dev/js/minify_files 1
php bin/magento cache:clean
```

**Via Admin Panel:**
- Go to: Stores > Configuration > Advanced > Developer > JavaScript Settings
- Set "Minify JavaScript Files" to "Yes"
- Save config and clear cache

**Note:** In production mode, the Developer section may be hidden in the Admin Panel. Use CLI commands instead.

### Complete JavaScript Optimization Setup
Run all three commands together for optimal JavaScript performance:
```bash
php bin/magento config:set react_vue_config/junk/defer_js 1
php bin/magento config:set dev/js/enable_js_bundling 0
php bin/magento config:set dev/js/minify_files 1
php bin/magento cache:clean
```

# Updates:
- VueJS implementation 
- Magento Configuration enable React, VueJS
- Remove Magento's default JS Junk (Require, Knockout, jQuery) configuration. You will need to implement the required functionality or use Magento Open Source ReactJS Luma Theme
- CSS optimizer feature added. Add optimized CSS files to pub/static/styles-(l|m).css and replace the default Magento one 
- Magento ReactJS Luma theme released
- React-Luma module. Just install the module and optimize the theme

# Magento Blazing-Fast React Luma Theme Implementation:

<img src="https://raw.githubusercontent.com/Genaker/Luma-React-PWA-Magento-Theme/master/web/images/logo.jpeg" alt="magento react theme"/>
<br>
Repo is here: https://github.com/Genaker/Luma-React-PWA-Magento-Theme

# About the Magento 2 React implementation module 
You can add any modern library to extend the magento feature. React-Luma has basic magento features implemented using native JS without dependencie.s 
It is not a PWA or headless implementation, which is impossible to use with an existing website. Also, Single Page Application (SPA) PWA Magento 2 implementations have issues with Magento 2 API performance - too slow. This implementation is High-Performance integration with magento2 (with Magento 1 also easy to use) it uses inline JSON directly from the page. The same approach is used in Magento 2 backend and frontend checkout, color swatches by default. Also can use Ajax HTTP call to fetch data (not the best solution Magento API is slow and will increase the load on your backend server). You can also use my future project, "Microservices Magento," to fetch data.


# CSS improvements

You can also replace Magento CSS with your custom CSS files if you put them compiled into pub/static
```
$optimisedCSSFilePath = BP . '/pub/static/styles-m.css';
```

## Store specific styles

The module supports store-specific CSS files for multi-store setups. By default, optimized CSS files are located in `/pub/static/` for the default store. For other stores, CSS files should be placed in `/pub/static/{store_code}/` directory. For example:
- Default store: `/pub/static/product-styles-m.css`
- French store (`fr`): `/pub/static/fr/product-styles-m.css`
- German store (`de`): `/pub/static/de/product-styles-m.css`

The module automatically detects the current store code and loads the appropriate CSS files. If store-specific files don't exist, it falls back to the default store files. This allows you to customize styles per store while maintaining a fallback mechanism.

# VueJS support 

![Logo-Vuejs](https://user-images.githubusercontent.com/9213670/150036919-3486e016-3d37-4ffd-b4ee-a3a3bbc961e9.png)

VueJS is a progressive framework for building user interfaces. Unlike Magento 2 UI monolithic component, Vue is designed from the ground up to be incrementally adoptable. The core library is focused on the view layer only, and is easy to pick up and integrate with other libraries or existing projects. 

## JS libraries footprint: 
* ReactJS 17 - 11KB
* ReactDOM - 120KB
* Preact - 12KB
* HTML for Preact - 1KB
* RequireJS - 17KB
* VueJS - 94KB
* KnockoutJS - 67KB
* jQuery - 89Kb
* AlpineJS - 34KB

## My thougts About VUE.js PWA and Magento 2

Read this article: https://blog.vuestorefront.io/yehor-shytikov-pwa-is-a-real-revolution-not-only-in-ecommerce/

Magento 2  has a better framework optimization from a development perspective. It allows developers to use the dependency injection, plugin system (**which is considered harmful AOP software development principle** read: https://yegorshytikov.medium.com/magento-2-plug-ins-aod-architecture-are-harmful-dc23c4edb534), and XML notations for layout. I personally like the folder structure in which one directory is one module. Magento 1 was messy since one module contains several folders.

Magento 2 uses a modern Symphony approach but it still has a lot of legacy code. Even though it introduces a new way of embracing front-end development, however from a nowadays perspective it is not enough(legacy). No wonder as Magento 2 was released before Vue.js and React took the world popularity. These JS frameworks add more features for developers and - in general - provide more possibilities. 

# Install Magento ReactJS/VueJS extension via composer:
```
composer require genaker/react-luma
```
# Deploy static
```
bin/magento setup:upgrade
bin/magento setup:static-content:deploy
```
See "How the CSS works" above.

# Disable dafault Adobe's broken Magento 2 KnockoutJS UI Components from the frontend

![image](https://user-images.githubusercontent.com/9213670/154380709-8a0eaf05-266a-4aa6-9c1c-d79653dba38d.png)



# Magento 2 Admin module built with ReactJS instead of the legacy default JS:

(https://github.com/Genaker/Magento2OPcacheGUI)


# How to use WebPack with Magento 2

Install Node.JS (https://github.com/nodesource/distributions/blob/master/README.md) From the extension root (React/React) folder run:

```
npm install
npm start
```

Web Puck compiles everything automatically into React/React/view/base/web/js/index_bundle.js and deploys to pub/static without running static:deploy ssh command. LiveReload Plugin will reload Magento 2 pages automatically (not recommended solution by React Community. F5  more reliable solution). What you need just disable the Cache of your browser during development. Also, You can disable caching for single react bundle files via Nginx config.

# Easy deployment 

Usage of the web-pack sometimes is too difficult for Magento developers. I have created another way to use React with Magento without any compilation/complication.
Simply add these files to the Magento installation:
```
// React JS itself 
<script src='https://npmcdn.com/react-dom@15.3.0/dist/react-dom.min.js'></script>
// Babel to avoid compilation 
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>

//Add to the page to render React component
<div id = "magentoReactApp"> </div>

//Write you scripts using babel 
<script type="text/babel">

var App = React.createClass({
	render: function() {
		return(
			<div className="App">
	             {/*Your APP code there */}
			</div>
		);
	}
});
ReactDOM.render(
	<App />,
	document.getElementById('magentoReactApp')
);
</script>
```

# Magento 2 live reload

This project aims to solve the case where you want assets served by your Magento app server, but still want reloads triggered from web packs build pipeline.

Add a script tag to your page pointed at the livereload server

```
<script src="http://localhost:35729/livereload.js"></script>
```
For development purposes, better disable browser caching (https://www.technipages.com/google-chrome-how-to-completely-disable-cache)

Disable react bundle caching for development purposes using Nginx (not tested yet):

```
location ~ index_bundle\.js {
    add_header Cache-Control no-cache;
    expires 0;
  }
```

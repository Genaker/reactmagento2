# Making the optimised CSS

`css-purge.js` takes the CSS of the theme and keeps only the rules that your pages use. It needs Node.js 22.

```
cd vendor/genaker/react-luma
npm install
```

## 1. Save the pages

Blocks that JavaScript creates are not in the HTML of the server, so the pages are saved from a browser:

```
cd tests/Browser && npm install
SHOP_URL=https://shop.test/ node snapshots.mjs ../../content
```

Edit the list of pages in `snapshots.mjs`. Take pages with everything a visitor can see: **a product with an old price**, a
sold-out one, a bundle, a cart with products, an error message.

## 2. Make the files

```
node css-purge.js --all
```

It reads `purge.json` and writes the `.css` and `.min.css` files to `pub/static`. The CSS of the theme is taken from
`pub/static/frontend/Magento/luma/en_US/css`; for another place use `--theme <folder>`. Then run
`bin/magento setup:static-content:deploy`, or copy the files to `pub/static` of the shop.

One file without a configuration:

```
node css-purge.js --css styles.css --url https://shop.test/ --path 'pages/*.html' --output small.css
```

## purge.json

`defaults` is for all files, `files` says what to make from what.

| Setting | Meaning |
|---|---|
| `defaults.theme` | Folder with the CSS of the theme |
| `defaults.html` | Pieces of HTML that count as used although no page has them: old price, messages. **Add a block here when it lost its styles** |
| `options.safelist` | Whitelist: names that always stay. `"/^modal/"` is a regular expression |
| `options.ignore`, `options.blocklist` | Blacklist: classes that always go, `*` is any ending: `.debug-*` |
| `options.removeFonts` | Fonts that are not loaded, the next one of the list is used |
| `options.urlBase` | Where the pictures of the theme are, seen from `pub/static` |
| `files.<file>.source` | File of the theme |
| `files.<file>.content.paths`, `.urls`, `.html` | Saved pages, addresses, pieces of HTML |

For `.html` files only tags, classes, ids and attributes count, not the text of the page. In other files (`.js`, `.phtml`)
every word counts.

## 3. Check

```
cd tests/Browser && SHOP_URL=https://shop.test/ npx playwright test look css
```

compares the position of the blocks with the full CSS and with the optimised one.

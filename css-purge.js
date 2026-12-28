#!/usr/bin/env node
/**
 * Makes the optimised CSS files: takes the CSS of the theme and keeps only the rules that the given pages use.
 *
 *   node css-purge.js --all [--config purge.json] [--theme path/to/the/css/of/the/theme]
 *   node css-purge.js --css file.css [--url https://shop/] [--path 'pages/*.html'] [--output file.css]
 *
 * See PURGE_README.md
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'fs';
import { basename, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import postcss from 'postcss';
import cssnano from 'cssnano';
import purgecss from '@fullhuman/postcss-purgecss';
import fromHtml from 'purgecss-from-html';

/** Every word can be a name: for scripts and templates */
const words = content => content.match(/[\w-/:]+(?<!:)/g) || [];

/** Only tags, classes, ids and attributes count, the text of the page does not */
const html = content => fromHtml(content.replace(/\s+/g, ' '));

/** A pattern like .debug-* matches the whole name of a class: .debug-box, but not .my-debug-box */
function classPattern(patterns) {
    const parts = patterns.map(pattern => pattern.replace(/^\./, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[\\w-]*'));

    return new RegExp(`\\.(?:${parts.join('|')})(?![\\w-])`);
}

/** Removes the selectors with the given classes. A rule goes only when no selector is left. */
export function removeClasses(patterns = []) {
    return {
        postcssPlugin: 'remove-classes',
        Once(root) {
            if (!patterns.length) return;
            const unwanted = classPattern(patterns);
            root.walkRules(rule => {
                const left = rule.selectors.filter(selector => !unwanted.test(selector));
                if (!left.length) rule.remove();
                else if (left.length < rule.selectors.length) rule.selectors = left;
            });
        },
    };
}

/** Removes the @font-face of the given families, the pages use the next font of the list instead */
export function removeFonts(families = []) {
    return {
        postcssPlugin: 'remove-fonts',
        Once(root) {
            root.walkAtRules('font-face', face => {
                let family = '';
                face.walkDecls('font-family', declaration => { family = declaration.value.replace(/['"]/g, ''); });
                if (families.includes(family)) face.remove();
            });
        },
    };
}

/** @returns {string} the address of a file, given from the css folder of the theme, from the new place of the CSS */
function moveUrl(url, base) {
    let path = `${base}css/${url}`.replace(/(^|\/)(?:\.\/)+/g, '$1');
    for (let shorter; (shorter = path.replace(/(^|\/)(?!\.\.\/)[^/:]+\/\.\.\//, '$1')) !== path;) path = shorter;

    return path;
}

/**
 * The file moves from the css folder of the theme to pub/static, so ../images/a.svg becomes <base>images/a.svg
 * and a.svg becomes <base>css/a.svg. Whole addresses, /a.svg, data: and #id do not depend on the place
 */
export function moveUrls(base) {
    const move = value => value.replace(
        /url\(\s*(['"]?)(?![a-z][a-z0-9+.-]*:|[/#])([^'")]+?)\1\s*\)/gi,
        (all, quote, url) => `url(${quote}${moveUrl(url, base)}${quote})`
    );

    return {
        postcssPlugin: 'move-urls',
        OnceExit(root) {
            if (base) {
                root.walkDecls(declaration => { declaration.value = move(declaration.value); });
                root.walkAtRules('import', rule => { rule.params = move(rule.params); });
            }
        },
    };
}

/** Removes at-rules without content */
const removeEmpty = {
    postcssPlugin: 'remove-empty',
    OnceExit(root) {
        root.walkAtRules(rule => { if (rule.nodes && !rule.nodes.length) rule.remove(); });
    },
};

/** "/^modal/" in the configuration is a regular expression, everything else is a name */
export const safelist = names => names.map(name => {
    const expression = /^\/(.+)\/$/.exec(name);
    return expression ? new RegExp(expression[1]) : name;
});

/** @returns {Promise<{css: string, min: string}>} the CSS for people and for the shop */
export async function purge(css, { content = [], options = {} }) {
    const plugins = [
        moveUrls(options.urlBase),
        removeFonts(options.removeFonts),
        removeClasses([...(options.ignore || []), ...(options.blocklist || [])]),
        purgecss({
            content,
            defaultExtractor: words,
            extractors: [{ extractor: html, extensions: ['html'] }],
            safelist: { standard: safelist(options.safelist || []), greedy: safelist(options.safelistGreedy || []) },
        }),
        removeEmpty,
    ];
    const purged = await postcss(plugins).process(css, { from: undefined });
    const min = await postcss([cssnano()]).process(purged.css, { from: undefined });

    return { css: purged.css, min: min.css };
}

async function loadUrls(urls) {
    return Promise.all(urls.map(async url => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url} answered ${response.status}`);
        return { raw: await response.text(), extension: 'html' };
    }));
}

function parseArguments(list) {
    const result = { url: [], path: [], config: 'purge.json' };
    let name = null;
    for (const argument of list) {
        if (argument.startsWith('--')) {
            name = argument.slice(2);
            if (name === 'all') result.all = true;
        } else if (Array.isArray(result[name])) result[name].push(argument);
        else if (name) result[name] = argument;
    }
    return result;
}

const kilobytes = text => `${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`;

async function make(source, output, settings, args) {
    const { urls = [], paths = [], html: blocks = [] } = settings.content || {};
    const allUrls = [...urls, ...args.url];
    const content = [
        ...paths, ...args.path,
        ...blocks.map(raw => ({ raw, extension: 'html' })),
        ...await loadUrls(allUrls),
    ];
    if (!content.length) {
        throw new Error('There are no pages to compare with, everything would be removed. Give --url or --path.');
    }
    const original = readFileSync(source, 'utf8');
    const result = await purge(original, { content, options: settings.options || {} });
    if (!result.min) throw new Error(`Nothing is left of ${source}, check the pages`);

    mkdirSync(dirname(resolve(output)), { recursive: true });
    if (output.endsWith('.min.css')) {
        writeFileSync(output, result.min);
    } else {
        writeFileSync(output, result.css);
        writeFileSync(output.replace(/\.css$/, '.min.css'), result.min);
    }
    console.log(`${basename(output)}: ${kilobytes(original)} -> ${kilobytes(result.min)}`);
}

async function main() {
    const args = parseArguments(process.argv.slice(2));
    const config = existsSync(args.config) ? JSON.parse(readFileSync(args.config, 'utf8')) : {};
    if (args.all) {
        const { defaults = {}, files = {} } = config;
        for (const [output, file] of Object.entries(files)) {
            const settings = {
                content: { ...file.content, html: [...(defaults.html || []), ...(file.content?.html || [])] },
                options: { ...defaults.options, ...file.options },
            };
            await make(resolve(args.theme || defaults.theme || '.', file.source), output, settings, args);
        }
        return;
    }
    if (!args.css) {
        throw new Error('Usage: node css-purge.js --all | --css file.css [--url ...] [--path ...] [--output ...]');
    }
    const settings = config.files?.[args.css] || config[basename(args.css)] || {};
    const output = args.output || args.css.replace(/(\.min)?\.css$/, '.purged.min.css');
    await make(args.css, output, { ...settings, options: { ...config.defaults?.options, ...settings.options } }, args);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        console.error(`Error: ${error.message}`);
        process.exit(1);
    });
}

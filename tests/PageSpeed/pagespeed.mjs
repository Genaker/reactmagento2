/**
 * Measures the pages with Lighthouse, the engine of Google PageSpeed Insights:
 *
 *   SHOP_URL=http://127.0.0.1:8098/ node pagespeed.mjs [mobile|desktop] [runs] [name=path ...]
 *
 * Prints the median of the runs. Fails if a page is over a limit of limits.json.
 */
import fs from 'node:fs';
import lighthouse, { desktopConfig } from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const [device = 'mobile', runs = '3', ...only] = process.argv.slice(2);
const shop = process.env.SHOP_URL || 'http://127.0.0.1:8098/';
const settings = JSON.parse(fs.readFileSync(new URL('limits.json', import.meta.url)));
const pages = only.length ? Object.fromEntries(only.map(page => page.split(/=(.*)/s))) : settings.pages;
const limits = settings[device] || {};
const AUDITS = { FCP: 'first-contentful-paint', LCP: 'largest-contentful-paint', TBT: 'total-blocking-time', CLS: 'cumulative-layout-shift', SI: 'speed-index' };

const median = values => values.sort((a, b) => a - b)[values.length >> 1];
const failures = [];
const rows = [];

for (const [name, path] of Object.entries(pages)) {
    const url = shop + path;
    await fetch(url).then(response => response.text());             // the page cache is warm, as for a visitor
    const results = [];
    for (let run = 0; run < Number(runs); run++) {
        const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
        try {
            const { lhr } = await lighthouse(url, { port: chrome.port, onlyCategories: ['performance'], logLevel: 'error' }, device === 'desktop' ? desktopConfig : undefined);
            if (lhr.runtimeError) throw new Error(`${name}: ${lhr.runtimeError.message}`);
            results.push(lhr);
        } finally {
            await chrome.kill();
        }
    }
    const row = { page: name, score: Math.round(median(results.map(lhr => lhr.categories.performance.score)) * 100) };
    for (const [short, id] of Object.entries(AUDITS)) {
        const value = median(results.map(lhr => lhr.audits[id].numericValue));
        row[short] = short === 'CLS' ? Number(value.toFixed(3)) : Math.round(value);
    }
    rows.push(row);
    for (const [key, limit] of Object.entries(limits)) {
        if (key === 'score' ? row.score < limit : row[key] > limit) failures.push(`${name}: ${key} ${row[key]}, the limit is ${limit}`);
    }
    if (process.env.REPORTS) fs.writeFileSync(`${process.env.REPORTS}/${device}-${name}.json`, JSON.stringify(results.at(-1)));
}

const columns = ['page', 'score', ...Object.keys(AUDITS)];
const table = [columns, columns.map(() => '---'), ...rows.map(row => columns.map(key => row[key]))].map(line => `| ${line.join(' | ')} |`).join('\n');
console.log(`${device}\n${table}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### PageSpeed, ${device}\n\n${table}\n\n`);
if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
}

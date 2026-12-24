// Plays the way into a match like a person: country and map by their names in the lists.  node play.mjs "伊拉克" "美国小镇" [tag] [url]
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work', [country = '', map = '', tag = 'play', url = 'http://localhost:4001/play.html'] = process.argv.slice(2);
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, locale: 'zh-CN' })).newPage(); page.setDefaultTimeout(9000);
const said = []; page.on('console', (m) => { if (m.type() === 'error') said.push(m.text().slice(0, 700)); }); page.on('pageerror', (e) => said.push('PAGE ' + (e.stack ?? e.message).slice(0, 700)));
page.on('response', (r) => { const u = r.url(); if (r.status() >= 400 || (/text\/html/.test(r.headers()['content-type'] ?? '') && !/\/$|\.html|\/online/.test(u))) said.push('MISSING ' + r.status() + ' ' + u); });
const shot = (n) => page.screenshot({ path: `${W}/tmp/${tag}-${n}.png` });
const click = async (text, exact = true) => { const b = page.getByText(text, { exact }).first(); await b.waitFor({ state: 'visible' }); await b.click(); };
let result = '';
try {
    await page.goto(url); await click('遭遇战'); await page.waitForTimeout(900);
    if (map) { await click('自订战役'); await page.waitForTimeout(900); await shot('list'); const row = page.locator('.list-item', { hasText: map }).first(); await row.scrollIntoViewIfNeeded(); await row.click(); await page.waitForTimeout(400); await shot('chosen'); await click('使用地图').catch(async () => click('确定')); await page.waitForTimeout(900); }
    if (country) { await page.locator('.select', { hasText: /随机|\?\?\?/ }).nth(0).click(); await page.waitForTimeout(250); await shot('countries'); await page.getByText(country, { exact: false }).last().click(); await page.waitForTimeout(200); }
    await shot('lobby'); await click('开始游戏');
    await page.waitForFunction(() => document.querySelector('.loading-screen'), null, { timeout: 9000 });
    await page.waitForFunction(() => !document.querySelector('.loading-screen') || /无法初始化/.test(document.body.innerText), null, { timeout: 30000 });
    await page.waitForTimeout(1200); result = await page.evaluate(() => /无法初始化/.test(document.body.innerText) ? 'FAILED: ' + document.body.innerText.match(/[^\n]*无法初始化[^\n]*/)[0] : 'match runs');
} catch (e) { result = 'STOPPED ' + String(e).slice(0, 200); }
await shot('end'); console.log(country, map, '=>', result); console.log([...new Set(said)].slice(0, 12).join('\n')); await browser.close();

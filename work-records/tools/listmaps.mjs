// The names of all maps as the player reads them in the list.
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work', url = process.argv[2] ?? 'http://localhost:4011/play.html';
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, locale: 'zh-CN' })).newPage(); page.setDefaultTimeout(12000);
const click = async (text) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible' }); await b.click(); };
await page.goto(url); await click('遭遇战'); await page.waitForTimeout(900); await click('自订战役'); await page.waitForTimeout(1000);
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.list-item')].map((b) => b.textContent.trim()))));
await browser.close();

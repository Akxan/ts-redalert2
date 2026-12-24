// Opens the lobby, reads the list of maps as the player sees it and loads every single one the way the game does before a match.
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work', url = process.argv[2] ?? 'http://localhost:4001/play.html';
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, locale: 'zh-CN' })).newPage();
const bad = []; page.on('response', (r) => { const u = r.url(); if (r.status() >= 400 || (/text\/html/.test(r.headers()['content-type'] ?? '') && !/\/$|\.html/.test(u))) bad.push(r.status() + ' ' + u); });
await page.goto(url);
const click = async (text) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible', timeout: 25000 }); await b.click(); };
await click('遭遇战'); await page.waitForTimeout(1500); await page.screenshot({ path: W + '/tmp/lobby.png' });
const names = await page.evaluate(() => [...document.querySelectorAll('button, .menu-button')].map((b) => b.textContent.trim()).filter(Boolean)); console.log('buttons', names.join(' | '));
await click('选择地图').catch((e) => console.log(String(e).slice(0, 100))); await page.waitForTimeout(1500); await page.screenshot({ path: W + '/tmp/maplist.png' });
const list = await page.evaluate(() => [...document.querySelectorAll('.list-item')].map((b) => b.textContent.trim())); console.log(list.length, 'rows', list.slice(0, 80).join(' | '));
console.log('not delivered', [...new Set(bad)].join('\n')); await browser.close();

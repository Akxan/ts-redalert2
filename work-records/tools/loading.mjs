// Takes pictures of the loading screen, one every 250 ms, then deploys the construction vehicle and lists the sounds that are played.
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work';
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1800, height: 954 }, deviceScaleFactor: 1, locale: 'zh-CN' })).newPage();
const log = []; const t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(2);
page.on('console', (m) => { if (m.type() === 'error' || /sound|audio|Sound|Audio/.test(m.text())) log.push(at() + ' ' + m.type() + ' ' + m.text().slice(0, 220)); });
page.on('pageerror', (e) => log.push('error ' + e.message)); page.on('response', (r) => { const u = r.url(); if (r.status() >= 400 || (/text\/html/.test(r.headers()['content-type'] ?? '') && !/\/$|\.html/.test(u))) log.push(at() + ' MISSING ' + u); });
await page.addInitScript(() => { window.__plays = []; const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__plays.push([performance.now() | 0, +(this.buffer?.duration ?? 0).toFixed(2), this.loop]); return s.apply(this, a); }; });
await page.goto('http://localhost:4001/play.html');
const click = async (text) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible', timeout: 25000 }); await b.click(); console.log(at(), 'clicked', text); };
await click('遭遇战'); await page.waitForTimeout(1200); await click('开始游戏');
for (let i = 0; i < 14; i++) { await page.screenshot({ path: `${W}/tmp/load-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 60 }); }
console.log(at(), 'pictures done');
await page.waitForTimeout(6000);
const before = await page.evaluate(() => { window.__plays.push('deploy'); return window.__plays.length; });
await page.mouse.click(815, 435); await page.waitForTimeout(400); await page.mouse.click(815, 435); await page.waitForTimeout(3500);
await page.screenshot({ path: `${W}/tmp/deploy.png` });
console.log('plays', JSON.stringify((await page.evaluate(() => window.__plays)).slice(-30)));
console.log(log.slice(0, 30).join('\n'));
await browser.close();

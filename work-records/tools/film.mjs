// Films the way from the click on 开始游戏 to the match, then lists by name every sound that belongs to the deploying of the construction vehicle.
// node film.mjs [url] [tag] [country button text]
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work';
const [url = 'http://localhost:4001/play.html', tag = 'film'] = process.argv.slice(2);
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1, locale: 'zh-CN' })).newPage();
const log = []; const t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(2);
page.on('console', (m) => { if (m.type() === 'error' || /sound|audio/i.test(m.text())) log.push(at() + ' ' + m.type() + ' ' + m.text().slice(0, 200)); });
page.on('pageerror', (e) => log.push('error ' + e.message.slice(0, 300)));
page.on('response', (r) => { const u = r.url(); if (r.status() >= 400 || (/text\/html/.test(r.headers()['content-type'] ?? '') && !/\/$|\.html/.test(u))) log.push(at() + ' MISSING ' + u); });
await page.goto(url);
const click = async (text) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible', timeout: 25000 }); await b.click(); console.log(at(), 'clicked', text); };
await click('遭遇战'); await page.waitForTimeout(1200);
await page.evaluate(async () => {
    const { Sound } = await import('/src/engine/sound/Sound.ts'); window.__named = [];
    const play = Sound.prototype.playWithOptions;
    Sound.prototype.playWithOptions = function (spec, channel, volume, ...rest) { const h = play.call(this, spec, channel, volume, ...rest); window.__named.push(`${(performance.now() / 1000).toFixed(2)} ${spec.name} vol ${volume.toFixed(2)} ${spec.sounds.join('/')} ${h ? 'played' : 'SILENT'}`); return h; };
});
await click('开始游戏');
const start = Date.now(); const times = [];
for (let i = 0; i < 40; i++) {
    const next = start + i * 250; await new Promise((r) => setTimeout(r, Math.max(0, next - Date.now())));
    times.push(((Date.now() - start) / 1000).toFixed(2));
    await page.screenshot({ path: `${W}/tmp/${tag}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 55 });
}
console.log('taken at', times.join(' '));
const deploy = async () => { await page.evaluate(() => window.__named.push('--- deploy')); await page.keyboard.press('h'); await page.waitForTimeout(500); await page.mouse.click(684, 392); await page.waitForTimeout(400); await page.mouse.click(684, 392); await page.waitForTimeout(4500); };
await deploy();
await page.screenshot({ path: `${W}/tmp/${tag}-deploy.png` });
console.log((await page.evaluate(() => window.__named)).join('\n'));
console.log(log.slice(0, 20).join('\n'));
await browser.close();

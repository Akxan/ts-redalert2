// Starts a match with a given country, deploys the construction vehicle, builds and places a power plant, and names every sound on the way.
// node deploy.mjs [country as in the list] [tag]
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work';
const [tag = 'dep', url = 'http://localhost:4001/play.html'] = process.argv.slice(2);
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1, locale: 'zh-CN' })).newPage();
const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(2);
page.on('pageerror', (e) => console.log('error ' + e.message.slice(0, 300)));
await page.goto(url);
const click = async (text) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible', timeout: 25000 }); await b.click(); };
await click('遭遇战'); await page.waitForTimeout(900);
await page.evaluate(async () => {
    const { Sound } = await import('/src/engine/sound/Sound.ts'); window.__named = [];
    const play = Sound.prototype.playWithOptions;
    Sound.prototype.playWithOptions = function (spec, channel, volume, ...rest) { const h = play.call(this, spec, channel, volume, ...rest); if (!/CreditUp|_Amb_/.test(spec.name)) window.__named.push(`${(performance.now() / 1000).toFixed(2)} ${spec.name} vol ${volume.toFixed(2)} ${spec.sounds.join('/')} ${h ? 'played' : 'SILENT'}`); return h; };
    const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (window.__watch) { const d = this.buffer.getChannelData(0); let p = 0, e = 0; for (const v of d) { p = Math.max(p, Math.abs(v)); e += v * v; } window.__named.push(`   ${(performance.now() / 1000).toFixed(2)} buffer ${this.buffer.duration.toFixed(2)} s peak ${p.toFixed(2)} rms ${Math.sqrt(e / d.length).toFixed(3)}${this.loop ? ' loop' : ''}`); } return s.apply(this, a); };
});
await click('开始游戏');
await page.waitForFunction(() => document.querySelector('.loading-screen'), null, { timeout: 15000 });
await page.waitForFunction(() => !document.querySelector('.loading-screen'), null, { timeout: 30000 });
await page.waitForTimeout(2200); console.log('match after', at());
await page.evaluate(() => { window.__watch = true; window.__named.push('--- deploy'); });
await page.mouse.click(684, 392); await page.waitForTimeout(250); await page.keyboard.press('d'); await page.waitForTimeout(1200);
await page.screenshot({ path: `${W}/tmp/${tag}-1.png` }); await page.waitForTimeout(3300);
await page.screenshot({ path: `${W}/tmp/${tag}-2.png` });
console.log((await page.evaluate(() => window.__named)).join('\n'));
await browser.close();

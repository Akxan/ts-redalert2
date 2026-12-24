// Opens the trial version the way the player does: menu, skirmish, start. node start.mjs [url] [seconds in the match] [map text]
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work';
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const url = process.argv[2] ?? 'http://localhost:4001/', stay = Number(process.argv[3] ?? 8), tag = process.argv[4] ?? 'start';
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1800, height: 954 }, deviceScaleFactor: 2, locale: 'zh-CN' })).newPage();
const seen = new Map(); const say = (t) => { const k = t.slice(0, 200); seen.set(k, (seen.get(k) ?? 0) + 1); };
page.on('console', (m) => { if (m.type() === 'error') say('console: ' + m.text()); });
page.on('pageerror', (e) => say('error: ' + e.message)); page.on('response', (r) => { if (r.status() >= 400) say(r.status() + ' ' + r.url()); else if (/text\/html/.test(r.headers()['content-type'] ?? '') && !/\/$|\.html/.test(r.url())) say('MISSING ' + r.url()); });
const t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
await page.goto(url);
const click = async (text, wait = 25000) => { const b = page.getByText(text, { exact: true }).first(); await b.waitFor({ state: 'visible', timeout: wait }); await b.click(); console.log(at(), 'clicked', text); };
try {
    await click('遭遇战'); await page.waitForTimeout(1500); await page.screenshot({ path: `${W}/tmp/${tag}-lobby.png` });
    for (const name of ['开始游戏', '开始', '开始战斗']) { if (await page.getByText(name, { exact: true }).count()) { await click(name); break; } }
    await page.waitForTimeout(3000); await page.screenshot({ path: `${W}/tmp/${tag}-loading.png` });
    await page.waitForTimeout(stay * 1000); console.log(at(), 'match picture'); await page.screenshot({ path: `${W}/tmp/${tag}-match.png` });
} catch (e) { console.log('STOPPED', e.message.split('\n')[0]); await page.screenshot({ path: `${W}/tmp/${tag}-stop.png` }); }
for (const [k, v] of [...seen].slice(0, 14)) console.log(v + 'x', k);
await browser.close();

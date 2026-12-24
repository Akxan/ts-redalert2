// Which file every row of the map list needs, and whether the server delivers it.  node mapfiles.mjs [url]
import { createRequire } from 'node:module';
const W = process.env.HOME + '/ts-redalert2-work', url = process.argv[2] ?? 'http://localhost:4011/play.html';
const { chromium } = createRequire(W + '/game/package.json')('playwright-core');
const browser = await chromium.launch({ executablePath: W + '/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1512, height: 860 }, locale: 'zh-CN' })).newPage(); page.setDefaultTimeout(12000);
await page.goto(url); const b = page.getByText('遭遇战', { exact: true }).first(); await b.waitFor({ state: 'visible' });
const got = await page.evaluate(async () => {
    const { Engine } = await import('/src/engine/Engine.ts'); const list = Engine.getMapList ? Engine.getMapList() : Engine.mapList; const all = list.getAll();
    const out = [];
    for (const m of all) { const f = m.fileName ?? m.name; const inside = !!Engine.vfs?.fileExists?.(f); let web = 0, type = ''; if (!inside) { const r = await fetch('/cdn/maps/' + f, { method: 'HEAD' }); web = r.status; type = r.headers.get('content-type') ?? ''; } out.push([f, m.uiName ?? m.name, inside, web, /html/.test(type) ? 'HTML' : '', (m.gameModes ?? []).map((g) => g.id).join(',')]); }
    return out;
});
const bad = got.filter((r) => !r[2] && (r[3] !== 200 || r[4])); console.log(got.length, 'maps,', got.filter((r) => r[2]).length, 'inside the archives,', bad.length, 'not delivered'); console.log(bad.slice(0, 200).map((r) => r[0] + ' ' + r[1] + ' ' + r[3] + r[4] + ' [' + r[5] + ']').join('\n'));
await browser.close();

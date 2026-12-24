// Pages with an address of their own: the live interaction mode (second button of the main menu) and the developer testers.
// They set up the world with the classes of a match but with calls of their own, so run them after changes to WorldView, RenderableFactory,
// Renderer, Theater or the loaders. They show the art of assets/game.

// Waits for the page to report that it is up: window.__ra2test = { tool, state }.
async function tester({ page, ctx }, hash, tool, { pick, need, wait = 700 } = {}) {
    await ctx.open({ hash });
    await page.waitForFunction((t) => window.__ra2test?.tool === t, tool).catch(() => { throw new Error('the page did not report that it is up: #/' + hash); });
    if (need) await page.waitForSelector(need, { state: 'visible', timeout: 5000 }).catch(() => { throw new Error('the page is up but shows no ' + need); });
    if (pick) await page.getByText(pick, { exact: true }).first().click();
    await ctx.sleep(wait);
}
// The live page talks to a local program that is not in the repository (package.json: live:runtime). This stands in for it:
// it takes the mock events of the buttons and hands them back as if a viewer had caused them.
async function liveRuntime(page) {
    const status = { mode: 'mock', connected: true, connecting: false, sessionActive: true, eventCount: 0, lastError: null, lastEventAt: null, anchor: { roomId: 21013446, uname: '红警老兵', openId: 'harness' } };
    await page.addInitScript(() => {
        const Real = window.EventSource;
        window.EventSource = class extends EventTarget {
            constructor(url, init) {
                if (!String(url).includes('/api/live-interaction/')) return new Real(url, init);
                super();
                window.__liveEvents = this;
            }
            close() { }
        };
    });
    await page.route('**/api/live-interaction/**', async (route) => {
        const what = new URL(route.request().url()).pathname.split('/').pop();
        const sent = route.request().postDataJSON?.() ?? {};
        if (what === 'connect') Object.assign(status, { connected: true, sessionActive: true, mode: sent.mode ?? 'mock' });
        if (what === 'disconnect') Object.assign(status, { connected: false, sessionActive: false });
        await route.fulfill({ json: status });
        if (what !== 'mock') return;
        Object.assign(status, { eventCount: status.eventCount + 1, lastEventAt: Date.now() });
        await page.evaluate((e) => window.__liveEvents?.dispatchEvent(new MessageEvent('interaction', { data: JSON.stringify(e) })), { id: 'mock-' + status.eventCount, cmd: 'MOCK_' + String(sent.kind).toUpperCase(), timestamp: Date.now(), ...sent }).catch(() => { });
    });
}
async function live({ page, ctx }, { fight = 0 } = {}) {
    await liveRuntime(page);
    await ctx.open({ hash: '/liveinteraction' });
    await page.waitForSelector('#ra2web-root[data-ra2-live-interaction-ready="1"]', { state: 'attached' }).catch(() => { throw new Error('the live page did not get ready'); });
    await ctx.sleep(600);
    if (!fight) return;
    const names = ['北极熊', '钢铁洪流', 'Tanya', '老兵不死', '弹幕兵', '舰队长'];
    const send = (kind, payload) => ctx.ra2((ra2, [k, p]) => ra2.liveInteraction.emitMock(k, p).then(() => { }), [kind, payload]);
    // The page gives comments and likes to the red side and all paid events to the blue one: this keeps the sides about even.
    for (let i = 0; i < 4; i++) {
        await send('danmaku', { uname: names[i], message: '红军 坦克 上上上' });
        await send('danmaku', { uname: names[i + 1], message: '红军 坦克 支援' });
        await send('like', { uname: names[i + 2], likeCount: 5 });
        await send('gift', { uname: names[5 - i], giftName: '辣条', giftNum: 5, price: 100, totalPrice: 500 });
        await send('danmaku', { uname: names[4 - i], message: '蓝军 坦克 冲锋' });
        if (i % 2) await send('guard', { uname: '总督', guardLevel: 3, totalPrice: 2000 });
        await ctx.sleep(150);
    }
    // Until both sides have lost somebody, then look at the place where they meet.
    const until = Date.now() + fight;
    while (Date.now() < until) {
        await ctx.sleep(500);
        const now = await ctx.ra2((ra2) => ra2.liveInteraction.snapshot());
        if (now.left.unitsLost > 2 && now.right.unitsLost > 2) break;
    }
    await page.evaluate(async () => {
        const { LiveInteractionTester: app } = await new Function('p', 'return import(p)')('/src/tools/LiveInteractionTester.ts');
        const army = (player) => player.getOwnedObjects().filter((o) => o.isUnit?.() && o.isSpawned && !o.isDestroyed).map((o) => o.tile);
        const red = army(app.battle.leftPlayer), blue = army(app.battle.rightPlayer), far = (a, b) => Math.hypot(a.rx - b.rx, a.ry - b.ry);
        let best = [Infinity];
        for (const a of red) for (const b of blue) if (far(a, b) < best[0]) best = [far(a, b), a, b];
        if (!best[1]) return;
        const near = [...red, ...blue].filter((t) => far(t, best[1]) < 9);
        app.focusTile(near.reduce((n, t) => n + t.rx, 0) / near.length, near.reduce((n, t) => n + t.ry, 0) / near.length);
    });
    await ctx.sleep(1200);
}
// Map to place anything on: puts a few things down with the buttons of the page.
async function sandbox({ page, ctx }) {
    await tester({ page, ctx }, '/scenesandbox', 'scene-sandbox', { wait: 1200 });
    const put = async (kind, ...places) => {
        await page.locator(`[data-quick-kind="${kind}"]`).click();
        for (const [x, y] of places) {
            // one click of the button places one thing
            if (!await page.evaluate(() => window.__ra2test.state.placementActive)) await page.locator('[data-testid="sandbox-place"]').click();
            await page.mouse.move(x, y, { steps: 2 });
            await page.mouse.click(x, y, { delay: 40 });
            await ctx.sleep(80);
        }
    };
    await put('vehicle', [640, 330], [720, 370], [800, 410]);
    await put('infantry', [600, 430], [640, 450], [680, 470], [720, 490]);
    await put('aircraft', [880, 250]);
    await put('building', [980, 420]);
    if (await page.evaluate(() => window.__ra2test.state.placementActive)) await page.locator('[data-testid="sandbox-place"]').click();
    if (await page.evaluate(() => window.__ra2test.state.spawnedCount) < 5) throw new Error('the page did not place the units: ' + await page.locator('[data-testid="sandbox-status"]').innerText());
    await ctx.sleep(1500);
}
const page = (about, hash, tool, o) => ({ about: 'tester page: ' + about, timeout: 90000, run: (a) => tester(a, hash, tool, o) });
export default {
    live: { about: 'live interaction mode, connected, before the first viewer', timeout: 90000, run: (a) => live(a) },
    'live-battle': { about: 'live interaction mode, armies of both sides fighting', timeout: 120000, run: (a) => live(a, { fight: 60000 }) },
    'test-vxl': page('voxel models', '/vxltest', 'vxl', { pick: 'htnk.vxl' }),
    'test-shp': page('interface pictures', '/shptest', 'shp'),
    'test-sound': page('sound files', '/soundtest', 'sound'),
    'test-building': page('buildings', '/buildtest', 'building', { pick: 'GAWEAP', wait: 1500 }),
    'test-vehicle': page('vehicles', '/vehicletest', 'vehicle', { pick: 'APOC' }),
    'test-infantry': page('soldiers', '/inftest', 'infantry', { pick: 'E1' }),
    'test-aircraft': page('aircraft', '/airtest', 'aircraft', { pick: 'ORCA' }),
    'test-lobby': page('lobby form', '/lobbytest', 'lobby', { need: '.lobby-form' }),
    'test-world': page('map', '/worldscenetest', 'worldscene', { wait: 1500 }),
    'test-movement': page('units under way', '/unitmovementtest', 'unitmovement', { wait: 1500 }),
    'test-sandbox': { about: 'tester page: map to place anything on, some units placed', timeout: 90000, run: sandbox },
    'test-performance': page('benchmark numbers', '/perftest', 'performance'),
};

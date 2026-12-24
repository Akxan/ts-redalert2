// Menu scenarios: from the splash to the score screen, everything outside a match.
import { writeZip } from '../lib/zip.mjs';

const Screen = { Home: 0, Skirmish: 1, MapSelection: 7, ReplaySelection: 10, Score: 12, InfoAndCredits: 13, Credits: 15, Options: 16, OptionsSound: 17, OptionsKeyboard: 18, OptionsStorage: 19, TestEntry: 20, LanSetup: 21 };

// Side buttons in place, and CSS animations that end (title rolls in, panel fades in) are over.
const settled = async (ctx) => {
    await ctx.waitFor((ra2) => ra2.mainMenu && !ra2.mainMenu.sidebarNeedsRefresh && !ra2.mainMenu.isSidebarCollapsed(), null, 'the side buttons');
    await atRest(ctx.page);
};
const onScreen = (ctx, type) => ctx.waitFor((ra2, t) => ra2.mainMenuController?.getCurrentScreenType?.() === t, type, 'menu screen ' + type);
const visible = (page, selector, what = selector) => page.waitForSelector(selector, { state: 'visible' }).catch(() => { throw new Error('not on screen: ' + what); });
// CSS animations that end (slide in, fade in) have to be over before the picture is taken; a very long one is not waited for.
const atRest = (page) => page.evaluate(() => Promise.race([new Promise((done) => setTimeout(done, 1500)), Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => { }))).then(() => { })]));
// A dialog that is open and has finished its opening animation.
const dialog = async (page, selector, what) => { await visible(page, selector, what); await atRest(page); };
// Pictures of <Image> elements are loaded after the first render.
const pictures = (page) => page.waitForFunction(() => [...document.querySelectorAll('#ra2web-root img')].every((i) => i.complete), undefined, { polling: 50 });

// What moves behind the main menu: the film shows its first pictures, or a painted scene has faded in completely.
async function backdrop(page, most = 2500) {
    const ready = await page.waitForFunction(() => {
        const shown = (e) => e.offsetWidth > 0;
        const scene = [...document.querySelectorAll('.menu-backdrop canvas')].find(shown);
        if (scene) {
            // It comes in through a pattern of black dots: count them in a copy, the scene itself stays untouched.
            const copy = new OffscreenCanvas(scene.width, scene.height).getContext('2d', { willReadFrequently: true });
            copy.drawImage(scene, 0, 0);
            const px = new Uint32Array(copy.getImageData(0, 0, scene.width, scene.height).data.buffer);
            let black = 0;
            for (let i = 0; i < px.length; i++) if (px[i] === 0 || px[i] === 0xff000000) black++;
            return black < px.length * 0.03;
        }
        return [...document.querySelectorAll('video')].filter(shown).every((v) => v.error || (v.readyState > 2 && v.currentTime > 0.2));
    }, undefined, { polling: 100, timeout: most }).then(() => true, () => false);
    if (!ready && most > 2000 && await page.evaluate(() => [...document.querySelectorAll('video')].some((v) => v.offsetWidth && v.paused))) console.error('note: the app did not start the menu film (see README, known app problems)');
}

async function home(ctx) {
    await ctx.open();
    await onScreen(ctx, Screen.Home);
    await settled(ctx);
}
// Walks from the home screen through the given screens, the way the buttons do.
async function through(ctx, ...types) {
    await home(ctx);
    for (const type of types) {
        await ctx.ra2((ra2, t) => { ra2.mainMenuController.pushScreen(t, {}); }, type);
        await onScreen(ctx, type);
        await settled(ctx);
    }
}
// Presses side button number n (0 = top, -1 = the one at the bottom), as shown, not as laid out.
const press = (ctx, n) => ctx.ra2((ra2, i) => { const b = ra2.mainMenu.sidebarButtonsRawConfigs; (i < 0 ? b.find((c) => c.isBottom) : b[i]).onClick(); }, n);
const messageBox = (ctx, call, ...args) => ctx.ra2((ra2, [fn, a]) => { ra2.mainMenuController.screens.get(0).messageBoxApi[fn](...a); }, [call, args]);

async function skirmish({ page, ctx }) {
    await through(ctx, Screen.Skirmish);
    await visible(page, '.lobby-form');
    await pictures(page);
}
async function mapSelect({ page, ctx }) {
    await skirmish({ page, ctx });
    await press(ctx, 1);
    await onScreen(ctx, Screen.MapSelection);
    await settled(ctx);
    await visible(page, '.map-sel-form');
}
async function lanWaiting({ page, ctx }) {
    await through(ctx, Screen.LanSetup);
    await press(ctx, 0);
    await onScreen(ctx, Screen.MapSelection);
    await settled(ctx);
    // a four player map, so that the room has free places
    const row = page.locator('.map-sel-form .list-item', { hasText: /\(2-4\)|（2-4）/ }).first();
    if (await row.count()) await row.click();
    await ctx.sleep(300);
    await press(ctx, 0);
    await onScreen(ctx, Screen.LanSetup);
    await settled(ctx);
    await visible(page, '[data-lan-view="waiting"] .lobby-form, [data-lan-view="waiting"]');
    await pictures(page);
}
// Join dialog with the way for those without a camera opened.
async function lanJoinManual({ page, ctx }) {
    await through(ctx, Screen.LanSetup);
    await press(ctx, 1);
    await dialog(page, '.lan-dialog');
    await page.locator('[data-lan-action="toggle-manual"]').click();
    await page.locator('[data-lan-input="manual-payload"]').fill('{"v":1,"type":"invite","room":"Player 1","sdp":"v=0 o=- 4611731400430051336 2 IN IP4 127.0.0.1 s=- t=0 0 a=group:BUNDLE 0"}');
}
// The dialog for computer opponents written by players. uploads: [file name, { file in the archive: text }]
const opponent = (id, name, version, author) => ({ 'bot.ts': `module.exports = { id: '${id}', displayName: '${name}', version: '${version}', author: '${author}', createBot: () => ({ onGameTick() { } }) };\n` });
async function botUpload({ page, ctx }, uploads, message) {
    await skirmish({ page, ctx });
    await press(ctx, 2);
    await visible(page, '.bot-upload-dialog');
    let n = 0;
    for (const [name, files] of uploads) {
        await page.locator('.bot-upload-input').setInputFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(writeZip(files)) });
        if (files['bot.ts']) n++;
        await page.waitForFunction((k) => document.querySelectorAll('.bot-upload-item').length === k, n);
    }
    await dialog(page, message ? '.bot-upload-message-' + message : '.bot-upload-dialog');
}
async function replays({ page, ctx }) {
    await home(ctx);
    await seedReplays(ctx);
    await ctx.ra2((ra2) => { ra2.mainMenuController.pushScreen(10, {}); });
    await onScreen(ctx, Screen.ReplaySelection);
    await settled(ctx);
    await page.waitForFunction(() => document.querySelectorAll('.replay-list .list-item').length > 5);
    await ctx.sleep(200);
}
// Tester entry: 0 assets, 1 mechanics, 2 scenes.
async function testGroup({ page, ctx }, n) {
    await through(ctx, Screen.TestEntry);
    await press(ctx, n);
    await settled(ctx);
    await backdrop(page, 1200);
}
// Recordings made by the app's own classes, stored where it looks for them.
async function seedReplays(ctx) {
    await ctx.ra2(async (ra2) => {
        const load = new Function('p', 'return import(p)');
        const { Replay } = await load('/src/network/gamestate/Replay.ts');
        const { Engine } = await load('/src/engine/Engine.ts');
        const manager = ra2.mainMenuController.screens.get(10).replayManager;
        const strings = ra2.mainMenuController.screens.get(0).strings;
        const maps = Engine.getMapList().getAll();
        const names = ['Player 1', '钢铁洪流', 'Kirov_Reporting', '北极熊', 'Tanya', '老兵不死', 'Yuri', 'Iron Curtain'];
        const day = 86400000, start = new Date(2026, 5, 14, 21, 30).getTime();
        for (let i = 0; i < 11; i++) {
            const map = maps[(i * 7) % 28];
            const humans = Math.min(map.maxSlots, 1 + (i % 4)), r = new Replay();
            Object.assign(r, { gameId: String(1000 + i), gameTimestamp: start - i * day * 0.7, timestamp: start - i * day * 0.7, engineVersion: Engine.getVersion(), modHash: String(Engine.getModHash()), name: `${map.getFullMapTitle(strings)} ${new Date(start - i * day * 0.7).toISOString().slice(0, 10)}` });
            r.gameOpts = {
                gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 10, shortGame: true, superWeapons: i % 2 === 0, buildOffAlly: true, mcvRepacks: true, cratesAppear: false, hostTeams: false, mapTitle: map.getFullMapTitle(strings), maxSlots: map.maxSlots, mapOfficial: true, mapSizeBytes: 65536, mapName: map.fileName, mapDigest: 'abcdef', destroyableBridges: true, multiEngineer: false, noDogEngiKills: false,
                humanPlayers: Array.from({ length: humans }, (_, k) => ({ name: names[(i + k) % names.length], countryId: (i + k) % 9, colorId: k, startPos: k, teamId: k % 2 })),
                aiPlayers: Array.from({ length: 8 }, (_, k) => (k >= humans && k < map.maxSlots ? { difficulty: 2, countryId: k % 9, colorId: k, startPos: k, teamId: k % 2 } : undefined)),
            };
            r.finish(9000 + i * 3700);
            await manager.saveReplay(r, i % 3 !== 1);
        }
    });
}
// The score table takes the finished game object; this one has the members it reads.
const showScore = (ctx, params) => ctx.ra2((ra2, { local, rows, single, tournament, minutes }) => {
    const rules = ra2.mainMenuController.screens.get(1).rules;
    const countries = rules.getMultiplayerCountries(), colors = [...rules.getMultiplayerColors().values()];
    const strings = ra2.mainMenuController.screens.get(0).strings;
    const players = rows.map(([name, country, color, score, kills, losses, o = {}]) => ({ name, country: countries[country], color: colors[color], score, getUnitsKilled: () => kills, getUnitsLost: () => losses, defeated: false, isObserver: false, isAi: false, ...o }));
    const game = { id: '1', gameOpts: { mapTitle: strings.get('DESC:MP03T4') }, currentTime: minutes * 60000, speed: { value: 1 }, getNonNeutralPlayers: () => players, alliances: { getAllies: () => [] } };
    // awaited by the runner: goToScreen leaves the current screen first
    return ra2.mainMenuController.goToScreenBlocking(12, { game, localPlayer: players[local], singlePlayer: single, tournament, returnTo: { screenType: 0, params: {} } });
}, params);
// Numbers that count up: waits until the text of an element has not changed for a while (at most 8 s).
const steady = (page, selector, quiet = 600, most = 8000) => page.evaluate(([s, q, m]) => new Promise((done) => {
    const read = () => document.querySelector(s)?.innerText;
    const start = performance.now();
    let last = read(), since = start;
    const id = setInterval(() => {
        const now = performance.now(), text = read();
        if (text !== last) { last = text; since = now; }
        if (now - since > q || now - start > m) { clearInterval(id); done(); }
    }, 40);
}), [selector, quiet, most]);
async function score({ page, ctx }, params) {
    await home(ctx);
    await showScore(ctx, params);
    await onScreen(ctx, Screen.Score);
    await settled(ctx);
    await visible(page, '.score-table');
    await pictures(page);
    await steady(page, '.score-table');
}
// Loading screen in front of an unfinished download. `players` replaces the single player bar by a full room.
async function loading({ page, ctx }, { country, players, percent = 45 }) {
    await page.route('**/cdn/game-res/v2/{isotemp,isosnow,isourb,build-gen}.mix*', () => { }); // never answered
    await home(ctx);
    // The menu may be there before the screens of a match are.
    await ctx.waitFor((ra2) => ra2.mainMenuController.screens.get(1).rootController.screens.has(1), null, 'the code of a match');
    if (players) {
        await ctx.ra2(async (ra2, [list]) => {
            const root = ra2.mainMenuController.screens.get(1).rootController;
            await root.screens.get(0).onLeave();
            const load = new Function('p', 'return import(p)');
            const { LoadingScreenWrapper } = await load('/src/gui/screen/game/loadingScreen/LoadingScreenWrapper.tsx');
            const { jsx } = await load('/src/gui/jsx/jsx.ts');
            const game = root.screens.get(1), rules = window.__harnessRules ?? game.gameLoader?.rules ?? game.loadingScreenApiFactory.rules;
            const countries = rules.getMultiplayerCountries(), colors = [...rules.getMultiplayerColors().values()];
            const infos = list.map(([name, c, color, team, load2, status = 0]) => ({ name, status, loadPercent: load2, country: countries[c], color: colors[color].asHexString(), team }));
            const [ui] = game.jsxRenderer.render(jsx(LoadingScreenWrapper, { strings: game.strings, rules, viewport: game.uiScene.menuViewport, playerName: list[0][0], mapName: game.strings.get('DESC:MP27T8'), playerInfos: infos, gameResConfig: game.loadingScreenApiFactory.gameResConfig }));
            game.uiScene.add(ui);
        }, [players]);
    }
    else {
        await ctx.ra2((ra2) => { ra2.mainMenuController.goToScreen(1); });
        await onScreen(ctx, Screen.Skirmish);
        await settled(ctx);
        await ctx.ra2((ra2, c) => {
            const skirmish = ra2.mainMenuController.screens.get(1);
            window.__harnessGame = skirmish.rootController.screens.get(1); // the menu and its handles are gone in a moment
            skirmish.pregameController.getGameOpts().humanPlayers[0].countryId = c;
            ra2.skirmishLobby.startGame();
        }, country);
    }
    await visible(page, '.loading-screen .player-status');
    // The download stands still, so the bar would stay empty: report the progress the way the loader does.
    if (!players) await page.evaluate((p) => window.__harnessGame.loadingScreenApi.onLoadProgress(p), percent);
    await page.waitForFunction(async () => {
        const url = /url\("?(.+?)"?\)/.exec(getComputedStyle(document.querySelector('.loading-screen')).backgroundImage)?.[1];
        if (!url) return true;
        const i = new Image();
        i.src = url;
        await i.decode();
        return true;
    });
    await pictures(page);
    await ctx.sleep(400);
}
const ROOM = [['Player 1', 0, 0, 0, 100], ['钢铁洪流', 8, 1, 1, 86], ['Kirov_Reporting', 7, 2, 1, 71], ['北极熊', 1, 3, 0, 64], ['Tanya', 3, 4, 0, 40], ['老兵不死', 5, 5, 1, 22], ['Yuri', 6, 6, 1, 9], ['Iron Curtain', 4, 7, 0, 0]];

// These pictures need no game assets that are still in work: a run does not wait for assets/game to be built.
export const assets = 'ui';
export default {
    splash: {
        about: 'start picture while the files are loading',
        run: async ({ page, ctx }) => {
            await page.route('**/cdn/game-res/v2/ui.mix*', () => { });
            await ctx.open();
            await page.waitForFunction(() => {
                const e = [...document.querySelectorAll('#ra2web-root div')].find((d) => /glsl/.test(d.style.backgroundImage));
                return e && e.textContent.trim().length > 20;
            });
            await page.evaluate(async () => { const e = [...document.querySelectorAll('#ra2web-root div')].find((d) => /glsl/.test(d.style.backgroundImage)); const i = new Image(); i.src = /url\("?(.+?)"?\)/.exec(e.style.backgroundImage)[1]; await i.decode(); });
        },
    },
    import: { about: 'first start: where are the game files?', import: true, run: async ({ page, ctx }) => { await ctx.open(); await visible(page, '.game-res-box'); await pictures(page); } },
    menu: { about: 'main menu, buttons in place, film or painted scene running', run: async ({ page, ctx }) => { await home(ctx); await backdrop(page); } },
    options: { about: 'options, general and graphics', run: async ({ page, ctx }) => { await through(ctx, Screen.Options); await visible(page, '.opts'); } },
    'options-sound': { about: 'options, volume sliders', run: async ({ page, ctx }) => { await through(ctx, Screen.Options, Screen.OptionsSound); await visible(page, '.opts'); } },
    'options-keyboard': { about: 'options, key bindings with a command selected', run: async ({ page, ctx }) => { await through(ctx, Screen.Options, Screen.OptionsKeyboard); await visible(page, '.opts'); await page.locator('.opts .list-item').nth(2).click(); } },
    'options-storage': { about: 'options, storage explorer', run: async ({ page, ctx }) => { await through(ctx, Screen.Options, Screen.OptionsStorage); await page.waitForFunction(() => /maps/.test(document.querySelector('#ra2web-root')?.textContent ?? '')); await pictures(page); } },
    skirmish: { about: 'skirmish lobby', run: skirmish },
    'skirmish-full': {
        about: 'skirmish lobby, eight player map, all places taken',
        ls: { _r_last_map: 'mp22s8.map' },
        run: async ({ page, ctx }) => {
            await skirmish({ page, ctx });
            await ctx.ra2(async (ra2) => {
                const s = ra2.mainMenuController.screens.get(1), c = s.pregameController;
                const { Engine } = await new Function('p', 'return import(p)')('/src/engine/Engine.ts');
                const entry = Engine.getMapList().getByName('mp22s8.map');
                c.applyMapSelection({ gameMode: Engine.getMpModes().getById(1), mapName: entry.fileName, changedMapFile: await s.mapFileLoader.load(entry.fileName) });
                const o = c.getGameOpts();
                Object.assign(o.humanPlayers[0], { countryId: 0, colorId: 0, startPos: 0, teamId: 0 });
                for (let i = 1; i < 8; i++) { o.aiPlayers[i] = { difficulty: i % 2 ? 2 : 1, countryId: i, colorId: i, startPos: i, teamId: i % 4 }; c.getSlotsInfo()[i] = { type: 4, difficulty: o.aiPlayers[i].difficulty }; }
                s.updateMapPreview();
                s.refreshSidebarMpText();
                s.refreshLobbyForm();
            });
            await pictures(page);
            await ctx.sleep(150);
        },
    },
    'map-select': { about: 'map and mode lists with preview', run: mapSelect },
    'bot-upload': { about: 'computer opponents of the player: two uploaded, success message', run: (a) => botUpload(a, [['steel.zip', opponent('steel-wall', '钢铁防线', '1.2.0', '北极熊')], ['rush.zip', opponent('kirov-rush', 'Kirov Rush', '0.9.4', 'Red Comrade')]], 'success') },
    'bot-upload-error': { about: 'computer opponents: nothing uploaded, archive refused', run: (a) => botUpload(a, [['notes.zip', { 'readme.md': 'no script in here', 'build/orders.json': '[]' }]], 'error') },
    'lan-entry': { about: 'LAN, before a room exists', run: async ({ page, ctx }) => { await through(ctx, Screen.LanSetup); await visible(page, '[data-lan-view="entry"]'); } },
    'lan-waiting': { about: 'LAN, inside an own room', run: lanWaiting },
    'lan-invite': { about: 'LAN, invitation dialog with QR code', run: async ({ page, ctx }) => { await lanWaiting({ page, ctx }); await ctx.ra2((ra2) => { ra2.mainMenuController.getCurrentScreen().openInviteDialog(); }); await dialog(page, '.lan-dialog img, .lan-dialog canvas', 'the QR code'); } },
    'lan-join': { about: 'LAN, join dialog', run: async ({ page, ctx }) => { await through(ctx, Screen.LanSetup); await press(ctx, 1); await dialog(page, '.lan-dialog'); } },
    'lan-join-manual': { about: 'LAN, join dialog, text instead of the camera', run: lanJoinManual },
    replays: { about: 'replay list with recordings, first one selected', run: replays },
    'keep-replay': {
        about: 'replay list, name for a recording to keep',
        run: async ({ page, ctx }) => {
            await replays({ page, ctx });
            const lent = await ctx.ra2((ra2) => { const c = ra2.mainMenuController, s = c.getCurrentScreen(); return s.uiScene ? false : ((s.uiScene = c.screens.get(1).rootController.screens.get(0).uiScene), true); });
            if (lent) console.error('note: without the harness this button only throws: MainMenuRootScreen creates ReplaySelScreen without uiScene');
            await press(ctx, 1);
            await dialog(page, '.keep-replay-box input');
            await ctx.sleep(150); // the text is selected a moment later
        },
    },
    'replays-empty': { about: 'replay list of a new player', run: async ({ page, ctx }) => { await through(ctx, Screen.ReplaySelection); await visible(page, '.replay-list'); } },
    'info-credits': { about: 'info and credits, button page', run: async ({ page, ctx }) => { await through(ctx, Screen.InfoAndCredits); await backdrop(page, 1200); } },
    credits: { about: 'credits text', run: async ({ ctx }) => through(ctx, Screen.InfoAndCredits, Screen.Credits) },
    'test-entry': { about: 'tester entry, button page', run: async ({ page, ctx }) => { await through(ctx, Screen.TestEntry); await backdrop(page, 1200); } },
    'test-assets': { about: 'tester entry, group of the asset viewers', run: (a) => testGroup(a, 0) },
    'test-mechanics': { about: 'tester entry, group of the units and buildings', run: (a) => testGroup(a, 1) },
    'test-scenes': { about: 'tester entry, group of the scenes', run: (a) => testGroup(a, 2) },
    'boot-error': {
        about: 'the game files cannot be loaded: error box before there is a menu',
        run: async ({ page, ctx }) => {
            await page.route('**/cdn/game-res/v2/ui.mix*', (route) => route.fulfill({ status: 404, body: '' }));
            await ctx.open();
            await dialog(page, '.basic-error-box');
            await pictures(page);
        },
    },
    'message-box': { about: 'message box with one button over the menu', run: async ({ page, ctx }) => { await home(ctx); await messageBox(ctx, 'show', '下载失败，请检查网络连线，稍候再试。\n\n错误代码 404：地图文件不存在，或者服务器暂时没有响应。', '确定'); await dialog(page, '.message-box'); await backdrop(page, 1200); } },
    confirm: { about: 'message box with two buttons', run: async ({ page, ctx }) => { await home(ctx); await messageBox(ctx, 'confirm', '确定要删除回放“冰天雪地 2026-06-14”吗？此操作无法撤销。', '确定', '取消'); await dialog(page, '.message-box'); await backdrop(page, 1200); } },
    prompt: { about: 'text input box', run: async ({ page, ctx }) => { await home(ctx); await messageBox(ctx, 'prompt', '保存回放，请输入名称：', '确定', '取消', { defaultValue: '岛屿之战 决胜局' }); await dialog(page, '.prompt-box input'); await backdrop(page, 1200); } },
    toast: { about: 'short messages on top of the menu', run: async ({ page, ctx }) => { await home(ctx); await ctx.ra2((ra2) => { const t = ra2.mainMenuController.screens.get(1)?.rootController?.screens.get(1)?.toastApi ?? ra2.mainMenuController.screens.get(21).rootController.screens.get(1).toastApi; t.push('回放已保存'); t.push('无法保存回放：存储空间不足，请先删除一些旧文件。'); t.push('玩家“北极熊”加入了房间'); }); await visible(page, '.toasts .toast'); await atRest(page); await backdrop(page, 1200); } },
    loading: { about: 'loading screen, skirmish, Americans, 45 percent', run: (a) => loading(a, { country: 0 }) },
    'loading-soviet': { about: 'loading screen, skirmish, Russians, 82 percent', run: (a) => loading(a, { country: 8, percent: 82 }) },
    'loading-mp': { about: 'loading screen, eight players with teams', run: (a) => loading(a, { players: ROOM }) },
    score: { about: 'score, skirmish won, Allied side', run: (a) => score(a, { local: 0, single: true, tournament: false, minutes: 27.4, rows: [['Player 1', 0, 0, 14820, 212, 87], ['AI', 8, 1, 9310, 96, 187, { isAi: true, aiDifficulty: 2, defeated: true }]] }) },
    'score-mp': { about: 'score, eight players, lost, Soviet side', run: (a) => score(a, { local: 2, single: false, tournament: false, minutes: 64.2, rows: [['Tanya', 0, 3, 28440, 402, 131], ['钢铁洪流', 3, 1, 25110, 377, 190], ['Player 1', 8, 0, 19870, 288, 301, { defeated: true }], ['北极熊', 5, 2, 17320, 251, 276, { defeated: true }], ['Kirov_Reporting', 7, 4, 15990, 240, 266, { defeated: true }], ['老兵不死', 1, 5, 11200, 133, 205, { defeated: true }], ['Yuri', 6, 6, 8020, 97, 180, { defeated: true }], ['Iron Curtain', 2, 7, 3110, 41, 96, { defeated: true }]] }) },
};
export { Screen, home, settled, through, visible, dialog, onScreen, press, skirmish, mapSelect, lanWaiting, replays, atRest, backdrop, steady };

// The match interface without a match: the app's own Hud, sidebar model and game menu over a terrain picture.
// Quick to start and every state is reproducible; use the scenarios of game.mjs for the real thing.
import { dialog, home } from './menu.mjs';

const SIDES = {
    allied: {
        side: 0, credits: 8450, power: [600, 425], color: [32, 96, 224],
        tabs: [
            ['GAPOWR', 'GAREFN', 'GAPILE', 'GAWEAP', 'GAAIRC', 'GAYARD', 'GADEPT', 'GATECH', 'GAOREP', 'GAGAP', 'GACSPH', 'GAWEAT'],
            ['LightningStormSpecial', 'ChronoSphereSpecial', 'GAWALL', 'GAPILL', 'NASAM', 'ATESLA', 'GTGCAN'],
            ['E1', 'ENGINEER', 'ADOG', 'JUMPJET', 'SNIPE', 'SPY', 'GHOST', 'TANY', 'CLEG', 'CCOMAND'],
            ['CMIN', 'MTNK', 'FV', 'AMCV', 'MGTK', 'SREF', 'TNKD', 'SHAD', 'ORCA', 'BEAG', 'LCRF', 'DEST', 'AEGIS', 'CARRIER', 'DLPH'],
        ],
    },
    soviet: {
        side: 1, credits: 2375, power: [450, 520], color: [216, 32, 24],
        tabs: [
            ['NAPOWR', 'NAREFN', 'NAHAND', 'NAWEAP', 'NARADR', 'NAYARD', 'NADEPT', 'NATECH', 'NANRCT', 'NACLON', 'NAIRON', 'NAMISL', 'NAPSIS'],
            ['MultiSpecial', 'IronCurtainSpecial', 'NAWALL', 'NALASR', 'NAFLAK', 'TESLA'],
            ['E2', 'SENGINEER', 'DOG', 'FLAKT', 'SHK', 'IVAN', 'DESO', 'TERROR', 'YURI'],
            ['HARV', 'HTNK', 'HTK', 'V3', 'DRON', 'SMCV', 'APOC', 'TTNK', 'DTRUCK', 'ZEP', 'SAPC', 'SUB', 'HYD', 'DRED', 'SQD'],
        ],
    },
};
// status: 0 idle, 1 queued, 2 building, 3 on hold, 4 ready
const STATES = {
    calm: { tab: 0, items: { 0: { 3: { status: 2, progress: 0.35, quantity: 1 } } } },
    busy: {
        tab: 3,
        items: {
            0: { 1: { status: 4, progress: 1, quantity: 1 } },
            1: { 0: { status: 4, progress: 1, quantity: 1 }, 1: { status: 2, progress: 0.6, quantity: 1 } },
            2: { 0: { status: 2, progress: 0.5, quantity: 12 }, 4: { status: 1, progress: 0, quantity: 3 } },
            3: { 0: { disabled: true }, 1: { status: 2, progress: 0.62, quantity: 5 }, 2: { status: 1, progress: 0, quantity: 2 }, 3: { status: 3, progress: 0.4, quantity: 1 }, 4: { status: 3, progress: 0.15, quantity: 3 }, 5: { disabled: true }, 6: { status: 4, progress: 1, quantity: 1 } },
        },
    },
};
// menu: page of the in-match menu to open. online: like a match over a server, with chat and connection times.
export async function hud({ page, ctx }, { side = 'allied', state = 'calm', observer = false, menu, radar = true, power, messages = true, online = false } = {}) {
    await home(ctx);
    // The menu may be there before the screens of a match are.
    await ctx.waitFor((ra2) => ra2.mainMenuController.screens.get(1).rootController.screens.has(1), null, 'the code of a match');
    await ctx.ra2(async (ra2, o) => {
        const load = new Function('p', 'return import(p)');
        const [{ Engine }, { MixFile }, { DataStream }, { HudFactory }, { CombatantSidebarModel }, { SidebarModel }, { MessageList }, { CommandBarButtonList }, { ChatHistory }, { UiObject }, { HtmlContainer }, { SpriteUtils }, { GameMenu }, { TooltipHandler }, { PlayerFactory }, { SuperWeapon }, { Country }, { Color }] = await Promise.all([
            '/src/engine/Engine.ts', '/src/data/MixFile.ts', '/src/data/DataStream.ts', '/src/gui/screen/game/HudFactory.ts', '/src/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel.ts', '/src/gui/screen/game/component/hud/viewmodel/SidebarModel.ts',
            '/src/gui/screen/game/component/hud/viewmodel/MessageList.ts', '/src/gui/screen/game/component/hud/commandBar/CommandBarButtonList.ts', '/src/gui/chat/ChatHistory.ts', '/src/gui/UiObject.ts', '/src/gui/HtmlContainer.ts', '/src/engine/gfx/SpriteUtils.ts', '/src/gui/screen/game/GameMenu.ts', '/src/gui/screen/game/worldInteraction/TooltipHandler.ts',
            '/src/game/player/PlayerFactory.ts', '/src/game/SuperWeapon.ts', '/src/game/Country.ts', '/src/util/Color.ts',
        ].map((p) => load(p)));
        const three = window.THREE;
        const root = ra2.mainMenuController.screens.get(1).rootController, game = root.screens.get(1);
        const rules = ra2.mainMenuController.screens.get(1).rules;
        await root.screens.get(0).onLeave();
        // same archives the game loader mounts
        const sideMix = o.def.side ? 'sidec02' : 'sidec01';
        for (const name of ['cameo.mix', sideMix + '.mix']) Engine.vfs.addArchive(new MixFile(new DataStream(await (await fetch('/cdn/game-res/v2/' + name)).arrayBuffer())), name);
        for (const name of ['cameocd.mix', sideMix + 'cd.mix']) await Engine.vfs.addMixFile(name);
        const viewport = game.viewport.value;
        const picture = async (url, w, h) => {
            const img = new Image();
            img.src = url;
            await img.decode();
            const tex = new three.Texture(img);
            Object.assign(tex, { flipY: false, wrapS: three.MirroredRepeatWrapping, wrapT: three.MirroredRepeatWrapping, minFilter: three.NearestFilter, magFilter: three.NearestFilter, colorSpace: three.SRGBColorSpace, needsUpdate: true });
            const geo = SpriteUtils.createRectGeometry(w, h);
            SpriteUtils.addRectUvs(geo, { x: 0, y: 0, width: w, height: h }, { width: img.width, height: img.height }); // larger than the picture: it goes on mirrored
            geo.translate(w / 2, h / 2, 0);
            const mesh = new three.Mesh(geo, new three.MeshBasicMaterial({ map: tex, side: three.DoubleSide }));
            mesh.frustumCulled = false;
            return mesh;
        };
        const field = new UiObject(new three.Object3D(), new HtmlContainer());
        const ground = await picture('/cdn/harness/field.png', viewport.width, viewport.height);
        Object.assign(ground.material, { depthTest: false, depthWrite: false });
        ground.renderOrder = -1000;
        field.get3DObject().add(ground);
        game.uiScene.add(field);

        // Players made by the app's own factory, with real queues, super weapons and power.
        const gameOpts = { gameMode: 1, shortGame: true, cratesAppear: false, superWeapons: true, destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapTitle: game.strings.get('DESC:MP03T4') };
        const maker = new PlayerFactory(rules, gameOpts, []), countries = rules.getMultiplayerCountries();
        const find = (n) => rules.buildingRules.get(n) ?? rules.infantryRules.get(n) ?? rules.vehicleRules.get(n) ?? rules.aircraftRules.get(n);
        let made = 0;
        // owned: buildings, infantry, vehicles, aircraft. works: [name, QueueStatus, progress, count]. weapons: [name, seconds left]
        const person = (name, color, country, { credits, power: [power, drain] = [500, 300], owned = [], works = [], weapons = [], radar = true, defeated = false } = {}) => {
            const p = maker.createCombatant(name, new Country(countries[country]), undefined, new Color(...color), false, undefined), i = made++;
            Object.assign(p, { credits: credits ?? 5000 + i * 1300, score: 900 * i, defeated });
            Object.assign(p.powerTrait, { power, drain, level: power >= drain ? 1 : 0 });
            p.radarTrait.setDisabled(!radar);
            [2, 3, 7, 1].forEach((type, k) => { for (let n = 0; n < (owned[k] ?? 0); n++) p.addOwnedObject({ id: `${i}-${type}-${n}`, name: '', type }); });
            for (let f = 1; f <= 5; f++) p.production.incrementFactoryCount(f);
            for (const [n, status, progress, count] of works) {
                const r = find(n), queue = p.production.getQueueForObject(r);
                queue.maxSize = Math.max(queue.maxSize, count);
                queue.push(r, count, r.cost);
                queue.getFirst().progress = progress;
                queue.status = status;
            }
            for (const [n, seconds] of weapons) {
                const w = new SuperWeapon(n, rules.superWeaponRules.get(n), p);
                w.chargeTicks = seconds * 15;
                w.resumeTimer();
                p.superWeaponsTrait.add(w);
            }
            p.addUnitsKilled(3, 12 + i * 7);
            p.addUnitsLost(3, 5 + i * 3);
            return p;
        };
        const red = o.def.side === 1;
        const local = person('Player 1', o.def.color, red ? 8 : 0, {
            credits: o.def.credits, power: o.power ?? o.def.power, radar: o.radar, owned: [14, 22, 9, 4],
            works: [[red ? 'NAWEAP' : 'GAWEAP', 1, 0.35, 1], [red ? 'E2' : 'E1', 1, 0.6, 8], [red ? 'APOC' : 'MTNK', 3, 1, 1]],
            weapons: red ? [['MultiSpecial', 0], ['IronCurtainSpecial', 147]] : [['LightningStormSpecial', 0], ['ChronoSphereSpecial', 147]],
        });
        const players = [
            local,
            person('北极熊', [248, 216, 32], 7, { power: [300, 420], owned: [11, 31, 12, 0], works: [['TESLA', 2, 0.4, 1], ['HTNK', 1, 0.75, 4]], weapons: [['MultiSpecial', 305]] }),
            person('Kirov_Reporting', [48, 200, 72], 5, { owned: [9, 16, 7, 3], works: [['ZEP', 1, 0.2, 1]] }),
            person('Tanya', [240, 140, 32], 3, { defeated: true }),
        ];
        const match = {
            rules, gameOpts,
            currentTime: 754000, currentTick: 11310, sellTrait: { computePurchaseValue: (r) => r.cost }, alliances: { filterByPlayer: () => [], canRequestAlliance: () => true, canFormAlliance: () => true, getAllies: () => [] },
            getNonNeutralPlayers: () => players, getCombatants: () => players, debugText: { value: '' }, stalemateDetectTrait: { isStale: () => false, getCountdownTicks: () => 0 }, countdownTimer: { isRunning: () => false, getSeconds: () => 0 },
        };
        const model = o.observer ? new SidebarModel(match, { endTick: 27000 }) : new CombatantSidebarModel(local, match);
        const artIni = Engine.getIni('art.ini');
        const cameos = new Set(['xxicon.shp']);
        if (!o.observer) {
            o.def.tabs.forEach((names, t) => {
                names.forEach((n, i) => {
                    const special = rules.superWeaponRules.get(n), r = special ?? find(n);
                    if (!r) return;
                    const cameo = special ? special.sidebarImage : (artIni.getSection(r.imageName ?? r.name) ?? artIni.getSection(n))?.getString('Cameo');
                    const item = { target: { type: special ? 1 : 0, rules: r }, cameo: (cameo || 'xxicon').toLowerCase(), disabled: false, progress: 0, quantity: 0, status: 0, ...(o.items[t]?.[i] ?? {}) };
                    if (special) item.quantity = 1;
                    cameos.add(item.cameo + '.shp');
                    model.tabs[t].items.push(item);
                });
                model.tabs[t].flashing = model.tabs[t].items.some((i) => i.status === 4);
            });
            model.activeTabId = o.tab;
        }
        [model.powerGenerated, model.powerDrained] = o.observer ? [0, 0] : o.power ?? o.def.power;
        const list = new MessageList(3600, 6, undefined), history = new ChatHistory();
        const bar = new CommandBarButtonList();
        if (o.observer) bar.buttons = [12, 13, 14, 15]; // ReplayRewind, ReplayPlay, ReplayPause, ReplaySpeed, as in ReplayScreen
        else { bar.fromIni(Engine.getUiIni().getOrCreateSection('MultiplayerAdvancedCommandBar')); bar.buttons.push(1); } // 1: bug report, GameScreen adds it
        const factory = new HudFactory(o.def.side, viewport, model, list, history, match.debugText, { value: false }, o.observer ? undefined : local, players, match.stalemateDetectTrait, match.countdownTimer, [...cameos], game.jsxRenderer, game.strings, bar.buttons, { value: false });
        const hud = factory.create();
        // stand-in for the radar map
        const map = new UiObject(new three.Object3D(), new HtmlContainer());
        const pic = await picture('/cdn/harness/field.png', 1280, 800);
        map.get3DObject().add(pic);
        map.setFitSize = (s) => { const k = Math.min(s.width / 1280, s.height / 800); pic.scale.set(k, k, 1); pic.position.set((s.width - 1280 * k) / 2, (s.height - 800 * k) / 2, 0); pic.updateMatrix(); };
        try { hud.setMinimap(map); } catch (e) { console.warn('hud scenario: no radar picture', e); }
        game.uiScene.add(hud);
        if (o.messages) {
            list.addSystemMessage('任务目标：摧毁所有敌方建筑。', 'rgb(200,200,200)');
            list.addChatMessage('北极熊：我来进攻，你守住矿区', 'rgb(248,216,32)');
            list.addChatMessage('Kirov_Reporting: gl hf', 'rgb(48,200,72)');
        }
        // tooltips of the match, the world below has none
        const tips = new TooltipHandler({ getCurrentHover: () => undefined }, hud.getTextColor(), game.pointer, game.uiScene, game.renderer, game.strings, { value: false });
        tips.init();
        const listeners = new Set();
        const pings = players.map((p, i) => ({ name: p.name, status: i === 2 ? 'Lagging' : 'Connected', ping: [38, 164, 870, 95][i], lagAllowanceMillis: [60000, 60000, 41000, 60000][i] }));
        const line = {
            isOpen: () => true,
            onLoadInfo: { subscribe: (f) => listeners.add(f), unsubscribe: (f) => listeners.delete(f) },
            requestLoadInfo: () => setTimeout(() => listeners.forEach((f) => f(pings)), 60),
        };
        const say = (from, text, channel = '#all') => history.addChatMessage({ from, to: { type: 0, name: channel }, text, time: new Date(2026, 5, 14, 21, 30) });
        const gameMenu = new GameMenu(game.gameMenuSubScreens, match, local, history, o.online ? line : undefined, !o.online, false);
        gameMenu.init(hud);
        Object.assign(ra2, { hud, sidebarModel: model, messageList: list, gameMenu, pointer: game.pointer, uiScene: game.uiScene, gameScreen: game });
        const talk = () => {
            say('北极熊', '我来进攻，你守住矿区');
            say('Player 1', '收到，再给我两分钟', '#team');
            say('Kirov_Reporting', 'gl hf');
            say('Tanya', '桥已经断了，走北边的路');
        };
        if (o.menu === 'connection') { gameMenu.openConnectionInfo(players, line, { submitMessage() { } }); await new Promise((r) => setTimeout(r, 200)); talk(); }
        else if (o.menu === 'diplo') { if (o.online) talk(); gameMenu.openDiplo(); }
        else if (o.menu) { gameMenu.open(); const n = { options: 4, sound: 5, keyboard: 6, quit: 3 }[o.menu]; if (n !== undefined) { await new Promise((r) => setTimeout(r, 200)); await gameMenu.controller.pushScreen(n, { onQuit() { }, onObserve() { }, onCancel() { } }); } }
    }, { def: SIDES[side], ...STATES[state], observer, menu, radar, power, messages, online });
    await ctx.waitFor((ra2) => !!ra2.hud, null, 'the hud');
    await ctx.sleep(2600); // radar cover, credit counter, message typing
}
// Hovers over a place given from the upper right corner of the picture (the sidebar is 168 wide).
async function hover(page, fromRight, fromTop, wait = 900) {
    const box = await page.locator('#ra2web-root canvas').first().boundingBox();
    await page.mouse.move(box.x + box.width - fromRight - 40, box.y + fromTop, { steps: 3 });
    await page.mouse.move(box.x + box.width - fromRight, box.y + fromTop, { steps: 3 });
    await new Promise((r) => setTimeout(r, wait));
}
// The pointer pictures the game uses, side by side. Drawn by the app's own sprite class.
async function pointers({ page, ctx }) {
    await hud({ page, ctx }, { messages: false });
    await ctx.ra2(async (ra2) => {
        const load = new Function('p', 'return import(p)');
        const { PointerType } = await load('/src/engine/type/PointerType.ts');
        const own = ra2.pointer.sprite, Sprite = own.constructor;
        const names = ['Default', 'Scroll', 'NoScroll', 'Select', 'Move', 'NoMove', 'AttackRange', 'AttackNoRange', 'Guard', 'Occupy', 'NoOccupy', 'Deploy', 'NoDeploy', 'Sell', 'NoSell', 'RepairMove', 'NoRepair', 'Para', 'Storm', 'EngineerDamage', 'C4', 'Nuke', 'Power', 'Iron', 'Chrono', 'DefuseBomb', 'Pan', 'AttackMove', 'Beacon', 'Dynamite', 'MoveMini', 'AttackMini'];
        const starts = Object.values(PointerType).filter((v) => typeof v === 'number').sort((a, b) => a - b);
        const wide = ra2.uiScene.viewport.width - 190, cols = 8;
        names.forEach((n, i) => {
            const first = PointerType[n], next = starts.find((v) => v > first) ?? first + 1;
            const s = new Sprite(own.images, own.size, own.frameCount);
            const x = 20 + (i % cols) * (wide / cols), y = 60 + Math.floor(i / cols) * 150;
            s.setPosition(x, y);
            ra2.uiScene.add(s);
            // like the pointer itself: frames of the range one after the other
            let k = 0;
            s.setFrame(first);
            if (!['Scroll', 'NoScroll', 'Pan'].includes(n)) setInterval(() => s.setFrame(first + (++k % (next - first))), 80);
        });
    });
    await ctx.sleep(400);
}
// The chat line of a match over the network, half a sentence typed.
async function chat({ page, ctx }) {
    await hud({ page, ctx }, { online: true });
    await ctx.ra2((ra2) => { ra2.messageList.isComposing = true; });
    const input = page.locator('.game-chat-input input');
    await input.waitFor({ state: 'visible', timeout: 4000 }).catch(() => { throw new Error('the chat line does not open (Messages has to pass isComposing on to HudChat)'); });
    await input.pressSequentially('left flank is mine, take the', { delay: 5 });
    await ctx.sleep(150);
}
// Picture at the end of a match, as GameScreen.onGameEnd puts it up. type: GameResultType
async function result({ page, ctx }, { side, type }) {
    await hud({ page, ctx }, { side, messages: false });
    await ctx.ra2(async (ra2, t) => {
        const load = new Function('p', 'return import(p)');
        const [{ jsx }, { GameResultPopup }] = await Promise.all(['/src/gui/jsx/jsx.ts', '/src/gui/screen/game/component/GameResultPopup.ts'].map((p) => load(p)));
        const game = ra2.gameScreen;
        // Newer versions have the words in the language of the interface, older ones only the title pictures.
        const title = await load('/src/gui/screen/game/component/ResultTitle.ts').catch(() => undefined);
        const words = title?.getResultWords(game.strings, t === 2 || t === 0, false);
        const [popup] = game.jsxRenderer.render(jsx(GameResultPopup, { type: t, words, viewport: game.viewport.value }));
        ra2.uiScene.add(popup);
    }, type);
    await ctx.sleep(1200);
}
// The box behind the last button of the command bar, over the open menu.
async function bugReport({ page, ctx }) {
    await hud({ page, ctx }, { menu: 'home' });
    await ctx.ra2(async (ra2) => {
        const load = new Function('p', 'return import(p)');
        const { ReportBug } = await load('/src/gui/screen/mainMenu/main/ReportBug.tsx');
        const { strings, messageBoxApi } = ra2.gameScreen;
        messageBoxApi.show(ReportBug({ discordUrl: 'https://discord.com', strings }), strings.get('GUI:OK'));
    });
    await dialog(page, '.message-box');
}
const one = (about, o) => ({ about, run: (a) => hud(a, o) });
// These pictures need no game assets that are still in work: a run does not wait for assets/game to be built.
export const assets = 'ui';
export default {
    hud: one('match interface, Allied, structures tab (no match behind it)', {}),
    'hud-soviet': one('match interface, Soviet, low power', { side: 'soviet' }),
    'hud-busy': one('Allied, vehicles tab: building, queued, on hold, ready, disabled items', { state: 'busy' }),
    'hud-busy-soviet': one('Soviet, vehicles tab with all item states', { side: 'soviet', state: 'busy' }),
    'hud-noradar': one('radar closed, crest on the cover', { radar: false }),
    'hud-noradar-soviet': one('radar closed, Soviet crest', { side: 'soviet', radar: false }),
    'hud-tooltip': { about: 'tooltip of a build picture', run: async ({ page, ctx }) => { await hud({ page, ctx }, {}); await hover(page, 53, 249); } },
    'hud-tooltip-soviet': { about: 'tooltip of a command bar button, Soviet', run: async ({ page, ctx }) => { await hud({ page, ctx }, { side: 'soviet' }); const h = await ctx.ra2((ra2) => ra2.uiScene.viewport); await hover(page, h.width - 360, h.height - 16); } },
    'hud-chat': { about: 'match over the network, a message is being typed', run: chat },
    'hud-victory': { about: 'end of a match, won', run: (a) => result(a, { side: 'allied', type: 2 }) },
    'hud-defeat': { about: 'end of a match, lost', run: (a) => result(a, { side: 'soviet', type: 3 }) },
    'bug-report': { about: 'box with the address for bug reports, over the in-match menu', run: bugReport },
    pointers: { about: 'all mouse pointers of the match, running', run: pointers },
    'hud-observer': one('observer or replay: statistics panel, no build list', { observer: true }),
    'game-menu': one('in-match menu, button page', { menu: 'home' }),
    'game-menu-soviet': one('in-match menu, Soviet', { menu: 'home', side: 'soviet' }),
    'game-menu-options': one('in-match menu, options', { menu: 'options' }),
    'game-menu-sound': one('in-match menu, volume', { menu: 'sound', side: 'soviet' }),
    'game-menu-keyboard': one('in-match menu, key bindings', { menu: 'keyboard' }),
    'game-menu-diplo': one('in-match menu, diplomacy page', { menu: 'diplo' }),
    'game-menu-diplo-mp': one('diplomacy page of a match over the network: chat, connection quality', { menu: 'diplo', online: true }),
    'game-menu-connection': one('waiting for a player whose connection is lost', { menu: 'connection', online: true, side: 'soviet' }),
    'game-menu-quit': one('in-match menu, abort question', { menu: 'quit', side: 'soviet' }),
};

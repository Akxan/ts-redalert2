// Proof that the display does not touch the simulation. The app stores a hash of the complete state every 300 ticks of a match and
// compares it during the playback of the recording; these scenarios fail when one differs.
// replay       the whole way of a player: match, quit, score, list of recordings, playback
// replay-old   plays _recording.json, a long match of three computer opponents recorded with the unchanged app. This also finds changes
//              that are the same in match and playback, but would break the recordings people have and network matches with older versions.
// replay-new   makes that file again (after changes to maps or rules of the harness): --ws <unchanged copy>
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY, MAPS, centerOn, setSpeed, startCell, startMatch, tools } from './game.mjs';
import { Screen, home, onScreen, press, settled, visible } from './menu.mjs';

const TICKS = 1530, SPEED = 12;

// A short match with real commands of the player: the construction vehicle unpacks, the first troops go into the base of the enemy, a power plant is built.
async function match({ page, ctx }) {
    await startMatch(ctx, { units: 10, enemy: { difficulty: 2 } });
    await tools(page);
    const enemy = await startCell(page, 1);
    const until = (what, fn, arg) => ctx.waitFor(fn, arg, what, 60000);
    await setSpeed(page, SPEED);
    await ctx.ra2((ra2) => { ra2.actionsApi.orderUnits(ra2.localPlayer.getOwnedObjects().filter((o) => /MCV/.test(o.name)).map((o) => o.id), 10); });
    await until('the construction yard', (ra2) => ra2.localPlayer.getOwnedObjects().some((o) => o.name === 'GACNST'));
    await ctx.ra2((ra2, cell) => { ra2.actionsApi.orderUnits(ra2.localPlayer.getOwnedObjects().filter((o) => o.isUnit?.()).map((o) => o.id), 4, cell.rx, cell.ry); }, enemy);
    await ctx.ra2((ra2) => { ra2.actionsApi.queueForProduction(0, 'GAPOWR', 2, 1); });
    await until('the power plant', (ra2) => ra2.localPlayer.production.getQueueForObject(ra2.game.rules.getBuilding('GAPOWR')).status === 3);
    await ctx.ra2((ra2) => {
        const yard = ra2.localPlayer.getOwnedObjects().find((o) => o.name === 'GACNST').tile, worker = ra2.game.getConstructionWorker(ra2.localPlayer);
        for (let r = 4; r < 8; r++) for (const [x, y] of [[r, 0], [0, r], [-r, 0], [0, -r], [r, r - 3], [-r, -2]]) {
            const tile = ra2.game.map.tiles.getByMapCoords(yard.rx + x, yard.ry + y);
            if (tile && worker.canPlaceAt('GAPOWR', tile, { normalizedTile: true })) return ra2.actionsApi.placeBuilding('GAPOWR', tile.rx, tile.ry);
        }
        throw new Error('no room for the power plant');
    });
    await until('the end of the match', (ra2, n) => ra2.game.currentTick >= n, TICKS);
}
// Compares the state with the hashes of a recording after every turn. (The app compares as well, but only writes a line into the console.)
const watchMarks = (page, screen, marks) => page.evaluate(`(() => {
    const { game, gameTurnMgr: turns } = ${screen}, marks = new Map(${JSON.stringify(marks)}.map((m) => [m.tick, m.hash])), turn = turns.doGameTurn.bind(turns);
    const seen = window.__marks = { equal: 0, wrong: [] };
    turns.doGameTurn = (time) => {
        const tick = game.currentTick, went = turn(time);
        if (marks.has(tick) && game.currentTick > tick) game.getHash() === marks.get(tick) ? seen.equal++ : seen.wrong.push(tick);
        return went;
    };
})()`);
async function replay({ page, ctx }) {
    await match({ page, ctx });
    // Quit, as with the button of the in-match menu.
    const first = await ctx.ra2((ra2) => {
        const g = ra2.gameScreen, lost = ra2.game.getCombatants().map((p) => p.getUnitsLost());
        window.__root = g.controller;
        g.menu.open();
        g.menu._onQuit.dispatch(g.menu);
        return { tick: ra2.game.currentTick, marks: g.replay.hashCheckpoints, commands: g.replay.actionRecords.length, lost };
    });
    if (first.marks.length < 5 || first.commands < 5) throw new Error('the match was not recorded: ' + JSON.stringify(first));
    await onScreen(ctx, Screen.Score);
    await settled(ctx);
    await visible(page, '.score-table');
    await ctx.ra2((ra2) => { ra2.mainMenuController.goToScreen(10, {}); });
    await onScreen(ctx, Screen.ReplaySelection);
    await settled(ctx);
    await visible(page, '.replay-list .list-item');
    await press(ctx, 0);
    const turn = 'window.__root.getCurrentScreen()?.gameTurnMgr?.replay && window.__root.getCurrentScreen()';
    await page.waitForFunction(`(() => { const s = ${turn}; return s && s.game?.currentTick > 5; })()`, undefined, { timeout: 60000 }).catch(() => { throw new Error('the playback did not start'); });
    await watchMarks(page, `(${turn})`, first.marks);
    await page.evaluate(`(() => { const s = ${turn}; s.game.desiredSpeed.value = 16 * s.baseSpeed; })()`);
    await page.waitForFunction(`(() => { const s = ${turn}; return s && s.replayEndHandled; })()`, undefined, { timeout: 60000 }).catch(() => { throw new Error('the playback did not reach its end'); });
    const second = await page.evaluate(`(() => { const s = ${turn}; return { tick: s.game.currentTick, stored: s.gameTurnMgr.replay.hashCheckpoints.length, ...window.__marks }; })()`);
    ctx.log(`match of ${first.tick} ticks with ${first.commands} commands, units lost ${first.lost.join(' and ')}; played back ${second.tick} ticks, state hashes: ${second.equal} the same, ${second.wrong.length} different`);
    if (second.wrong.length) throw new Error('the playback runs differently from the match, first noticed at tick ' + second.wrong[0]);
    if (second.equal !== first.marks.length) throw new Error(`only ${second.equal} of ${first.marks.length} state hashes were reached`);
    if (second.stored !== first.marks.length) throw new Error(`the recording holds ${second.stored} of ${first.marks.length} state hashes`);
    await ctx.sleep(400);
}
const FILE = new URL('./_recording.json', import.meta.url);
// The recording keeps the map it was played on, so work on the maps of the harness does not spoil it.
const MAP = new URL('./_recording.map', import.meta.url);
const lendMap = (page) => page.route(`**/cdn/maps/${MAPS.temperate}*`, (route) => route.fulfill({ path: fileURLToPath(MAP), contentType: 'application/octet-stream', headers: { 'Cross-Origin-Resource-Policy': 'same-origin' } }));
const LONG = 9001;
// Runs the match up to a tick, `perFrame` turns per picture, so the display takes part in everything. The display gets the time that
// belongs to the turns, otherwise the smoke of a whole minute would hang in the air at once. `each` is called before every turn.
// The loop of the app only draws meanwhile, and with `hold` afterwards too, so the match stands at exactly that tick.
const run = (page, screen, to, { each = 'null', perFrame = 10, hold = false } = {}) => page.evaluate(`new Promise((done, fail) => {
    const screen = ${screen}, turns = screen.gameTurnMgr, game = screen.game, each = ${each}, renderer = screen.renderer, turn = turns.doGameTurn;
    const clock = renderer.harnessClock ??= (() => { const update = renderer.update.bind(renderer), c = { ahead: 0 }; renderer.update = (time, ...rest) => update(time + c.ahead, ...rest); return c; })();
    const end = () => { if (!${hold}) turns.doGameTurn = turn; done(game.currentTick); };
    turns.doGameTurn = () => false;
    const step = () => {
        try {
            for (let i = 0; i < ${perFrame}; i++) {
                if (game.currentTick >= ${to} || game.status === 3) return end();
                each?.(game.currentTick);
                if (!turn.call(turns, performance.now())) return end();
                clock.ahead += turns.getTurnMillis();
            }
        }
        catch (e) { return fail(e); }
        requestAnimationFrame(step);
    };
    step();
})`);
const census = (page, screen) => page.evaluate(`${screen}.game.getCombatants().map((p) => ({ country: p.country?.name, objects: p.getOwnedObjects().length, lost: p.getUnitsLost(), credits: p.credits }))`);

// A player for the recording, runs in the page: unpacks, builds a base, trains troops and sends them off in groups. All through the
// command interface of the app, so the recording holds real commands of every kind.
function commander() {
    const ra2 = window.__ra2debug, { game, localPlayer: me, actionsApi: api } = ra2, rules = game.rules;
    const plan = ['GAPOWR', 'GAREFN', 'GAPILE', 'GAPILL', 'GAWEAP', 'GAPILL', 'GAPOWR', 'GAPILL', 'GAAIRC', 'NASAM', 'GAPILL', 'GAPOWR', 'ATESLA', 'GADEPT', 'GATECH', 'GAPOWR', 'ATESLA', 'GASPYSAT'];
    const troops = ['E1', 'E1', 'JUMPJET', 'E1', 'ENGINEER', 'E1', 'ADOG', 'GHOST'], tanks = ['CMIN', 'MTNK', 'CMIN', 'FV', 'MTNK', 'MTNK', 'SREF', 'MGTK'];
    const own = (test) => me.getOwnedObjects().filter((o) => test.test(o.name));
    const can = (item) => me.production.isAvailableForProduction(item), queueOf = (item) => me.production.getQueueForObject(item);
    const foes = () => game.getCombatants().filter((p) => p !== me && !game.alliances.areAllied(p, me));
    const spot = (name, yard) => {
        const worker = game.getConstructionWorker(me);
        for (let r = 3; r < 14; r++) for (let i = 0; i < 24; i++) {
            const at = game.map.tiles.getByMapCoords(yard.rx + Math.round(r * Math.cos(i / 24 * 2 * Math.PI)), yard.ry + Math.round(r * Math.sin(i / 24 * 2 * Math.PI)));
            if (at && worker.canPlaceAt(name, at, { normalizedTile: true })) return at;
        }
    };
    let next = 0, soldier = 0, tank = 0, sent = 0;
    return (tick) => {
        if (tick % 15) return;
        const yard = own(/^GACNST$/)[0];
        if (!yard) {
            const mcv = own(/^AMCV$/)[0];
            if (mcv && tick % 90 === 0) api.orderUnits([mcv.id], 10);
            return;
        }
        const wanted = plan[next] && rules.getBuilding(plan[next]);
        if (wanted) {
            const queue = queueOf(wanted);
            if (queue.status === 3) { const at = spot(wanted.name, yard.tile); if (at) { api.placeBuilding(wanted.name, at.rx, at.ry); next++; } }
            else if (queue.status === 0 && me.credits > 0) can(wanted) ? api.queueForProduction(queue.type, wanted.name, 2, 1) : tick % 600 === 0 && next++;
        }
        if (tick % 60 === 0) for (const [names, type, n] of [[troops, 3, soldier], [tanks, 7, tank]]) {
            const item = rules.getObject(names[n % names.length], type), queue = queueOf(item);
            if (queue.status === 0 && me.credits > 900) { if (can(item)) api.queueForProduction(queue.type, item.name, type, 1); type === 3 ? soldier++ : tank++; }
        }
        // every 80 seconds the troops go to one of the enemies, other commands in between
        if (tick % 1200 === 600) {
            const enemy = foes()[sent++ % foes().length], goal = enemy?.getOwnedObjects().find((o) => o.isBuilding())?.tile;
            const group = me.getOwnedObjects().filter((o) => o.isUnit?.() && !/^(AMCV|CMIN|ENGINEER)$/.test(o.name)).map((o) => o.id);
            if (goal && group.length) api.orderUnits(group, 4, goal.rx, goal.ry);
        }
        if (tick % 1200 === 0) { const dogs = own(/^(ADOG|ENGINEER)$/).map((o) => o.id); if (dogs.length) api.orderUnits(dogs, 0, yard.tile.rx + 6, yard.tile.ry + 7); }
        if (tick % 900 === 450) for (const o of me.getOwnedObjects()) if (o.isBuilding() && o.healthTrait?.health < 60) api.toggleRepairWrench(o.id);
        if (tick === 7200) { const pill = own(/^GAPILL$/)[0]; if (pill) api.sellBuilding(pill.id); }
    };
}
async function record({ page, ctx }) {
    if (ctx.opts.ws && execFileSync('git', ['-C', ctx.opts.ws, 'status', '--porcelain', '--', 'src', 'public', 'package.json']).length) throw new Error('replay-new records with the unchanged app only: this workspace has changes');
    const bot = (countryId, colorId) => ({ difficulty: 4, countryId, colorId });
    copyFileSync(new URL('../dist/maps/' + MAPS.temperate, import.meta.url), MAP);
    await lendMap(page);
    await startMatch(ctx, { credits: 10000, units: 6, color: 2, bots: [bot(COUNTRY.korea, 5), bot(COUNTRY.russia, 1), bot(COUNTRY.cuba, 3)] });
    const screen = 'window.__ra2debug.gameScreen';
    const ticks = await run(page, screen, LONG, { each: `(${commander})()`, hold: true });
    const players = await census(page, screen);
    const rec = await page.evaluate(`(() => { const r = ${screen}.replay; r.finish(${screen}.game.currentTick); return { text: r.serialize(), marks: r.hashCheckpoints, commands: r.actionRecords.length }; })()`);
    ctx.log(`recorded ${ticks} ticks with ${rec.commands} commands and ${rec.marks.length} state hashes: ` + players.map((p) => `${p.country} ${p.objects} objects, ${p.lost} units lost`).join('; '));
    if (ticks < 6000) throw new Error('the match was over too early');
    if (rec.marks.length < ticks / 300 - 1) throw new Error('state hashes are missing: ' + rec.marks.length);
    writeFileSync(FILE, JSON.stringify({ about: 'made by --scenario replay-new', ticks, players, ...rec }, null, 1) + '\n');
}
// Opens _recording.json in the replay screen: window.__old. Returns the file.
async function openOld({ page, ctx }) {
    if (!existsSync(FILE)) throw new Error('no recording yet: --ws <unchanged copy> --scenario replay-new');
    const old = JSON.parse(readFileSync(FILE, 'utf8'));
    await lendMap(page);
    await home(ctx);
    // The menu may be there before the screens of a match are.
    await page.waitForFunction(() => window.__ra2debug.mainMenuController.screens.get(1).rootController.screens.has(2));
    await page.evaluate(async ({ text, marks }) => {
        const { Replay } = await new Function('p', 'return import(p)')('/src/network/gamestate/Replay.ts');
        const replay = new Replay(), root = window.__ra2debug.mainMenuController.screens.get(1).rootController;
        replay.unserialize(text, { name: 'old recording', timestamp: Date.now() });
        replay.hashCheckpoints = marks;
        window.__old = root.screens.get(2);
        // The app compares a number made from its data files. The pictures of the harness are part of it, and they may change.
        replay.modHash = window.__old.engineModHash;
        root.goToScreen(2, { replay });
    }, old);
    await page.waitForFunction(() => window.__old.game?.currentTick > 3 || document.querySelector('.message-box'), undefined, { timeout: 60000 }).catch(() => { throw new Error('the playback did not start'); });
    const refused = await page.locator('.message-box').first().innerText({ timeout: 200 }).catch(() => '');
    if (refused) throw new Error('the app refuses the recording: ' + refused.replace(/\s+/g, ' ').slice(0, 160));
    await page.evaluate(() => { const ra2 = window.__ra2debug; ra2.replayScreen = window.__old; ra2.game = window.__old.game; ra2.localPlayer = undefined; });
    await tools(page);
    await watchMarks(page, 'window.__old', old.marks);
    return old;
}
async function playOld({ page, ctx }) {
    const old = await openOld({ page, ctx });
    const end = await run(page, 'window.__old', old.ticks, { hold: true });
    const players = await census(page, 'window.__old'), { equal, wrong } = await page.evaluate(() => window.__marks);
    const same = JSON.stringify(players) === JSON.stringify(old.players);
    ctx.log(`played ${end} ticks of the old recording, state hashes: ${equal} the same, ${wrong.length} different; objects and losses at the end ${same ? 'the same' : 'differ: ' + JSON.stringify(players)}`);
    if (wrong.length || !same || equal !== old.marks.length) throw new Error(`the simulation runs differently from the unchanged app, first noticed at tick ${wrong[0] ?? end}. If the unchanged copy fails as well, the rules or tiles of the harness have changed: make a new recording with replay-new`);
    await ctx.sleep(400);
}
// The same moment of the same match in every workspace, for pictures before and after a change. The minute before it runs with a picture
// for every turn, the last seconds at normal speed. --tick 7640 --cell 47,88 choose moment and place. The simulation stands still at that
// turn; with --frames or --perf the match goes on, so a measurement compares the same battle.
async function moment({ page, ctx }) {
    const tick = Number(ctx.opts.tick ?? 7640), [rx, ry] = (ctx.opts.cell ?? '47,88').split(',').map(Number), goesOn = !!(ctx.opts.frames || ctx.opts.perf);
    // Software rendering needs a third of a second for a picture: fewer of them on the way.
    const rush = ctx.opts.swiftshader || Number(ctx.opts.throttle) > 1 ? 6 : 1;
    await openOld({ page, ctx });
    await run(page, 'window.__old', tick - 900, { perFrame: 10 * rush });
    await centerOn(page, rx, ry);
    await run(page, 'window.__old', tick - 75, { perFrame: rush });
    await page.evaluate((end) => { const { game, gameTurnMgr: turns } = window.__old, turn = turns.doGameTurn.bind(turns); turns.doGameTurn = (time) => (end === null || game.currentTick < end) && turn(time); }, goesOn ? null : tick);
    await page.waitForFunction((n) => window.__old.game.currentTick >= n, tick, { timeout: 60000, polling: 'raf' });
    if (!goesOn) await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => { window.__old.gameAnimationLoop.stop(); done(); }))));
}
export default {
    replay: { about: 'match recorded, score, playback; fails when both run differently', timeout: 120000, run: replay },
    'replay-old': { about: 'plays a long match recorded with the unchanged app; fails when the simulation differs', timeout: 240000, run: playOld },
    'replay-new': { about: 'records the match for replay-old, unchanged workspace only', timeout: 240000, onlyByName: true, run: record },
    moment: { about: 'the same moment of the same battle in every workspace, for before and after pictures', timeout: 240000, run: moment },
};

// Helpers for everybody: a clock of our own, so that only wanted frames are drawn, minutes that pass at once, pictures and film strips. See README.md.
import * as G from '$WORK/lab/harness/scenarios/game.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
export { G };
export const env = (name, or) => process.env[name] ?? or;
export const OUT = env('OUT', '$WORK/lab/results/unsorted');
export const stopPump = (page) => page.evaluate(() => { window.__clock.isStopped = true; window.__clock.spent.length = 0; });
/** Lets the match go on without drawing, in pieces so that the page can answer. */
export async function run(page, seconds, step = 50) {
    for (let left = seconds * 1000; left > 0.01; left -= 4000) await page.evaluate(([ms, step]) => { window.__clock.run(ms, step); }, [Math.min(left, 4000), step]);
}
export const draw = (page, ms = 1) => page.evaluate((ms) => { window.__clock.frame(ms, true); }, ms);
/** The battlefield as it is drawn, straight from its canvas. @param crop [x, y, width, height] in pixels of the view */
export async function shot(page, path, crop) {
    const file = path.startsWith('/') ? path : `${OUT}/${path}`;
    mkdirSync(dirname(file), { recursive: true });
    const { data, ms } = await page.evaluate((crop) => {
        const { __clock: clock, __ra2debug: ra2 } = window, begin = clock.real();
        clock.frame(1, true); clock.frame(1, true);
        const v = ra2.worldScene.viewport, renderer = ra2.gameScreen.renderer, from = renderer.getCanvas(), ratio = from.width / renderer.getCanvas().clientWidth || 1;
        const [x, y, w, h] = crop ?? [0, 0, v.width, v.height], cut = document.createElement('canvas');
        cut.width = w * ratio; cut.height = h * ratio;
        cut.getContext('2d').drawImage(from, (v.x + x) * ratio, (v.y + y) * ratio, w * ratio, h * ratio, 0, 0, w * ratio, h * ratio);
        return { data: cut.toDataURL('image/png').slice(22), ms: Math.round(clock.real() - begin) };
    }, crop);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`picture ${file} (${ms} ms)`);
    return file;
}
/**
 * A film strip in one file: a picture at each of the given seconds after now. Nothing is drawn in between.
 * @param crop [x, y, width, height] in pixels of the view, @param scale of every picture in the strip
 * @param before Called with (i, seconds) before each picture, for the next blow or order
 */
export async function film(page, path, seconds, { crop, cols = 4, scale = 1, step = 33.3333, before } = {}) {
    const file = path.startsWith('/') ? path : `${OUT}/${path}`;
    mkdirSync(dirname(file), { recursive: true });
    let now = 0, spent = 0;
    for (const [i, at] of seconds.entries()) {
        if (at > now) await run(page, at - now, step);
        now = at;
        if (before) await before(i, at);
        spent += await page.evaluate(({ i, at, n, crop, cols, scale }) => {
            const { __clock: clock, __ra2debug: ra2 } = window, begin = clock.real();
            clock.frame(1, true); clock.frame(1, true);
            const v = ra2.worldScene.viewport, renderer = ra2.gameScreen.renderer, from = renderer.getCanvas(), ratio = from.width / from.clientWidth || 1;
            const [x, y, w, h] = crop ?? [0, 0, v.width, v.height], wide = Math.round(w * scale), high = Math.round(h * scale);
            if (!i) { const c = window.__strip = document.createElement('canvas'); c.width = (wide + 4) * Math.min(n, cols); c.height = (high + 4) * Math.ceil(n / cols); }
            const pen = window.__strip.getContext('2d'), left = (i % cols) * (wide + 4), top = Math.floor(i / cols) * (high + 4);
            pen.drawImage(from, (v.x + x) * ratio, (v.y + y) * ratio, w * ratio, h * ratio, left, top, wide, high);
            pen.fillStyle = '#000a'; pen.fillRect(left, top, 58, 16); pen.fillStyle = '#ffb42a'; pen.font = '12px monospace'; pen.fillText(at.toFixed(2) + ' s', left + 4, top + 12);
            return clock.real() - begin;
        }, { i, at, n: seconds.length, crop, cols, scale });
    }
    writeFileSync(file, Buffer.from(await page.evaluate(() => window.__strip.toDataURL('image/png').slice(22)), 'base64'));
    console.log(`film strip ${file} (${seconds.length} pictures, ${Math.round(spent)} ms of drawing)`);
    return file;
}
function install() {
    const ra2 = window.__ra2debug, t = window.__tools, b = ra2.battlefield3D, { vfx } = ra2.worldView, g = ra2.game;
    const weather = vfx.find('weather'), { director, ground } = weather;
    window.__kit = {
        b, vfx, terrain: vfx.find('terrain'), kinds: { clear: 0, cloudy: 1, rain: 2, storm: 3, fog: 4, snow: 5, sand: 6, gale: 7, hail: 8, blizzard: 9, ice: 10, heat: 11, shower: 12 },
        weather(kind, strength = 1, seconds = 0.001) {
            director.change(typeof kind === 'string' ? this.kinds[kind] : kind, strength, seconds);
            director.secondsLeft = 1e9; director.sunBreak = 0;
        },
        dry() { Object.assign(ground, { wetness: 0, snow: 0, ice: 0, hailstones: 0, drifts: 0, parched: 0 }); },
        zoom(z) { const c = ra2.worldScene.cameraZoom; c.setLimits?.(0.3, 24); c.setZoom(z); return c.getZoom(); },
        /** Changes to another quality (1 minimal .. 5 ultra) or view (0 models, 1 classic) during the match. */
        options({ quality, view }) {
            const { graphics } = ra2.worldView.generalOptions;
            if (quality) graphics.effects.value = quality;
            if (view !== undefined) graphics.view.value = view;
            this.b = ra2.battlefield3D;
            return [graphics.effects.value, graphics.view.value, vfx.ctx?.quality?.tier].join();
        },
        look(yaw, pitch) { ra2.worldScene.rig.look(yaw * Math.PI / 180, pitch === undefined ? undefined : pitch * Math.PI / 180); },
        centre(rx, ry, up = 0) {
            const { cameraPan, rig } = ra2.worldScene, tile = t.tile(rx, ry);
            cameraPan.setPanLimits?.({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 });
            cameraPan.setPan(rig.focusOn({ x: (rx + 0.5) * 256, y: (tile?.z ?? 0) * 104.5 + up, z: (ry + 0.5) * 256 }));
        },
        failed: () => vfx.slots.filter((s) => s.failed).map((s) => s.module.name),
        /** Match seconds that pass at once for everything but the match itself: nobody moves meanwhile. */
        pass(seconds) {
            const speed = g.speed.value; g.speed.value = 6;
            const step = 0.05 * 1.8, begin = window.__clock.real();
            let now = 0; vfx.lastTime = 0;
            for (let left = seconds; left > 0.0001; left -= step) vfx.advance(now += Math.min(50, left / 1.8 * 1000));
            vfx.lastTime = undefined; g.speed.value = speed;
            // The lying grass belongs to the 3D view and rises there.
            for (let left = Math.min(60, seconds); left > 0; left -= 1.2) this.b?.ground?.press?.update(1.2);
            return window.__clock.real() - begin;
        },
        /** The open meadow with the most grass around it, away from water, cliffs and trees. */
        meadow(reach = 9, from = 0) {
            const { ground } = vfx.ctx, map = g.map, isGood = (x, y) => { const c = map.tiles.getByMapCoords(x, y); return !!c && c.rampType === 0 && map.isWithinBounds(c) && ground.surfaces[y * ground.width + x] === 1; };
            const best = [];
            for (let y = reach; y < ground.height - reach; y += 2) for (let x = reach; x < ground.width - reach; x += 2) {
                if (!isGood(x, y)) continue;
                let n = 0; const z = map.tiles.getByMapCoords(x, y).z;
                for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) if (isGood(x + i, y + j) && map.tiles.getByMapCoords(x + i, y + j).z === z) n++;
                best.push([n, x, y]);
            }
            best.sort((a, b) => b[0] - a[0]);
            const out = [];
            for (const [n, rx, ry] of best) { if (out.every((o) => Math.hypot(o.rx - rx, o.ry - ry) > reach * 1.6)) out.push({ rx, ry, share: +(n / (2 * reach + 1) ** 2).toFixed(2) }); if (out.length > 7) break; }
            return out.slice(from);
        },
        /** Fields of the page at a place of the world. */
        cell(x, z) {
            const grid = this.terrain.grid, page = grid.pageAt?.(x, z);
            return page;
        },
    };
}
/** From the lobby that is open already. */
export async function startMatch(ctx, { map, country = 0, color = 2, start = 0, enemy = {}, credits = 25000, speed = 4, seed = 1700000000000 } = {}) {
    await ctx.ra2(async (ra2, o) => {
        const screen = ra2.mainMenuController.getCurrentScreen(), pre = screen.pregameController, file = await screen.mapFileLoader.load(o.map);
        pre.applyMapSelection({ gameMode: screen.gameModes.getById(1), mapName: o.map, changedMapFile: file });
        const opts = pre.getGameOpts();
        Object.assign(opts, { credits: o.credits, unitCount: 0, gameSpeed: o.speed, cratesAppear: false, shortGame: true, superWeapons: true });
        Object.assign(opts.humanPlayers[0], { countryId: o.country, colorId: o.color, startPos: o.start, teamId: -2 });
        const slot = opts.aiPlayers.findIndex(Boolean), one = { ...opts.aiPlayers[slot], difficulty: 2, countryId: 8, colorId: 1, startPos: (o.start + 1) % 4, teamId: -2, ...o.enemy };
        opts.aiPlayers = opts.aiPlayers.map(() => undefined);
        opts.aiPlayers[slot] = one;
        screen.rootController.createGame('0', o.seed, '', screen.playerName, opts, true, false, false, false, undefined);
    }, { map, country, color, start, enemy, credits, speed, seed });
    await ctx.waitFor((ra2) => ra2.game && ra2.worldScene && ra2.worldView?.vfx && ra2.game.currentTick > 5, null, 'the match', 240000);
}
/** A match on one of the test maps with nothing in view: a yard far away keeps the player in it. */
export async function begin({ page, ctx }, { map = 'temperate', spot, clear = 0, trees = true, side = 'allied', reveal = true } = {}) {
    await startMatch(ctx, { map: G.MAPS[map] ?? map, color: side === 'soviet' ? 1 : 2, country: side === 'soviet' ? G.COUNTRY.russia : G.COUNTRY.america, enemy: { countryId: side === 'soviet' ? 0 : 8, colorId: side === 'soviet' ? 2 : 1 } });
    await G.tools(page);
    if (reveal) await G.reveal(page);
    await page.evaluate(`(${install.toString()})()`);
    await page.evaluate(({ spot, clear, trees }) => {
        const t = window.__tools;
        for (const who of ['me', 'enemy']) for (const o of [...t.player(who).getOwnedObjects()]) t.game.unspawnObject(o);
        const l = t.game.map.startingLocations[1], m = t.game.map.startingLocations[2];
        t.spawn('GACNST', 'me', l.x, l.y);
        t.spawn('NACNST', 'enemy', m.x, m.y);
        if (spot && clear) t.clear(spot, clear, trees);
        if (spot) window.__kit.centre(spot.rx, spot.ry);
    }, { spot, clear, trees });
    await page.evaluate(() => { window.__kit.weather('clear', 0); window.__kit.dry(); });
    await stopPump(page);
}
export const kit = (page, method, ...args) => page.evaluate(([m, a]) => window.__kit[m](...a), [method, args]);
/** Runs fn(kit, tools, arg) in the page. */
export const ev = (page, fn, arg) => page.evaluate(`(${fn.toString()})(window.__kit, window.__tools, ${JSON.stringify(arg) ?? 'undefined'})`);
/** Minutes that pass at once, in pieces so that the page can answer. */
export async function pass(page, seconds) { let ms = 0; for (let left = seconds; left > 0.001; left -= 30) ms += await kit(page, 'pass', Math.min(30, left)); return ms; }
export const report = (page) => page.evaluate(() => { const { errors, spent } = window.__clock, s = [...spent].sort((a, b) => a - b); return { errors: [...new Set(errors)].slice(0, 5), frames: spent.length, median: +(s[s.length >> 1] ?? 0).toFixed(2), most: +(s.at(-1) ?? 0).toFixed(1), failed: window.__kit.failed(), tick: window.__tools.game.currentTick }; });
/** Vehicles that drive over the meadow one after another, all from a to b, where each of them leaves the map again. Returns the seconds it took. */
export async function drive(page, name, a, b, times = 1, { owner = 'me', gap = 2.4 } = {}) {
    await ev(page, () => { window.__column = { left: undefined, now: [] }; });
    let past = 0;
    for (; past < 25 + times * 6; past += 0.5) {
        const isDone = await ev(page, (k, t, { name, a, b, times, owner, gap }) => {
            const c = window.__column, far = (o, p) => Math.hypot(o.position.worldPosition.x / 256 - 0.5 - p.rx, o.position.worldPosition.z / 256 - 0.5 - p.ry);
            c.left ??= times;
            c.now = c.now.filter((id) => { const o = t.get(id); if (o && far(o, b) < 0.9) { t.game.unspawnObject(o); return false; } return !!o; });
            const last = c.now.length && t.get(c.now.at(-1));
            if (c.left > 0 && (!last || far(last, a) > gap)) {
                const o = t.spawn(name, owner, Math.round(a.rx), Math.round(a.ry), { facing: (Math.atan2(b.rx - a.rx, a.ry - b.ry) * 180 / Math.PI + 360) % 360, exact: true });
                t.order([o.id], 0, { rx: Math.round(b.rx), ry: Math.round(b.ry) });
                c.now.push(o.id); c.left--;
            }
            return !c.left && !c.now.length;
        }, { name, a, b, times, owner, gap });
        if (isDone) break;
        await run(page, 0.5);
    }
    await ev(page, (k, t) => { for (const id of window.__column.now) { const o = t.get(id); if (o) t.game.unspawnObject(o); } });
    return past;
}
/** Processor time in ms per frame of the page and of the process that draws, while the same picture is drawn n times. */
export async function cost(page, n = 6) {
    const machine = await page.context().browser().newBrowserCDPSession();
    const read = async () => { const { processInfo } = await machine.send('SystemInfo.getProcessInfo'), of = (type) => processInfo.filter((p) => p.type === type).reduce((sum, p) => sum + p.cpuTime, 0); return { page: of('renderer'), draw: of('GPU') }; };
    const frame = () => page.evaluate(() => { const { __clock: clock, __ra2debug: ra2 } = window; clock.frame(16, true); const c = document.createElement('canvas'); c.width = c.height = 1; c.getContext('2d').drawImage(ra2.gameScreen.renderer.getCanvas(), 0, 0, 1, 1); return c.getContext('2d').getImageData(0, 0, 1, 1).data[0]; });
    await frame(); await frame();
    const a = await read(); for (let i = 0; i < n; i++) await frame(); const b = await read();
    await machine.detach();
    return { page: +((b.page - a.page) * 1000 / n).toFixed(1), draw: +((b.draw - a.draw) * 1000 / n).toFixed(1) };
}

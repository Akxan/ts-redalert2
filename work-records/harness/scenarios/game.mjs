// In-match scenarios on the maps of assets/game, and helpers to set up any battle.
//   import { startMatch, spawnUnit, order, centerOn, setSpeed, waitTicks, destroy, reveal, buildBase } from './game.mjs';
// All helpers take the Playwright page. Owners: 'me', 'enemy', 'civ' or a player name.
export const MAPS = { temperate: 'mp03t4.map', snow: 'mp15s4.map', urban: 'mp33u4.map' };
export const COUNTRY = { america: 0, korea: 1, france: 2, germany: 3, britain: 4, libya: 5, iraq: 6, cuba: 7, russia: 8 };
export const ORDER = { move: 0, forceMove: 1, attack: 2, forceAttack: 3, attackMove: 4, guard: 5, guardArea: 6, capture: 7, occupy: 8, deploy: 10, stop: 11, cheer: 12, dock: 13, gather: 14, repair: 15, scatter: 16, enter: 17 };

// Runs once in the page after the match has started: window.__tools.
async function installTools() {
    const ra2 = window.__ra2debug, game = ra2.game;
    if (window.__tools?.game === game) return;
    const T = { Aircraft: 1, Building: 2, Infantry: 3, Vehicle: 7 }, SUB = [2, 4, 3];
    const all = () => game.getWorld().getAllObjects();
    const pan = (rx, ry) => {
        const ws = ra2.worldScene, t = game.map.tiles.getByMapCoords(Math.round(rx), Math.round(ry));
        // screen position of a cell: 30 px right / 15 px down per rx step, 30 left / 15 down per ry step, 15 px up per level
        const z = t?.z ?? 0;
        ws.cameraPan.setPan({ x: Math.floor((rx - ry) * 30), y: Math.floor((rx + ry + 1) * 15 - z * 15) });
    };
    const get = (id) => { const w = game.getWorld(); return id !== undefined && w.hasObjectId?.(id) !== false ? all().find((o) => o.id === id) : undefined; };
    const tools = window.__tools = {
        game, T, all, get,
        player(o = 'me') {
            const list = game.getAllPlayers();
            if (typeof o === 'object') return o;
            if (o === 'me') return ra2.localPlayer;
            if (o === 'civ' || o === 'neutral') return game.getCivilianPlayer();
            if (o === 'enemy') return list.find((p) => p !== ra2.localPlayer && p.isCombatant?.()) ?? list.find((p) => p.isAi);
            return list.find((p) => p.name === o) ?? list[o];
        },
        type(name) {
            const r = game.rules;
            for (const [k, sec] of [['Infantry', 'infantryRules'], ['Vehicle', 'vehicleRules'], ['Building', 'buildingRules'], ['Aircraft', 'aircraftRules']]) if (r[sec]?.has(name)) return T[k];
            for (const k of [T.Infantry, T.Vehicle, T.Aircraft, T.Building]) { try { if (r.hasObject(name, k)) return k; } catch { /* next */ } }
            throw new Error('unknown object ' + name);
        },
        tile: (rx, ry) => game.map.tiles.getByMapCoords(Math.round(rx), Math.round(ry)),
        // Nearest cell a unit can stand on.
        freeTile(rx, ry, rules, taken) {
            const land = game.map.terrain, infantry = rules.type === T.Infantry;
            for (let r = 0; r < 14; r++) {
                const ring = [];
                for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) ring.push([i, j]);
                ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
                for (const [i, j] of ring) {
                    const t = this.tile(rx + i, ry + j);
                    if (!t || (!game.map.mapBounds.isWithinBounds?.(t) && game.map.mapBounds.isWithinBounds)) continue;
                    if (taken?.has(t.rx + ':' + t.ry)) continue;
                    if (land.getPassableSpeed(t, rules.speedType, infantry, false) <= 0) continue;
                    if (game.map.getGroundObjectsOnTile(t).some((o) => !o.isSmudge?.() && !(o.isOverlay?.() && o.isTiberium?.()))) continue;
                    return t;
                }
            }
        },
        // Like ConstructionWorker.canPlaceAt, but the place may lie under the shroud (it lifts with the next tick only).
        hasRoom(name, tile) {
            const f = game.art.getObject(name, T.Building).foundation, rules = game.rules.getBuilding(name);
            for (let x = 0; x < f.width; x++) for (let y = 0; y < f.height; y++) {
                const t = this.tile(tile.rx + x, tile.ry + y);
                if (!t || !game.map.isWithinBounds(t)) return false;
                if (game.map.getGroundObjectsOnTile(t).some((o) => !o.isSmudge() && !(o.isBuilding() && o.rules.invisibleInGame))) return false;
                const land = game.rules.getLandRules(t.landType);
                if (rules.waterBound ? land.getSpeedModifier(4) <= 0 : t.rampType !== 0 || !land.buildable) return false;
            }
            return true;
        },
        spawn(name, owner, rx, ry, { type, facing, turret, veteran, health, sub, exact, ready = true } = {}) {
            const p = this.player(owner);
            type = typeof type === 'string' ? T[type[0].toUpperCase() + type.slice(1)] : type ?? this.type(name);
            if (type === T.Building) {
                const worker = game.getConstructionWorker(p);
                const f = game.art.getObject(name, type).foundation;
                let spot;
                for (let r = 0; r < 12 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let i = -r; i <= r && !spot; i++) {
                    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
                    const t = this.tile(rx + i, ry + j);
                    if (t && this.hasRoom(name, t)) spot = t;
                }
                if (!spot) throw new Error(`no room for ${name} (${f.width}x${f.height}) at ${rx},${ry}`);
                const [b] = worker.placeAt(name, spot, true);
                if (ready) b.setBuildStatus?.(1, game);
                if (health !== undefined) b.healthTrait.health = health;
                return b;
            }
            const rules = game.rules.getObject(name, type), unit = game.createUnitForPlayer(rules, p);
            const t = exact || type === T.Aircraft ? this.tile(rx, ry) : this.freeTile(rx, ry, rules);
            if (!t) throw new Error(`no place for ${name} near ${Math.round(rx)},${Math.round(ry)}`);
            if (type === T.Infantry) unit.position.subCell = sub ?? SUB[0];
            game.spawnObject(unit, t);
            if (facing !== undefined) { unit.direction = facing; if (unit.turretTrait) unit.turretTrait.facing = turret ?? facing; }
            if (veteran) unit.veteranTrait?.setVeteranLevel(veteran);
            if (health !== undefined) unit.healthTrait.health = health;
            return unit;
        },
        // Same way as a player's click: select, then order. Works for every player.
        order(ids, type, target, queue = false) {
            const list = (Array.isArray(ids) ? ids : [ids]).map(get).filter((o) => o?.isSpawned);
            const byOwner = new Map();
            for (const u of list) byOwner.set(u.owner, [...(byOwner.get(u.owner) ?? []), u.id]);
            for (const [owner, unitIds] of byOwner) {
                const sel = ra2.actionFactory.create(8);
                sel.player = owner; sel.unitIds = unitIds; sel.process();
                const a = ra2.actionFactory.create(9);
                a.player = owner; a.orderType = type; a.queue = queue;
                if (target !== undefined) {
                    const obj = get(target.id);
                    const t = obj?.tile ?? this.tile(target.rx, target.ry);
                    a.target = game.createTarget(obj, t);
                }
                a.process();
                if (owner === ra2.localPlayer) game.getUnitSelection().deselectAll();
            }
        },
        center: pan,
        // Real time speed as a factor: 1 = 15 ticks per second, 0 = stand still.
        speed(n) { game.desiredSpeed.value = n > 0 ? n : Number.EPSILON; if (game.speed.value < 0.001 && n > 0) ra2.gameScreen.gameTurnMgr.doGameTurn(performance.now()); },
        // Runs n ticks at once, without waiting for real time.
        step(n) { const mgr = (ra2.replayScreen ?? ra2.gameScreen).gameTurnMgr; for (let i = 0; i < n && game.status !== 3; i++) mgr.doGameTurn(performance.now()); return game.currentTick; },
        reveal() { if (ra2.localPlayer) game.mapShroudTrait.getPlayerShroud(ra2.localPlayer)?.revealAll(); },
        // Selection of the local player with its health bars; group = number of a control group
        select(ids, group) { const sel = game.getUnitSelection(); sel.deselectAll(); for (const id of ids) { const o = get(id); if (o) sel.addToSelection(o); } if (group !== undefined) sel.createGroup(group); },
        // Fires a superweapon at once: 0 nuke, 1 iron curtain, 2 lightning storm, 3 chronosphere, 5 paradrop, 6 American paradrop. Its structure must stand.
        superweapon(type, a, b, owner = 'me') {
            const p = this.player(owner), w = p.superWeaponsTrait.getAll().find((x) => x.rules.type === type); if (!w) throw new Error('no superweapon of type ' + type);
            w.chargeTicks = 0; w.status = 2; const act = ra2.actionFactory.create(12), tile = (t) => ({ x: Math.round(t.rx), y: Math.round(t.ry) });
            act.player = p; act.superWeaponType = type; act.tile = tile(a); if (b) act.tile2 = tile(b); act.process();
        },
        // Plays an effect animation at a cell, dx / dy in pixels
        async effect(name, at, dx = 0, dy = 0) { const { Coords } = await import('/src/game/Coords.ts'), q = this.px(at, dx, dy), t = this.tile(q.rx, q.ry); return Boolean(ra2.renderableManager.createTransientAnim(name, (an) => an.setPosition(Coords.tile3dToWorld(q.rx + 0.5, q.ry + 0.5, t?.z ?? 0)))); },
        // Soldiers of a side move into the nearest house that takes them. Returns the id of the house.
        garrison(owner, near, unit = 'E1', n = 5) {
            const dist = (o) => Math.hypot(o.tile.rx - near.rx, o.tile.ry - near.ry);
            const house = all().filter((o) => o.isBuilding?.() && o.garrisonTrait?.canBeOccupied() && !o.garrisonTrait.isOccupied() && !this.taken?.has(o.id)).sort((a, b) => dist(a) - dist(b))[0];
            if (!house) throw new Error('no house to occupy');
            (this.taken ??= new Set()).add(house.id);
            const f = house.art.foundation, ids = Array.from({ length: Math.min(n, house.rules.maxNumberOccupants) }, () => this.spawn(unit, owner, house.tile.rx + f.width, house.tile.ry + f.height).id);
            game.mapShroudTrait.getPlayerShroud(this.player(owner))?.revealAround(house.tile, 6); this.step(1); // an order at a house nobody sees is refused
            this.order(ids, 8, { id: house.id });
            return house.id;
        },
        // Takes trees, rocks and houses away around a cell. treesOnly: houses and ore mines stay.
        clear(c, r, treesOnly) {
            for (const o of [...all()]) if (o.tile && Math.hypot(o.tile.rx - c.rx, o.tile.ry - c.ry) <= r && (o.isTerrain?.() ? !treesOnly || !/^TIBTRE/.test(o.name) : !treesOnly && o.isBuilding?.() && !game.getCombatants().includes(o.owner))) game.unspawnObject(o);
        },
        crate(rx, ry) { const t = this.tile(rx, ry); if (t) game.crateGeneratorTrait.spawnRandomCrateAt(t, game, 3, false); },
        kill(id, killer) { const o = get(id); if (o && !o.isDestroyed) game.destroyObject(o, killer ? { player: this.player(killer) } : undefined); },
        damage(id, hp) { const o = get(id); if (o) o.healthTrait.health = hp; },
        // A production order as if the player had clicked the cameo n times.
        queue(name, n = 1, owner = 'me') {
            const p = this.player(owner), rules = game.rules.getObject(name, this.type(name)), a = ra2.actionFactory.create(10);
            a.player = p; a.queueType = p.production.getQueueForObject(rules).type; a.updateType = 0; a.item = rules; a.quantity = n;
            a.process();
        },
        // Pictures are easier to compose in pixels: (dx, dy) from the middle of the view around the cell c.
        px: (c, dx, dy) => ({ rx: c.rx + dx / 60 + dy / 30, ry: c.ry - dx / 60 + dy / 30 }),
        // list = [[name, dx, dy, opts], ...] in pixels around the cell c. Returns the ids.
        army(owner, c, list) {
            const ids = [];
            for (const [name, dx, dy, opts] of list) { const q = this.px(c, dx, dy); try { ids.push(this.spawn(name, owner, q.rx, q.ry, opts ?? {}).id); } catch (e) { console.warn('army: ' + e.message); } }
            return ids;
        },
        // Keeps two sides fighting: whoever falls is replaced at his old place and sent back into the fight.
        war(sides, every = 900) {
            clearInterval(this.warTimer);
            const slots = sides.flatMap((s) => s.list.map((l) => ({ s, l, id: undefined, wait: 0 })));
            sides.forEach((s) => s.ids?.forEach((id, i) => { slots.find((q) => q.s === s && q.l === s.list[i]).id = id; }));
            const go = (q) => { if (q.l[3]?.hold) return; const [dx, dy] = q.l[3]?.to ?? q.s.to; const t = this.px(q.s.at, dx, dy); try { this.order([q.id], 4, { rx: Math.round(t.rx), ry: Math.round(t.ry) }); } catch { /* structures take no orders */ } };
            slots.forEach(go);
            this.warTimer = setInterval(() => {
                if (game.status === 3 || game.speed.value < 0.001) return;
                for (const q of slots) {
                    const o = get(q.id);
                    if (o && o.isSpawned && !o.isDestroyed) { q.wait = 0; continue; }
                    if (q.l[3]?.once || ++q.wait < 3) continue;
                    q.wait = 0; q.id = this.army(q.s.owner, q.s.at, [q.l])[0];
                    if (q.id !== undefined) go(q);
                }
            }, every);
        },
        peace() { clearInterval(this.warTimer); clearInterval(this.doomTimer); },
        // Destroys the listed things one after another and puts them back later. opts.death: how a soldier dies (see DEATH)
        doom(owner, c, list, every = 320) {
            clearInterval(this.doomTimer);
            const at = list.map((l) => this.army(owner, c, [l])[0]); let i = 0;
            const back = Math.floor(list.length * 0.55);
            this.doomTimer = setInterval(() => {
                if (game.status === 3 || game.speed.value < 0.001) return;
                const j = i++ % list.length, o = get(at[j]), k = (j + back) % list.length;
                if (o && !o.isDestroyed) { if (list[j][3]?.death !== undefined) o.infDeathType = list[j][3].death; this.kill(at[j], 'me'); }
                const old = get(at[k]);
                if (!old || old.isDestroyed) at[k] = this.army(owner, c, [list[k]])[0];
            }, every);
        },
        ids: (owner, name) => all().filter((o) => o.isTechno?.() && (!owner || o.owner === tools.player(owner)) && (!name || name === o.name || (Array.isArray(name) && name.includes(o.name)))).map((o) => o.id),
        info: () => ({ tick: game.currentTick, objects: all().length, players: game.getAllPlayers().map((p) => ({ name: p.name, country: p.country?.name, credits: p.credits, owned: p.getOwnedObjects?.().length })) }),
    };
}
const call = (page, method, ...args) => page.evaluate(([m, a]) => { const r = window.__tools[m](...a); return r && typeof r === 'object' && 'id' in r ? r.id : r === undefined || r instanceof Object && !Array.isArray(r) && r.constructor !== Object ? null : r; }, [method, args]);

/** Adds the helpers to the running match. Call it once after startMatch. */
export const tools = (page) => page.evaluate(`(${installTools.toString()})()`);
/** Puts a unit or structure on the map, next to (rx, ry) when the place is taken. Returns its id. opts: facing (degrees), veteran 1|2, health 0..100, ready:false = show the build-up */
export const spawnUnit = (page, type, name, owner, rx, ry, opts = {}) => call(page, 'spawn', name, owner, rx, ry, { ...opts, type: type ?? undefined });
/** order(page, ids, ORDER.attackMove, { rx, ry }) or { id }. Same rules as for a click: an order the app does not allow (target under the shroud, no room to deploy) is ignored. */
export const order = (page, ids, type, target, queue = false) => call(page, 'order', ids, typeof type === 'string' ? ORDER[type] : type, target, queue);
export const centerOn = (page, rx, ry) => call(page, 'center', rx, ry);
/** 1 = normal (15 ticks per second), 4 = fastest, 0 = pause */
export const setSpeed = (page, n) => call(page, 'speed', n);
export const select = (page, ids, group) => call(page, 'select', ids, group);
/** SUPER.nuke etc.; the structure that carries the weapon must stand. at2 only for the chronosphere */
export const SUPER = { nuke: 0, iron: 1, storm: 2, chrono: 3, paradrop: 5, paradropAmerican: 6 };
export const superweapon = (page, type, at, at2, owner = 'me') => call(page, 'superweapon', typeof type === 'string' ? SUPER[type] : type, at, at2, owner);
/** Plays an animation of art.ini at a cell without any other consequence. */
export const effect = (page, name, at, dx = 0, dy = 0) => page.evaluate(([n, a, x, y]) => window.__tools.effect(n, a, x, y), [name, at, dx, dy]);
/** Up to n soldiers of `unit` (E1, E2) enter the house next to `near`; they need some 100 ticks for it. Returns the id of the house. */
export const garrison = (page, owner, near, unit, n) => call(page, 'garrison', owner, near, unit, n);
/** Runs n simulation ticks at once. For real time waiting use waitTicks. */
export const step = (page, n) => call(page, 'step', n);
export const waitTicks = async (page, n) => { const end = (await call(page, 'info')).tick + n; await page.waitForFunction((t) => window.__tools.game.currentTick >= t, end, { timeout: 120000, polling: 30 }); };
export const destroy = (page, id, killer = 'enemy') => call(page, 'kill', id, killer);
export const reveal = (page) => call(page, 'reveal');
/** Puts n of a unit or structure into the production queue of its owner, like clicks on the cameo. */
export const queue = (page, name, n = 1, owner = 'me') => call(page, 'queue', name, n, owner);
/** army(page, 'me', { rx, ry }, [['E1', dx, dy, opts], ...]): dx, dy in screen pixels around the cell. Returns the ids. */
export const army = (page, owner, at, list) => call(page, 'army', owner, at, list);
export const info = (page) => call(page, 'info');
export const idsOf = (page, owner, name) => call(page, 'ids', owner, name);

/** Starts a skirmish from the lobby. country and bots[].countryId from COUNTRY, start and startPos 0..3, colours 0 gold 1 red 2 blue 3 green 4 orange 5 sky 6 purple 7 pink.
 *  Bots: difficulty 2 stands still, 4 builds and attacks. observer: watch two or more bots. */
export async function startMatch(ctx, { map = MAPS.temperate, observer = false, country = 0, color = 0, start = 0, enemy = {}, bots, credits = 25000, units = 0, speed = 4, seed = 1700000000000 } = {}) {
    await ctx.run('skirmish');
    await ctx.ra2(async (ra2, o) => {
        // The app ends a match in its first tick when only computer players take part (README, known app problems).
        if (o.observer) {
            const { Game } = await import('/src/game/Game.ts'), check = Game.prototype.checkGameEndConditions;
            Game.prototype.checkGameEndConditions = function () { if (this.localPlayer?.isObserver && this.getCombatants().length > 1) this.updateDefeatedPlayers(this.getCombatants()); else check.call(this); };
        }
        const screen = ra2.mainMenuController.getCurrentScreen();
        const pre = screen.pregameController;
        const file = await screen.mapFileLoader.load(o.map);
        pre.applyMapSelection({ gameMode: screen.gameModes.getById(1), mapName: o.map, changedMapFile: file });
        const opts = pre.getGameOpts();
        Object.assign(opts, { credits: o.credits, unitCount: o.units, gameSpeed: o.speed, cratesAppear: false, shortGame: true, superWeapons: true });
        Object.assign(opts.humanPlayers[0], o.observer ? { countryId: -3, colorId: -2, startPos: -2, teamId: -3 } : { countryId: o.country, colorId: o.color, startPos: o.start, teamId: -2 });
        const slot = opts.aiPlayers.findIndex(Boolean), one = { ...opts.aiPlayers[slot], difficulty: 2, countryId: 5, colorId: 1, startPos: 1, teamId: -2 };
        const list = (o.bots ?? [o.enemy]).map((b, i) => ({ ...one, colorId: 1 + i, startPos: (o.start + (o.observer ? 0 : 1) + i) % 4, ...b }));
        opts.aiPlayers = opts.aiPlayers.map(() => undefined);
        list.forEach((b, i) => { opts.aiPlayers[slot + i] = b; });
        screen.rootController.createGame('0', o.seed, '', screen.playerName, opts, true, false, false, false, undefined);
    }, { map, observer, country, color, start, enemy, bots, credits, units, speed, seed });
    await ctx.waitFor((ra2) => ra2.game && ra2.worldScene && ra2.game.currentTick > 5, null, 'the match', 60000);
}
/** Cell of start position n (0..3): { rx, ry } */
export const startCell = (page, n) => page.evaluate((i) => { const l = window.__tools.game.map.startingLocations ?? window.__tools.game.map.getStartingLocations?.(); const s = l?.[i]; return s ? { rx: s.x ?? s.rx, ry: s.y ?? s.ry } : null; }, n);

// A finished base around a start position; [name, dx, dy] = top corner of the foundation.
export const BASES = {
    allied: [
        ['GACNST', -2, -3], ['GAPOWR', -8, -8], ['GAPOWR', -8, -5], ['GAPOWR', -8, -2], ['GAPOWR', -8, 1], ['GATECH', -4, -8], ['GAPILE', 0, -8], ['GAREFN', 4, -7], ['GAWEAP', -5, 4],
        ['GAAIRC', 4, -2], ['GADEPT', 4, 4], ['ATESLA', 10, -2], ['ATESLA', 9, 8], ['NASAM', -9, 5], ['NASAM', 9, -9], ['GAPILL', 3, 10], ['GAPILL', -4, 10], ['GTGCAN', -8, 8],
    ],
    soviet: [
        ['NACNST', -2, -3], ['NAPOWR', -9, -8], ['NAPOWR', -9, 4], ['NAPOWR', -9, -5], ['NAPOWR', -9, -2], ['NAPOWR', -9, 1], ['NATECH', -4, -9], ['NAHAND', 1, -8], ['NAREFN', 4, -7], ['NAWEAP', -5, 4],
        ['NARADR', 5, -2], ['NADEPT', 4, 4], ['TESLA', 10, -2], ['TESLA', 9, 8], ['NAFLAK', -9, 5], ['NAFLAK', 9, -9], ['NALASR', 3, 10], ['NALASR', -4, 10],
    ],
};
export async function buildBase(page, owner, side, rx, ry, { list = BASES[side], walls = true, ready = true } = {}) {
    return page.evaluate(({ owner, side, rx, ry, list, walls, ready }) => {
        const t = window.__tools, p = t.player(owner), ids = [];
        // the deployed or waiting construction vehicle goes first
        for (const o of [...p.getOwnedObjects()]) if (/^(AMCV|SMCV|GACNST|NACNST)$/.test(o.name)) t.game.unspawnObject(o);
        for (const [name, dx, dy] of list) ids.push(t.spawn(name, owner, rx + dx, ry + dy, { ready }).id);
        if (walls) {
            const w = side === 'soviet' ? 'NAWALL' : 'GAWALL';
            const put = (x, y) => { const c = t.tile(rx + x, ry + y); if (c && t.hasRoom(w, c)) t.game.getConstructionWorker(p).placeAt(w, c, true); };
            for (let i = -6; i <= 6; i++) if (Math.abs(i) > 1) { put(i, 10); put(10, i); }
        }
        return ids;
    }, { owner, side, rx, ry, list, walls, ready });
}
const home = async (page, n) => (await startCell(page, n)) ?? { rx: 40, ry: 40 };

// Every unit and structure lined up on flat ground around a start position, to judge the art.
const ZOO = {
    vehicles: [
        ['MTNK', 'FV', 'SREF', 'MGTK', 'TNKD', 'CMIN', 'AMCV', 'LCRF'],
        ['HTNK', 'APOC', 'TTNK', 'HTK', 'V3', 'HARV', 'SMCV', 'SAPC'],
        ['SHAD', 'ORCA', 'BEAG', 'ZEP', 'HIND', 'DTRUCK', 'DRON', 'LTNK'],
    ],
    civil: [
        ['CAR', 'TAXI', 'COP', 'EUROC', 'STANG', 'SUVB', 'SUVW', 'LIMO'],
        ['PICK', 'PTRUCK', 'WINI', 'BUS', 'TRUCKA', 'TRUCKB', 'PROPA', 'CONA'],
    ],
    infantry: [
        ['E1', 'ENGINEER', 'JUMPJET', 'GHOST', 'TANY', 'SPY', 'SNIPE', 'CLEG', 'ADOG', 'CCOMAND'],
        ['E2', 'SENGINEER', 'FLAKT', 'SHK', 'DOG', 'IVAN', 'DESO', 'TERROR', 'YURI', 'PTROOP'],
        ['CIVAN', 'YURIPR', 'CIV1', 'CIV2', 'CIV3', 'CIVA', 'CIVB', 'CIVC'],
    ],
};
async function zoo({ page, ctx }, { what = 'vehicles', facing = [110, 160], owner = 'me', map, start = 0, gap = 2.6, side = 'allied' } = {}) {
    await startMatch(ctx, { map, start, country: side === 'soviet' ? COUNTRY.russia : COUNTRY.america, color: side === 'soviet' ? 1 : 2 });
    await tools(page);
    await reveal(page);
    const h = await home(page, start);
    await page.evaluate(({ rows, h, facing, owner, gap }) => {
        const t = window.__tools;
        for (const o of [...t.player('me').getOwnedObjects()]) t.game.unspawnObject(o);
        t.spawn('GACNST', 'me', h.rx + 16, h.ry - 18); t.clear(h, 17);
        rows.forEach((row, j) => row.forEach((n, i) => {
            const a = (i - (row.length - 1) / 2) * gap, b = (j - (rows.length - 1) / 2) * gap * 1.25;
            try { t.spawn(n, owner, Math.round(h.rx + a + b), Math.round(h.ry - a + b), { facing: Array.isArray(facing) ? facing[i % facing.length] : facing, exact: true }); } catch (e) { console.warn('zoo: ' + n + ' ' + e.message); }
        }));
    }, { rows: ZOO[what], h, facing, owner, gap });
    await step(page, 2);
    await setSpeed(page, 0);
    await centerOn(page, h.rx, h.ry);
    await ctx.sleep(600);
}

// Shipyards and every ship on open water. [name, dx, dy] in pixels around the middle of the view
const FLEET = [
    ['GAYARD', -520, -40], ['NAYARD', 440, -60], ['DEST', -330, -170], ['AEGIS', -120, -170], ['CARRIER', 110, -160], ['DRED', 270, -90], ['VLAD', 60, 20], ['CRUISE', -190, -20],
    ['LCRF', -330, 100], ['SAPC', -230, 130], ['TUG', -120, 110], ['CDEST', 0, 130], ['HYD', 130, 120], ['SUB', 230, 90], ['DLPH', -60, 190], ['SQD', 130, 200],
];
async function navy({ page, ctx }, { facing = 135 } = {}) {
    await startMatch(ctx, { color: 2 }); await tools(page); await reveal(page);
    const c = await page.evaluate(({ list, facing }) => {
        const t = window.__tools, g = t.game, wet = (x, y) => { const c = t.tile(x, y); return Boolean(c && g.map.isWithinBounds(c) && g.map.terrain.getPassableSpeed(c, 4, false, false) > 0); };
        let best, score = -1;
        for (const { rx, ry } of g.map.tiles.getAll()) { let n = 0; for (const [name, dx, dy] of list) { const q = t.px({ rx, ry }, dx, dy); for (const [i, j] of /YARD/.test(name) ? [[0, 0], [3, 0], [0, 3], [3, 3]] : [[0, 0]]) n += wet(q.rx + i, q.ry + j); } if (n > score) { score = n; best = { rx, ry }; } }
        for (const o of [...t.player('me').getOwnedObjects()]) g.unspawnObject(o); t.spawn('GACNST', 'me', best.rx + 22, best.ry - 22);
        for (const [name, dx, dy] of list) { const q = t.px(best, dx, dy); try { t.spawn(name, 'me', q.rx, q.ry, { facing, exact: !/YARD/.test(name) }); } catch (e) { console.warn('navy: ' + e.message); } }
        return best;
    }, { list: FLEET, facing });
    await centerOn(page, c.rx, c.ry); await step(page, 5); await ctx.sleep(1900); await setSpeed(page, 0);
}

// Guards, vehicles and a harvester at work around the finished base; places in screen pixels around the start cell.
const LIFE = {
    allied: [
        ['E1', -60, 330], ['E1', -20, 345], ['E1', 20, 330], ['GHOST', 60, 345], ['SNIPE', 100, 330], ['ADOG', 140, 320], ['ENGINEER', -110, 325],
        ['MTNK', -230, 300], ['MTNK', -290, 270], ['MTNK', -350, 240], ['SREF', -180, 340], ['FV', -250, 370], ['MGTK', -310, 340], ['CMIN', 330, -90], ['SHAD', 400, 210],
    ],
    soviet: [
        ['E2', -60, 330], ['E2', -20, 345], ['E2', 20, 330], ['SHK', 60, 345], ['FLAKT', 100, 330], ['DOG', 140, 320], ['SENGINEER', -110, 325],
        ['HTNK', -230, 300], ['HTNK', -290, 270], ['APOC', -350, 240], ['TTNK', -180, 340], ['V3', -250, 370], ['HTK', -310, 340], ['HARV', 330, -90], ['ZEP', 420, 200],
    ],
};
const WORK = { allied: ['GAPOWR', ['E1', 5], ['MTNK', 3], ['ADOG', 1]], soviet: ['NAPOWR', ['E2', 5], ['HTNK', 3], ['DOG', 1]] };
async function base({ page, ctx }, { side = 'allied', country = side === 'soviet' ? COUNTRY.russia : COUNTRY.america, color = side === 'soviet' ? 1 : 2, map, start = 0, life = true, wait = 1800, turn = 160 } = {}) {
    await startMatch(ctx, { map, country, color, start });
    await tools(page);
    const h = await home(page, start);
    await buildBase(page, 'me', side, h.rx, h.ry);
    if (life) await page.evaluate(({ h, list, work, turn }) => {
        const t = window.__tools, ids = [];
        for (const l of list) { t.clear(t.px(h, l[1], l[2]), 2.4, true); ids.push(t.army('me', h, [[l[0], l[1], l[2], { facing: turn, ...l[3] }]])[0]); }
        const ore = t.all().filter((o) => o.isOverlay?.() && o.isTiberium?.()).map((o) => o.tile).sort((a, b) => Math.hypot(a.rx - h.rx, a.ry - h.ry) - Math.hypot(b.rx - h.rx, b.ry - h.ry))[0];
        for (const id of t.ids('me', ['CMIN', 'HARV'])) if (ore) t.order([id], 14, { rx: ore.rx, ry: ore.ry });
        for (const w of work) { const [n, k] = [].concat(w); try { t.queue(n, k ?? 1); } catch (e) { console.warn('queue: ' + e.message); } }
    }, { h, list: LIFE[side], work: WORK[side], turn });
    await step(page, 130);
    await centerOn(page, h.rx, h.ry);
    await ctx.sleep(wait); // the build-up pictures run in real time
    return h;
}

// Two armies in view, land and water, next to the bay of the temperate map. Losses are replaced, so the fight goes on
// as long as anybody wants to look or measure.
const BATTLE = {
    allied: [
        ['GAPOWR', -700, -300, { hold: true }], ['GAPOWR', -760, -200, { hold: true }], ['ATESLA', -330, -215, { hold: true }], ['GAPILL', -250, -90, { hold: true }],
        ['MTNK', -240, -210], ['MTNK', -300, -150], ['MTNK', -210, -140], ['SREF', -400, -190], ['SREF', -430, -120], ['FV', -350, -250], ['MGTK', -270, -270], ['TNKD', -330, -70],
        ['E1', -190, -240], ['E1', -170, -210], ['E1', -200, -190], ['E1', -160, -165], ['E1', -180, -130], ['E1', -210, -105], ['GHOST', -230, -240], ['TANY', -250, -180], ['SNIPE', -380, -150], ['CLEG', -300, -220], ['JUMPJET', -260, -300], ['JUMPJET', -230, -320], ['JUMPJET', -290, -330],
        ['DEST', -330, 120], ['DEST', -430, 210], ['AEGIS', -500, 110], ['DLPH', -220, 200], ['SHAD', -480, -260],
    ],
    soviet: [
        ['NANRCT', 660, -330, { hold: true }], ['NAPOWR', 680, -170, { hold: true }], ['TESLA', 330, -260, { hold: true }], ['NALASR', 250, -80, { hold: true }], ['NAFLAK', 390, -170, { hold: true }],
        ['HTNK', 200, -230], ['HTNK', 230, -170], ['HTNK', 190, -110], ['APOC', 290, -200], ['TTNK', 260, -260], ['V3', 460, -230], ['V3', 480, -150], ['HTK', 350, -110], ['DRON', 170, -150],
        ['E2', 130, -260], ['E2', 150, -230], ['E2', 120, -200], ['E2', 145, -175], ['E2', 125, -140], ['E2', 150, -110], ['SHK', 180, -200], ['SHK', 175, -270], ['FLAKT', 210, -290], ['FLAKT', 240, -140], ['DESO', 220, -70], ['IVAN', 190, -60],
        ['SUB', 250, 150], ['SUB', 330, 230], ['HYD', 210, 260], ['DRED', 470, 260], ['SQD', 120, 190], ['ZEP', 380, -330],
    ],
};
// Where the battle takes place on each map. flip -1: ships above, land below. sea moves the ships to the water (pixels).
const FIELDS = {
    [MAPS.temperate]: { at: { rx: 50, ry: 119 } },
    [MAPS.snow]: { at: { rx: 68, ry: 49 }, flip: -1, sea: [-400, 0] },
    [MAPS.urban]: { at: { rx: 98, ry: 95 }, flip: -1, sea: [50, -120], houses: [[-250, 120], [-60, 40], [330, 130], [200, 60]] },
};
const NAVAL = new Set(['DEST', 'AEGIS', 'CARRIER', 'DLPH', 'SUB', 'HYD', 'DRED', 'SQD']);
const place = (list, { flip = 1, sea }) => list.map(([n, dx, dy, o]) => (sea && NAVAL.has(n) ? [n, dx * 0.8 + sea[0], dy * flip + sea[1], o] : [n, dx, dy * flip, o]));
async function battle({ page, ctx }, { map = MAPS.temperate, field = FIELDS[map], warm = 4200, lists = BATTLE, side = 'allied' } = {}) {
    const at = field.at, middle = -180 * (field.flip ?? 1); lists = { allied: place(lists.allied, field), soviet: place(lists.soviet, field) };
    const own = side, other = side === 'allied' ? 'soviet' : 'allied', land = { allied: COUNTRY.america, soviet: COUNTRY.russia };
    await startMatch(ctx, { map, country: land[own], color: own === 'allied' ? 2 : 1, enemy: { countryId: land[other], colorId: own === 'allied' ? 1 : 2 }, credits: 50000 });
    await tools(page); await reveal(page); await centerOn(page, at.rx, at.ry);
    if (field.houses) {
        await page.evaluate(({ at, houses }) => { const t = window.__tools; houses.forEach(([dx, dy], i) => t.garrison(i % 2 ? 'enemy' : 'me', t.px(at, dx, dy), t.player(i % 2 ? 'enemy' : 'me').country.side === 0 ? 'E1' : 'E2')); }, { at, houses: field.houses });
        await step(page, 150);
    }
    await page.evaluate(({ at, lists, own, other, middle }) => {
        const t = window.__tools, mk = (owner, side, to) => { const s = { owner, at, list: lists[side], to }; s.ids = lists[side].map((l) => t.army(owner, at, [l])[0]); return s; };
        t.war([mk('me', own, own === 'allied' ? [170, middle] : [-170, middle]), mk('enemy', other, other === 'allied' ? [170, middle] : [-170, middle])]);
    }, { at, lists, own, other, middle });
    await ctx.sleep(warm);
}
// How soldiers die (InfDeathType of the app).
export const DEATH = { shot: 1, explode: 2, explodeAlt: 3, fire: 4, electro: 5, head: 6, nuke: 7 };
const DOOM = [
    ['HTNK', -330, 40], ['E1', -60, 110, { death: 4 }], ['GAPOWR', -430, -230], ['MTNK', -210, 90], ['E2', 0, 120, { death: 5 }], ['TESLA', -160, -190], ['V3', 80, 60], ['E1', 60, 130, { death: 7 }],
    ['NAREFN', 60, -330], ['APOC', 210, 40], ['E2', 120, 120, { death: 6 }], ['GAPILE', 330, -190], ['HARV', 350, 90], ['E1', 180, 140, { death: 3 }], ['NAPOWR', 180, -230], ['DRON', -120, 40], ['E2', 240, 150, { death: 1 }], ['GTGCAN', -300, -90],
];
async function destruction({ page, ctx }, { map = MAPS.temperate, start = 0, warm = 3300 } = {}) {
    await startMatch(ctx, { map, start, country: COUNTRY.america, color: 2, enemy: { countryId: COUNTRY.russia, colorId: 1 } });
    await tools(page); await reveal(page);
    const h = await home(page, start);
    await page.evaluate((h) => { const t = window.__tools; for (const o of [...t.player('me').getOwnedObjects()]) t.game.unspawnObject(o); t.spawn('GACNST', 'me', h.rx + 14, h.ry - 16); }, h);
    await centerOn(page, h.rx, h.ry);
    await page.evaluate(({ h, list }) => window.__tools.doom('enemy', h, list), { h, list: DOOM });
    await ctx.sleep(warm);
}
// Opens a page of the menu inside a running match, the way the buttons of the side bar do.
async function menuOver({ page, ctx }, pageName, opt) {
    await base({ page, ctx }, opt);
    await page.evaluate(async (name) => {
        const menu = window.__ra2debug.gameScreen.menu;
        if (name === 'diplo') return menu.openDiplo();
        menu.open();
        if (name === 'options') { await new Promise((r) => setTimeout(r, 300)); await menu.controller.pushScreen(4, { onQuit() { }, onObserve() { }, onCancel() { } }); }
    }, pageName);
    await ctx.sleep(900);
}
// Whole match in short: the enemy loses everything. stage 'popup' = the word over the battlefield, 'score' = the page after it
async function result({ page, ctx }, { won = true, stage = 'popup' } = {}) {
    await base({ page, ctx });
    await page.evaluate((won) => { const t = window.__tools; for (const o of [...t.player(won ? 'enemy' : 'me').getOwnedObjects()]) if (!o.isDestroyed) t.game.destroyObject(o, { player: t.player(won ? 'me' : 'enemy') }); }, won);
    await ctx.waitFor((ra2) => ra2.gameScreen?.gameEndHandled, null, 'the end of the match', 30000);
    if (stage === 'popup') return ctx.sleep(1500);
    await page.waitForFunction(() => document.querySelector('.score-form, .score-screen, [class*=score]'), null, { timeout: 30000 });
    await ctx.sleep(1800);
}
const RIVALS = [{ difficulty: 4, countryId: COUNTRY.america, colorId: 2 }, { difficulty: 4, countryId: COUNTRY.russia, colorId: 1 }, { difficulty: 4, countryId: COUNTRY.cuba, colorId: 3 }];
// Two bots that really play; ticks = how far the match has gone (900 = one minute at normal speed).
async function watch({ page, ctx }, { ticks = 5400, bots = RIVALS } = {}) {
    await startMatch(ctx, { observer: true, bots, credits: 10000 });
    await tools(page);
    await run(page, ticks);
    await toBattle(page);
    await ctx.sleep(1500);
}
const run = async (page, ticks) => { for (let i = 0; i < ticks; i += 300) await step(page, Math.min(300, ticks - i)); };
// Looks at the richest base.
const toBattle = (page) => page.evaluate(() => { const t = window.__tools, best = t.game.getCombatants().map((p) => p.getOwnedObjects().filter((o) => o.isBuilding())).sort((a, b) => b.length - a.length)[0] ?? []; if (!best.length) return; const m = (k) => best.reduce((s, b) => s + b.tile[k], 0) / best.length; t.center(m('rx') + 1, m('ry') + 1); });
// Records a real match of the player against a bot, then plays the recording in the replay screen.
async function replay({ page, ctx }, { ticks = 3600, watchFrom = 2700 } = {}) {
    await startMatch(ctx, { bots: [RIVALS[1]], country: COUNTRY.america, color: 2 });
    await tools(page);
    // orders of the player go through the queue of the app, so they are part of the recording
    await page.evaluate(() => {
        const t = window.__tools, ra2 = window.__ra2debug, mcv = t.player('me').getOwnedObjects().find((o) => /MCV/.test(o.name));
        const sel = ra2.actionFactory.create(8); sel.unitIds = [mcv.id]; sel.player = ra2.localPlayer; ra2.actionQueue.push(sel);
        const dep = ra2.actionFactory.create(9); dep.orderType = 10; dep.queue = false; dep.player = ra2.localPlayer; dep.target = t.game.createTarget(mcv, mcv.tile); ra2.actionQueue.push(dep);
    });
    await run(page, ticks);
    await page.evaluate(async () => {
        const { Replay } = await import('/src/network/gamestate/Replay.ts'), ra2 = window.__ra2debug, screen = ra2.gameScreen, rec = screen.replay; rec.finish(screen.game.currentTick);
        const copy = new Replay(); copy.unserialize(rec.serialize(), { name: rec.name, timestamp: Date.now() });
        window.__root = screen.controller; const next = window.__root.screens.get(2); ra2.replayScreen = undefined; ra2.game = undefined;
        await screen.controller.goToScreen(2, { replay: copy }); window.__next = next;
    });
    await page.waitForFunction(() => window.__next?.gameTurnMgr && window.__next.game?.currentTick > 3, null, { timeout: 60000 });
    await page.evaluate(() => { const ra2 = window.__ra2debug; ra2.replayScreen = window.__next; ra2.game = window.__next.game; ra2.localPlayer = undefined; });
    await tools(page);
    await run(page, watchFrom);
    await toBattle(page);
    await ctx.sleep(1500);
}
// Counts the effect animations by name, so that a picture can wait for one: seenAnim(page, 'WCLBOLT', 3).
export const watchAnims = (page) => page.evaluate(() => {
    if (window.__anims) return;
    const seen = window.__anims = {}, rm = window.__ra2debug.renderableManager, make = rm.createTransientAnim;
    rm.createTransientAnim = function (name, fn) { const n = String(name?.name ?? name).toUpperCase(); seen[n] = (seen[n] ?? 0) + 1; return make.call(this, name, fn); };
});
export const seenAnim = (page, start, n = 1) => page.waitForFunction(([s, k]) => Object.entries(window.__anims).reduce((c, [name, i]) => c + (name.startsWith(s) ? i : 0), 0) >= k, [start, n], { timeout: 60000, polling: 20 });
// Superweapons on an enemy base.
async function strike({ page, ctx }, { type, building, side = 'allied', wait = 4000, ticks = 0, on = 'enemy', until, skipTo, target = { dx: 2, dy: 1 } } = {}) {
    await startMatch(ctx, { country: side === 'soviet' ? COUNTRY.russia : COUNTRY.america, color: side === 'soviet' ? 1 : 2, enemy: { countryId: side === 'soviet' ? COUNTRY.america : COUNTRY.russia, colorId: side === 'soviet' ? 2 : 1 } });
    await tools(page); await reveal(page);
    const h = await home(page, 0), far = await home(page, 2), away = side === 'soviet' ? 'allied' : 'soviet', power = side === 'soviet' ? 'NAPOWR' : 'GAPOWR';
    await page.evaluate((o) => {
        const t = window.__tools; for (const u of [...t.player('me').getOwnedObjects()]) t.game.unspawnObject(u);
        for (const [n, dx, dy] of [[o.yard, -2, -3], [o.power, -8, -8], [o.power, -8, -4], [o.power, -8, 0], [o.power, -8, 4], [o.building, 4, 2]]) t.spawn(n, 'me', o.far.rx + dx, o.far.ry + dy);
    }, { far, building, power, yard: side === 'soviet' ? 'NACNST' : 'GACNST' });
    const mine = on === 'me';
    await buildBase(page, mine ? 'me' : 'enemy', mine ? side : away, h.rx, h.ry, { list: BASES[mine ? side : away].slice(1) });
    await page.evaluate(({ h, list, owner }) => window.__tools.army(owner, h, list), { h, list: LIFE[mine ? side : away].filter(([n]) => !/ZEP|SHAD|MIN|HARV/.test(n)).map(([n, x, y]) => [n, x + 180, y - 260]), owner: mine ? 'me' : 'enemy' });
    await centerOn(page, h.rx, h.ry); await step(page, 30); await ctx.sleep(1800);
    if (skipTo || Array.isArray(until)) await watchAnims(page);
    await superweapon(page, type, { rx: h.rx + target.dx, ry: h.ry + target.dy }, type === 'chrono' ? { rx: h.rx + 13, ry: h.ry - 2 } : undefined);
    if (ticks) await step(page, ticks);
    if (skipTo) await page.evaluate((n) => { const t = window.__tools; for (let i = 0; i < 4000 && !window.__anims[n]; i++) t.step(1); }, skipTo);
    if (typeof until === 'function') await page.waitForFunction(until, null, { timeout: 60000, polling: 20 });
    else if (until) await seenAnim(page, until[0], until[1]);
    await ctx.sleep(wait);
}
// Every effect of the rules side by side, each one repeated. what = part of the list
const EFFECTS = {
    blast: ['TWLT026', 'TWLT036', 'TWLT050', 'TWLT070', 'TWLT100', 'S_BANG24', 'S_BANG34', 'S_BANG48', 'S_BRNL30', 'S_BRNL58', 'S_CLSN22', 'S_CLSN42', 'S_CLSN58', 'S_TUMU42', 'S_TUMU60', 'EXPLOSML', 'EXPLOMED', 'EXPLOLRG', 'XGRYMED1', 'VTEXPLOD', 'KTSTLEXP', 'CRIVEXP', 'BRRLEXP1', 'MININUKE', 'PIFFPIFF', 'SMKPUFF', 'TSTIMPCT', 'H2O_EXP1'],
    magic: ['WARPOUT', 'WARPAWAY', 'CHRONOFD', 'CHRONOSK', 'IRONBLST', 'IRONFX', 'EMP_FX01', 'RING1', 'RING', 'YURICNTL', 'BEACON', 'MONEY', 'ARMOR', 'FIREPOWR', 'SPEED', 'VETERAN', 'HEALALL', 'REVEAL', 'FIRE01', 'FIRE02', 'FIRE03', 'ELECTRO', 'NUKEDIE', 'YURIDIE', 'V3TAKOFF', 'GCMUZZLE', 'VTMUZZLE', 'TWNK1'],
};
async function effects({ page, ctx }, { what = 'blast', every = 1900, wait = 2500 } = {}) {
    await startMatch(ctx, {}); await tools(page); await reveal(page);
    const h = await home(page, 0); await centerOn(page, h.rx, h.ry);
    await page.evaluate(({ h, list, every }) => {
        const t = window.__tools; for (const o of [...t.player('me').getOwnedObjects()]) t.game.unspawnObject(o); t.spawn('GACNST', 'me', h.rx + 16, h.ry - 18);
        for (const [dx, dy] of [[-60, 215], [40, 265], [140, 215]]) { const q = t.px(h, dx, dy); t.crate(q.rx, q.ry); }
        list.forEach((n, i) => { const x = ((i % 7) - 3) * 190, y = (Math.floor(i / 7) - 1.5) * 215 + 40, go = () => t.effect(n, h, x, y).catch((e) => console.warn('effect ' + n + ': ' + e.message)); setTimeout(() => { go(); setInterval(go, every); }, (i % 7) * 60); });
    }, { h, list: EFFECTS[what], every });
    await ctx.sleep(wait);
}
const ALL_STRUCTURES = {
    allied: [['GACNST', 'GAPOWR', 'GAPILE', 'GAREFN', 'GAWEAP'], ['GAAIRC', 'GATECH', 'GADEPT', 'GAOREP', 'GASPYSAT'], ['GAPILL', 'NASAM', 'ATESLA', 'GTGCAN', 'GAGAP'], ['GAWEAT', 'GACSPH', 'AMRADR']],
    soviet: [['NACNST', 'NAPOWR', 'NAHAND', 'NAREFN', 'NAWEAP'], ['NARADR', 'NATECH', 'NADEPT', 'NANRCT', 'NACLON'], ['NALASR', 'NAFLAK', 'TESLA', 'NAPSIS'], ['NAMISL', 'NAIRON']],
};
async function structures({ page, ctx }, { side = 'allied', health } = {}) {
    await startMatch(ctx, { country: side === 'soviet' ? COUNTRY.russia : COUNTRY.america, color: side === 'soviet' ? 1 : 2, start: 0 });
    await tools(page); await reveal(page);
    const h = await home(page, 0);
    await page.evaluate(({ h, rows, health }) => {
        const t = window.__tools; for (const o of [...t.player('me').getOwnedObjects()]) t.game.unspawnObject(o);
        rows.forEach((row, j) => row.forEach((n, i) => { const q = t.px(h, (i - (row.length - 1) / 2) * 250, (j - (rows.length - 1) / 2) * 205 - 40); t.clear(q, 5); try { t.spawn(n, 'me', q.rx - 1, q.ry - 1, { health }); } catch (e) { console.warn('zoo: ' + e.message); } }));
    }, { h, rows: ALL_STRUCTURES[side], health });
    await step(page, 20); await centerOn(page, h.rx, h.ry); await ctx.sleep(1900);
}
// A group is selected and has just been sent off; a structure waits for its place under the mouse.
async function select_({ page, ctx }) {
    const h = await base({ page, ctx }, {});
    const ids = await idsOf(page, 'me', ['MTNK', 'SREF', 'FV', 'E1', 'GHOST']);
    await select(page, ids, 1); await order(page, ids, ORDER.move, { rx: h.rx + 6, ry: h.ry + 15 }); await select(page, ids, 1);
    await page.evaluate((h) => window.__tools.effect('RING', { rx: h.rx + 6, ry: h.ry + 15 }), h); await ctx.sleep(420);
}
// Everything the app writes into the battlefield: health bars in three colours, ranks, group numbers, freight and passengers,
// soldiers in a house, repair, assembly point, first factory, planned way, beacon, bomb, mind control, the mark for somebody behind a structure.
async function markers({ page, ctx }) {
    const h = await base({ page, ctx }, { wait: 0 });
    await page.evaluate((h) => {
        const t = window.__tools, g = t.game, me = t.player('me'), own = (n) => me.getOwnedObjects().filter((o) => o.name === n), at = (dx, dy) => { const q = t.px(h, dx, dy); return t.tile(q.rx, q.ry); };
        [[100, 1], [46, 2], [18, 0]].forEach(([hp, rank], i) => { const o = own('MTNK')[i]; o.healthTrait.health = hp; if (rank) o.veteranTrait?.setVeteranLevel(rank); });
        own('SREF')[0].veteranTrait?.setVeteranLevel(2); own('E1')[0].veteranTrait?.setVeteranLevel(1); own('E1')[1].healthTrait.health = 40; own('GHOST')[0].veteranTrait?.setVeteranLevel(2);
        own('CMIN')[0].harvesterTrait.addBails(0, 11); own('CMIN')[0].harvesterTrait.addBails(1, 6);
        const boat = t.spawn('LCRF', 'me', at(-330, 420).rx, at(-330, 420).ry, { facing: 90 }); for (const n of ['E1', 'E1', 'ENGINEER', 'MTNK']) boat.transportTrait.units.push(g.createUnitForPlayer(g.rules.getObject(n, t.type(n)), me));
        const way = own('GAWEAP')[0]; way.rallyTrait.changeRallyPoint(at(-330, 150), way, g);
        for (const [n, hp] of [['GATECH', 62], ['GAREFN', 38]]) { const o = own(n)[0]; o.healthTrait.health = hp; o.autoRepairTrait.setDisabled(false); }
        const yuri = t.spawn('YURI', 'me', at(-430, 60).rx, at(-430, 60).ry), slave = t.spawn('HTNK', 'enemy', at(-530, 20).rx, at(-530, 20).ry, { facing: 90 }); yuri.mindControllerTrait.control(slave, g);
        own('GADEPT')[0].tntChargeTrait?.setCharge(500, g.currentTick, { player: me });
        const back = own('GACNST')[0].tile; t.spawn('E1', 'me', back.rx - 1, back.ry - 1);
        const house = t.spawn('CAHSE02', 'civ', at(330, 330).rx, at(330, 330).ry); house && t.garrison('me', house.tile, 'E1', 3);
    }, h);
    await step(page, 90);
    await page.evaluate((h) => {
        const t = window.__tools, g = t.game, ra2 = window.__ra2debug, me = t.player('me'), of = (...n) => me.getOwnedObjects().filter((o) => n.includes(o.name)), at = (dx, dy) => { const q = t.px(h, dx, dy); return t.tile(q.rx, q.ry); }, ids = (l) => l.map((o) => o.id);
        const tanks = of('MTNK', 'SREF', 'FV'), plan = ra2.gameScreen.playerUi.planningMode; t.select(ids(tanks), 2);
        plan.enter(); plan.updateSelection(tanks); for (const [dx, dy] of [[-60, 250], [150, 330], [420, 290]]) plan.pushOrder(0, g.createTarget(undefined, at(dx, dy)), false);
        const taken = t.all().filter((o) => o.isBuilding?.() && o.garrisonTrait?.isOccupied() && o.owner === me);
        t.select(ids([...tanks, ...of('E1', 'GHOST', 'ADOG', 'CMIN', 'LCRF', 'SHAD', 'YURI', 'HTNK', 'GAWEAP', 'GAPILE', 'GATECH', 'GAREFN', 'ATESLA'), ...taken]));
        const act = ra2.actionFactory.create(13), b = at(-190, 105); act.player = me; act.tile = { x: b.rx, y: b.ry }; act.process();
    }, h);
    await ctx.sleep(2300);
}
// A column crosses the wooden bridge; the part behind it is blown up.
async function bridge({ page, ctx }, { map = MAPS.temperate } = {}) {
    await startMatch(ctx, { map, color: 2 }); await tools(page); await reveal(page);
    const b = await page.evaluate(() => {
        const t = window.__tools, l = t.all().filter((o) => o.isOverlay?.() && o.isBridge() && !o.isBridgePlaceholder()), x = l.map((o) => o.tile.rx), y = l.map((o) => o.tile.ry), alongX = Math.max(...x) - Math.min(...x) > Math.max(...y) - Math.min(...y);
        const line = l.sort((p, q) => (alongX ? p.tile.rx - q.tile.rx : p.tile.ry - q.tile.ry)), at = (o, d) => ({ rx: o.tile.rx + (alongX ? d : 1), ry: o.tile.ry + (alongX ? 1 : d) }), first = line[0], last = line.at(-1);
        const ids = ['MTNK', 'MTNK', 'SREF', 'E1', 'E1', 'FV'].map((n, i) => { const c = at(first, -2 - i * 1.6); return t.spawn(n, 'me', c.rx, c.ry, { facing: alongX ? 135 : 225 }).id; });
        ids.forEach((id, i) => { const c = at(last, 9 - i * 1.4); t.order(id, 0, { rx: Math.round(c.rx), ry: Math.round(c.ry) }); });
        const m = line[line.length >> 1]; return { rx: m.tile.rx + 0.5, ry: m.tile.ry + 0.5, ids, second: line[2].id, line: line.map((o) => [o.tile.rx, o.tile.ry]), alongX };
    });
    await centerOn(page, b.rx, b.ry);
    // until the last one has left the part that is going to break
    await page.evaluate((b) => { const t = window.__tools, k = b.alongX ? 'rx' : 'ry', edge = b.line[4][b.alongX ? 0 : 1]; for (let i = 0; i < 900 && b.ids.some((id) => { const o = t.get(id); return o && o.tile[k] < edge; }); i++) t.step(1); }, b);
    await ctx.sleep(900); await destroy(page, b.second); await ctx.sleep(700);
}
async function placing({ page, ctx }) {
    const h = await base({ page, ctx }, {});
    await page.evaluate(() => { const t = window.__tools, q = t.player('me').production.getAllQueues().find((x) => x.type === 0); for (let i = 0; i < 3000 && q.status !== 3; i++) t.step(1); });
    await ctx.sleep(200);
    await page.evaluate((h) => { const ui = window.__ra2debug.gameScreen.playerUi, q = window.__tools.player('me').production.getAllQueues().find((x) => x.type === 0); ui.placementMode.setBuilding(q.getFirst().rules); ui.worldInteraction.setMode(ui.placementMode); }, h);
    const box = await page.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return { x: c.x, y: c.y, w: c.width, h: c.height }; });
    for (let i = 0; i < 6; i++) { await page.mouse.move(box.x + box.w * 0.45 + 150 + i * 6, box.y + box.h * 0.5 + 190 + i * 3); await ctx.sleep(60); }
    await ctx.sleep(400);
}
// Proves every exported helper against the running match. Run it after changes to the app or to this file.
async function selfcheck({ page, ctx }) {
    await startMatch(ctx, { color: 2, enemy: { countryId: COUNTRY.russia, colorId: 1 } }); await tools(page);
    const h = await startCell(page, 0), failed = [], near = (a, b, r) => Math.hypot(a.rx - b.rx, a.ry - b.ry) <= r;
    const check = (what, good, more = '') => { ctx.log(`${good ? 'ok  ' : 'BAD '} ${what}${more === '' ? '' : ': ' + more}`); if (!good) failed.push(what); };
    const look = (id) => page.evaluate((i) => { const o = window.__tools.get(i); return o ? { name: o.name, rx: o.tile.rx, ry: o.tile.ry, health: o.healthTrait?.health, owner: o.owner?.name, facing: o.direction, garrison: o.garrisonTrait?.units.length } : null; }, id);
    const names = await page.evaluate(() => ({ me: window.__tools.player('me').name, enemy: window.__tools.player('enemy').name })), tick = async () => (await info(page)).tick;
    // spawnUnit
    const tank = await spawnUnit(page, 'vehicle', 'MTNK', 'me', h.rx + 5, h.ry + 5, { facing: 90, health: 60 }), t0 = await look(tank);
    check('spawnUnit: vehicle at its place with facing, health, owner', t0?.name === 'MTNK' && near(t0, { rx: h.rx + 5, ry: h.ry + 5 }, 1.5) && t0.facing === 90 && t0.health === 60 && t0.owner === names.me, JSON.stringify(t0));
    const yard = await spawnUnit(page, 'building', 'NACNST', 'enemy', h.rx + 12, h.ry + 12), y0 = await look(yard); check('spawnUnit: structure of the enemy', y0?.name === 'NACNST' && y0.owner === names.enemy);
    const heli = await spawnUnit(page, 'aircraft', 'ORCA', 'me', h.rx, h.ry + 6); check('spawnUnit: aircraft', (await look(heli))?.name === 'ORCA');
    check('spawnUnit: a ship has no place on land', await spawnUnit(page, 'vehicle', 'DEST', 'me', h.rx, h.ry).then(() => false, (e) => /no place/.test(e.message)));
    check('idsOf', (await idsOf(page, 'me', 'MTNK')).includes(tank) && !(await idsOf(page, 'enemy', 'MTNK')).includes(tank));
    // time
    await setSpeed(page, 0); await ctx.sleep(150); const b = await tick(); await ctx.sleep(700); check('setSpeed 0: time stands still', (await tick()) === b);
    await step(page, 100); check('step: exactly 100 ticks', (await tick()) === b + 100, `${(await tick()) - b}`);
    await setSpeed(page, 4); const fast = await page.evaluate(async () => { const g = window.__tools.game, t = performance.now(), n = g.currentTick; await new Promise((r) => setTimeout(r, 1500)); return ((g.currentTick - n) * 1000) / (performance.now() - t); });
    check('setSpeed 4: up to 60 ticks per second', fast > 20 && fast < 66, fast.toFixed(0)); await setSpeed(page, 1); // a busy machine gets fewer done
    const d = await tick(); await waitTicks(page, 20); const w = (await tick()) - d; check('waitTicks: at least 20 ticks later', w >= 20, `${w}`);
    // orders
    await order(page, tank, ORDER.move, { rx: h.rx - 4, ry: h.ry + 9 }); await step(page, 220); const t1 = await look(tank); check('order move', near(t1, { rx: h.rx - 4, ry: h.ry + 9 }, 1.5), `${t1.rx},${t1.ry}`);
    const prey = await spawnUnit(page, 'vehicle', 'HARV', 'enemy', h.rx - 1, h.ry + 9); await order(page, tank, 'attack', { id: prey }); await step(page, 120); const p1 = await look(prey); check('order attack: the target loses health', !p1 || p1.health < 100, p1 ? `${Math.round(p1.health)}` : 'destroyed');
    await order(page, await idsOf(page, 'me', 'AMCV'), ORDER.deploy); await step(page, 60); check('order deploy: the construction vehicle unpacks', (await idsOf(page, 'me', 'GACNST')).length > 0);
    const crew = await army(page, 'me', h, [['E1', 200, 40], ['E1', 230, 40], ['GHOST', 260, 40]]); check('army', crew.length === 3 && (await look(crew[2]))?.name === 'GHOST');
    const house = await page.evaluate((c) => { const t = window.__tools; return t.all().find((o) => o.isBuilding?.() && o.garrisonTrait && Math.hypot(o.tile.rx - c.rx, o.tile.ry - c.ry) < 90)?.tile; }, h);
    if (house) { const id = await garrison(page, 'me', { rx: house.rx, ry: house.ry }, 'E1', 5); await step(page, 200); check('garrison: soldiers are inside', (await look(id))?.garrison > 0, `${(await look(id))?.garrison}`); }
    // selection, production, special weapons, effects
    await select(page, crew, 3); check('select', await page.evaluate((ids) => { const s = window.__tools.game.getUnitSelection().getSelectedUnits().map((o) => o.id); return ids.every((i) => s.includes(i)) && s.length === ids.length; }, crew));
    const cash = (await info(page)).players.find((p) => p.name === names.me).credits; await queue(page, 'GAPOWR', 1); await step(page, 60); check('queue: money is spent', (await info(page)).players.find((p) => p.name === names.me).credits < cash);
    for (const n of [0, 1, 2]) await spawnUnit(page, 'building', 'GAPOWR', 'me', h.rx - 9, h.ry - 9 + n * 3); await spawnUnit(page, 'building', 'GAWEAT', 'me', h.rx - 2, h.ry - 14); await step(page, 5); await watchAnims(page);
    await superweapon(page, 'storm', { rx: h.rx + 12, ry: h.ry + 12 }); await step(page, 400); check('superweapon storm, watchAnims', await page.evaluate(() => Object.keys(window.__anims).some((n) => /WCLBOLT/.test(n))), await page.evaluate(() => Object.keys(window.__anims).slice(0, 6).join(' ')));
    check('effect', await effect(page, 'TWLT100', h));
    // view
    await reveal(page); check('reveal', await page.evaluate(() => { const t = window.__tools, s = t.game.mapShroudTrait.getPlayerShroud(t.player('me')); return t.game.map.tiles.getAll().filter((c) => t.game.map.isWithinBounds(c)).every((c) => !s.isShrouded(c, 0)); }));
    await centerOn(page, h.rx, h.ry); const pan = await page.evaluate(() => window.__ra2debug.worldScene.cameraPan.getPan()); check('centerOn', Math.abs(pan.x - (h.rx - h.ry) * 30) < 2, JSON.stringify(pan));
    // destroy
    await destroy(page, yard, 'me'); await step(page, 3); check('destroy', (await look(yard)) === null);
    if (failed.length) throw new Error(failed.length + ' helper(s) failed: ' + failed.join('; '));
    await ctx.sleep(300);
}
export default {
    'selfcheck-match': { about: 'proves the helpers of scenarios/game.mjs, prints one line each', timeout: 120000, run: selfcheck },
    'game-select': { about: 'a selected group with health bars and group number, just sent off', timeout: 90000, run: select_ },
    'game-markers': { about: 'all marks in the battlefield at once: health, ranks, groups, freight, passengers, repair, bomb, assembly point, planned way, beacon, ranges', timeout: 90000, run: markers },
    'game-bridge': { about: 'a column crosses the wooden bridge, the part behind it is blown up', timeout: 90000, run: (a) => bridge(a, {}) },
    'game-place': { about: 'a finished structure waits for its place: green and red cells under the mouse', timeout: 90000, run: placing },
    'game-snow': { about: 'own Allied base in the snow', timeout: 90000, run: (a) => base(a, { map: MAPS.snow }) },
    'game-urban': { about: 'own Soviet base in the city', timeout: 90000, run: (a) => base(a, { map: MAPS.urban, side: 'soviet' }) },
    'game-battle-snow': { about: 'the battle on the snow map', timeout: 120000, run: (a) => battle(a, { map: MAPS.snow }) },
    'game-battle-urban': { about: 'the battle between houses', timeout: 120000, run: (a) => battle(a, { map: MAPS.urban }) },
    'game-menu-live': { about: 'in-match menu over a running match', timeout: 90000, run: (a) => menuOver(a, 'home') },
    'game-diplomacy': { about: 'diplomacy page over a running match', timeout: 90000, run: (a) => menuOver(a, 'diplo') },
    'game-options': { about: 'options page over a running match, Soviet', timeout: 90000, run: (a) => menuOver(a, 'options', { side: 'soviet' }) },
    'game-result': { about: 'the match is won: the word over the battlefield', timeout: 90000, run: (a) => result(a, {}) },
    'game-result-lost': { about: 'the match is lost', timeout: 90000, run: (a) => result(a, { won: false }) },
    'game-score': { about: 'score page after a real match', timeout: 120000, run: (a) => result(a, { stage: 'score' }) },
    'game-observer': { about: 'three bots play for six minutes of game time, the player watches', timeout: 180000, run: (a) => watch(a, {}) },
    'game-replay': { about: 'a match against a bot is recorded and played back in the replay screen', timeout: 180000, run: (a) => replay(a, {}) },
    'game-nuke': { about: 'nuclear missile hits an enemy base, cloud in full height', timeout: 120000, run: (a) => strike(a, { type: 'nuke', building: 'NAMISL', side: 'soviet', skipTo: 'NUKEANIM', wait: 1500 }) },
    'game-storm': { about: 'lightning storm over an enemy base', timeout: 120000, run: (a) => strike(a, { type: 'storm', building: 'GAWEAT', ticks: 120, until: ['WCLBOLT', 3], wait: 60 }) },
    'game-iron': { about: 'iron curtain on own tanks', timeout: 120000, run: (a) => strike(a, { type: 'iron', building: 'NAIRON', side: 'soviet', on: 'me', until: ['IRONBLST'], wait: 500, target: { dx: 0, dy: 3 } }) },
    'game-chrono': { about: 'chronosphere moves own tanks', timeout: 120000, run: (a) => strike(a, { type: 'chrono', building: 'GACSPH', on: 'me', wait: 1300 }) },
    'game-paradrop': { about: 'American paratroopers land in front of the own base', timeout: 120000, run: (a) => strike(a, { type: 'paradropAmerican', building: 'AMRADR', on: 'me', until: () => window.__tools.all().filter((o) => o.isInfantry?.() && o.stance === 4).length >= 6, wait: 900, target: { dx: 4, dy: 14 } }) },
    'zoo-navy': { about: 'both shipyards and every ship on the water', timeout: 90000, run: (a) => navy(a, {}) },
    'zoo-civil': { about: 'civilian cars, trucks and machines', timeout: 90000, run: (a) => zoo(a, { what: 'civil', owner: 'civ' }) },
    'zoo-structures': { about: 'every Allied structure', timeout: 90000, run: (a) => structures(a, {}) },
    'zoo-structures-soviet': { about: 'every Soviet structure', timeout: 90000, run: (a) => structures(a, { side: 'soviet' }) },
    'zoo-structures-damaged': { about: 'every Allied structure, badly damaged and on fire', timeout: 90000, run: (a) => structures(a, { health: 22 }) },
    'zoo-effects': { about: 'explosions, hits and splashes side by side, repeated', timeout: 90000, run: (a) => effects(a, {}) },
    'zoo-effects-special': { about: 'time travel, iron curtain, crate bonuses, fires, muzzle flashes', timeout: 90000, run: (a) => effects(a, { what: 'magic' }) },
    'game-destroy': { about: 'structures, vehicles and soldiers of the enemy are destroyed one after another, again and again', timeout: 90000, run: (a) => destruction(a, {}) },
    'game-battle': { about: 'both armies fight in view: infantry, tanks, artillery, tesla, prism, air and ships; losses are replaced', timeout: 120000, run: (a) => battle(a, {}) },
    'zoo-vehicles': { about: 'every vehicle, aircraft and ship next to each other', timeout: 90000, run: (a) => zoo(a, {}) },
    'zoo-infantry': { about: 'every soldier next to each other', timeout: 90000, run: (a) => zoo(a, { what: 'infantry', gap: 1.6 }) },
    game: { about: 'skirmish against an easy bot: own Allied base with guards, a harvester at work and items in production', timeout: 90000, run: (a) => base(a, {}) },
    'game-soviet': { about: 'the same as a Soviet player', timeout: 90000, run: (a) => base(a, { side: 'soviet' }) },
};

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { DataStream } from '@/data/DataStream';
import { MapFile } from '@/data/MapFile';
import { MixFile } from '@/data/MixFile';
import { Engine } from '@/engine/Engine';
import { ObjectType } from '@/engine/type/ObjectType';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionType } from '@/game/action/ActionType';
import type { Game } from '@/game/Game';
import * as GameApi from '@/game/api';
import { GameFactory } from '@/game/GameFactory';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import type { OrderType } from '@/game/order/OrderType';
import { TileSets } from '@/game/theater/TileSets';
import { BoxedVar } from '@/util/BoxedVar';
import { type Landscape, reshape } from './landscape';

const PUBLIC = path.join(import.meta.dir, '../../../public');
const DATA = path.join(PUBLIC, 'cdn/game-res/v2');
const ARCHIVES = [`${DATA}/ini.mix`, `${PUBLIC}/res/ra2cd.mix`, ...['isotemp', 'temperat', 'tem', 'isosnow', 'snow', 'sno', 'isourb', 'urban', 'urb'].map((name) => `${DATA}/${name}.mix`)];
/** The packs of game files are not a part of the source, tests of whole matches are left out without them. */
export const hasGameFiles = ARCHIVES.every((file) => existsSync(file));

const readBytes = (file: string): ArrayBuffer => {
    const { buffer, byteOffset, byteLength } = readFileSync(file);
    return buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer;
};
/** Files of the engine and the rules, once for all matches. */
let isReady: Promise<void> | undefined;
async function prepareEngine(): Promise<void> {
    const { log, info, warn } = console;
    Object.assign(console, { log: () => { }, info: () => { }, warn: () => { } });
    try {
        const vfs = await Engine.initVfs(undefined, { info: () => { }, warn: () => { }, error: console.error, debug: () => { }, log: () => { } } as any);
        ARCHIVES.forEach((file) => vfs.addArchive(new MixFile(new DataStream(readBytes(file))), path.basename(file)));
        // Only the rules matter here, the file check of online matches would want the pictures as well.
        Engine.computeModHash = () => 1;
        Engine.loadRules();
    }
    finally {
        Object.assign(console, { log, info, warn });
    }
}
export interface HeadlessMatch {
    readonly game: Game;
    /** Puts a unit on a cell, or a building with its upper corner there. */
    spawn(name: string, player: number, rx: number, ry: number): any;
    /** An order to units of one player as if he had clicked at a cell, or at something that stands there. */
    order(units: any[], type: OrderType, at: { rx: number; ry: number }, object?: any): void;
    step(ticks: number): void;
    /** Lifts the shroud for a player. Nobody can fire at what he has never seen. */
    reveal(player: number): void;
}
/** The computer player of the game, see `GameLoader.loadAmdBotsLib`. For `aiPlayers` with the difficulty Medium. */
export function loadBots(): any {
    let bots: any;
    const define = (_name: string, _dependencies: string[], factory: (api: any) => any) => { bots = factory(GameApi); };
    new Function('define', 'THREE', readFileSync(path.join(PUBLIC, 'res/spbots-v0.85.0.min.js'), 'utf8'))(define, THREE);
    return bots;
}
/**
 * A match without a screen, with two players who do nothing by themselves.
 * @param land Other ground than that of the map, which then only lends its pictures
 */
export async function startMatch(mapName: string, options: Partial<GameOpts> = {}, bots: any = {}, land?: Landscape): Promise<HeadlessMatch> {
    await (isReady ??= prepareEngine());
    const { log, info, warn } = console;
    Object.assign(console, { log: () => { }, info: () => { }, warn: () => { } });
    try {
        const map = new MapFile(readFileSync(path.join(PUBLIC, 'cdn/maps', mapName), 'latin1') as any);
        const engine = Engine.getActiveEngine(), theater = Engine.getTheaterSettings(engine, map.theaterType);
        const tileSets = new TileSets(Engine.getTheaterIni(engine, map.theaterType));
        tileSets.loadTileData(Engine.getTileData(), theater.extension);
        if (land) {
            reshape(map, tileSets, land);
        }
        const modes = Engine.getMpModes(), { gameMode = 1 } = options;
        const opts: GameOpts = {
            gameMode, gameSpeed: 4, credits: 10000, unitCount: 0, shortGame: false, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false,
            destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapName, mapTitle: mapName, mapDigest: '', mapSizeBytes: 0, maxSlots: 4, mapOfficial: true,
            humanPlayers: [
                { name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 },
                { name: 'two', countryId: 8, colorId: 1, startPos: 1, teamId: 1 },
            ],
            aiPlayers: [], ...options,
        };
        const game = GameFactory.create(map as any, tileSets, Engine.getRules(), Engine.getArt(), Engine.getAi(), Engine.getIni(modes.getById(gameMode).rulesOverride), [],
            'headless', 1700000000, opts, modes as any, true, bots, undefined, new BoxedVar(false), new BoxedVar(0));
        game.init(opts.humanPlayers.length ? game.getPlayerByName('one') : game.getCombatants()[0]);
        game.start();
        return createMatch(game);
    }
    finally {
        Object.assign(console, { log, info, warn });
    }
}
function createMatch(game: Game): HeadlessMatch {
    const actions = new ActionFactory();
    new ActionFactoryReg().register(actions, game, undefined as any);
    const types = [ObjectType.Infantry, ObjectType.Vehicle, ObjectType.Building, ObjectType.Aircraft];
    return {
        game,
        spawn(name, number, rx, ry) {
            const type = types.find((candidate) => game.rules.hasObject(name, candidate)), player = game.getCombatants()[number];
            const tile = game.map.tiles.getByMapCoords(rx, ry);
            if (type === ObjectType.Building) {
                const [building] = game.getConstructionWorker(player).placeAt(name, tile, true);
                (building as any).setBuildStatus(1, game);
                return building;
            }
            const unit = game.createUnitForPlayer(game.rules.getObject(name, type), player);
            game.spawnObject(unit, tile);
            return unit;
        },
        order(units, type, { rx, ry }, object) {
            const player = units[0].owner;
            const selection: any = actions.create(ActionType.SelectUnits), order: any = actions.create(ActionType.OrderUnits);
            Object.assign(selection, { player, unitIds: units.map(({ id }) => id) }).process();
            Object.assign(order, { player, orderType: type, target: game.createTarget(object, game.map.tiles.getByMapCoords(rx, ry)) }).process();
        },
        step(ticks) {
            for (let i = 0; i < ticks; i++) {
                game.update();
            }
        },
        reveal: (number) => game.mapShroudTrait.getPlayerShroud(game.getCombatants()[number]).revealAll(),
    };
}

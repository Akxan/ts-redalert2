import { spyOn } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { DataStream } from "@/data/DataStream";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { MixFile } from "@/data/MixFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionType } from "@/game/action/ActionType";
import type { Game } from "@/game/Game";
import { GameFactory } from "@/game/GameFactory";
import type { Tile } from "@/game/map/TileCollection";
import type { GameOpts } from "@/game/gameopts/GameOpts";
import type { OrderType } from "@/game/order/OrderType";
import { BoxedVar } from "@/util/BoxedVar";

const PUBLIC = join(import.meta.dir, "../../../public");
/** Tiles of the diamond shaped map from one corner to the other. */
const MAP_SIZE = 40;

let files: { rules: IniFile; art: IniFile } | undefined;

function readIni(archive: string, name: string): IniFile {
    const { buffer, byteOffset, byteLength } = readFileSync(join(PUBLIC, archive));
    return new IniFile(new MixFile(new DataStream(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer)).openFile(name));
}

function readFiles(): { rules: IniFile; art: IniFile } {
    return files ??= {
        rules: readIni("ini.mix", "rules.ini").mergeWith(readIni("res/ra2cd.mix", "rulescd.ini")),
        art: readIni("ini.mix", "art.ini").mergeWith(readIni("res/ra2cd.mix", "artcd.ini")),
    };
}

/** Flat grass without anything on it. */
class EmptyMap extends MapFile {
    readOverlays(): void {
        this.overlays = [];
    }
    readTiles(): void {
        const { width, height } = this.fullSize;
        this.maxTileNum = 0;
        this.tiles = [];
        for (let row = 0; row < height; row++) {
            for (let dx = 0; dx < 2 * width - 1; dx++) {
                const dy = 2 * row + (dx % 2);
                const rx = (dx + dy) / 2 + 1;
                this.tiles.push({ dx, dy, rx, ry: dy - rx + width + 1, z: 0, tileNum: 0, subTile: 0 });
            }
        }
    }
}

const FLAT_GROUND = {
    getTileImage: () => ({ terrainType: TerrainType.Default, rampType: 0, height: 0 }),
    isCliffTile: () => false,
    isHighBridgeBoundaryTile: () => false,
    getSetNum: () => 0,
    isCLAT: () => false,
    isLAT: () => false,
    getGeneralValue: () => -1,
};

/** Two players with a construction vehicle each, on an empty map, with the rules that come with the engine. */
export function startMatch(options: Partial<GameOpts> = {}, timestamp: number = 1): Game {
    const log = spyOn(console, "log").mockImplementation(() => { });
    const { rules, art } = readFiles();
    const corner = 1000 * (MAP_SIZE / 2 + 1);
    const map = new EmptyMap(["[Map]", `Size=0,0,${MAP_SIZE},${MAP_SIZE}`, `LocalSize=2,4,${MAP_SIZE - 4},${MAP_SIZE - 8}`, "Theater=TEMPERATE",
        "[Waypoints]", `0=${corner + 32}`, `1=${corner + 50}`].join("\n"));
    const player = { countryId: 0, colorId: 0, startPos: 0, teamId: -2 };
    const gameOpts: GameOpts = {
        gameMode: 1, gameSpeed: 4, credits: 10000, unitCount: 0, shortGame: false, superWeapons: true, buildOffAlly: false, mcvRepacks: true,
        cratesAppear: false, destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapName: "", mapTitle: "", mapDigest: "",
        mapSizeBytes: 0, maxSlots: 2, mapOfficial: true, aiPlayers: [],
        humanPlayers: [{ ...player, name: "One" }, { ...player, name: "Two", countryId: 5, colorId: 1, startPos: 1 }], ...options,
    };
    const game = GameFactory.create(map as any, FLAT_GROUND, rules, art, new IniFile(), new IniFile(), [], "0", timestamp, gameOpts,
        { getById: () => ({ type: "standard" }) }, true, undefined, undefined, new BoxedVar(false), new BoxedVar(undefined));
    game.init(game.getPlayerByName("One"));
    game.start();
    log.mockRestore();
    return game;
}

export function getTile(game: Game, rx: number, ry: number): Tile {
    return game.map.tiles.getByMapCoords(rx, ry);
}

export function plant(game: Game, name: string, rx: number, ry: number): any {
    const tree = game.createObject(ObjectType.Terrain, name);
    game.spawnObject(tree, getTile(game, rx, ry));
    return tree;
}

export function spawnUnit(game: Game, type: ObjectType, name: string, rx: number, ry: number): any {
    const unit = game.createUnitForPlayer(game.rules.getObject(name, type), game.localPlayer);
    game.spawnObject(unit, getTile(game, rx, ry));
    return unit;
}

/** The order of a player who clicked on a cell. */
export function orderUnit(game: Game, unit: any, type: OrderType, tile: Tile): void {
    const actions = new ActionFactory();
    new ActionFactoryReg().register(actions, game, undefined);
    const selection = actions.create(ActionType.SelectUnits);
    selection.player = unit.owner;
    selection.unitIds = [unit.id];
    selection.process();
    const order = actions.create(ActionType.OrderUnits);
    order.player = unit.owner;
    order.orderType = type;
    order.target = game.createTarget(undefined, tile);
    order.process();
}

export function run(game: Game, ticks: number): void {
    for (let i = 0; i < ticks; i++) {
        game.update();
    }
}

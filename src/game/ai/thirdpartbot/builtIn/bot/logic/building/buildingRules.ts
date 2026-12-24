import {
    BuildingPlacementData,
    GameApi,
    GameMath,
    LandType,
    ObjectType,
    PlayerData,
    Size,
    TechnoRules,
    Tile,
    Vector2,
} from "../../../game-api";
import { GlobalThreat } from "../threat/threat";
import { AntiGroundStaticDefence } from "./antiGroundStaticDefence";
import { ArtilleryUnit } from "./artilleryUnit";
import { BasicAirUnit } from "./basicAirUnit";
import { BasicBuilding } from "./basicBuilding";
import { BasicGroundUnit } from "./basicGroundUnit";
import { PowerPlant } from "./powerPlant";
import { ResourceCollectionBuilding } from "./resourceCollectionBuilding";
import { Harvester } from "./harvester";
import { AntiAirStaticDefence } from "./antiAirStaticDefence";
import { computeAdjacentRect } from "../common/tileUtils";

export interface AiBuildingRules {
    getPriority(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number;

    getPlacementLocation(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
    ): { rx: number; ry: number } | undefined;

    getMaxCount(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number | null;
}

export function numBuildingsOwnedOfType(game: GameApi, playerData: PlayerData, technoRules: TechnoRules): number {
    return game.getVisibleUnits(playerData.name, "self", (r) => r == technoRules).length;
}

export function numBuildingsOwnedOfName(game: GameApi, playerData: PlayerData, name: string): number {
    return game.getVisibleUnits(playerData.name, "self", (r) => r.name === name).length;
}

export function getAdjacencyTiles(
    game: GameApi,
    playerData: PlayerData,
    technoRules: TechnoRules,
    onWater: boolean,
    minimumSpace: number,
): Tile[] {
    const placementRules = game.getBuildingPlacementData(technoRules.name);
    const { width: newBuildingWidth, height: newBuildingHeight } = placementRules.foundation;
    const { mapApi } = game;
    const marks = startMarks(mapApi.getRealMapSize());
    const tiles: Tile[] = [];
    const buildings = game.getVisibleUnits(playerData.name, "self", (r: TechnoRules) => r.type === ObjectType.Building);
    for (let buildingId of buildings) {
        const building = game.peekObject(buildingId);
        if (!building?.rules?.baseNormal) {
            // This building is not considered for adjacency checks.
            continue;
        }
        const buildingBase = new Vector2(building.tile.rx, building.tile.ry);
        const buildingSize: Size = building.getFoundation();
        const range = computeAdjacentRect(buildingBase, buildingSize, technoRules.adjacent, placementRules.foundation);

        // Prevent placing the new building on tiles that would cause it to overlap with this building.
        const modifiedBase = new Vector2(
            buildingBase.x - (newBuildingWidth - 1),
            buildingBase.y - (newBuildingHeight - 1),
        );
        const modifiedSize = {
            width: buildingSize.width + (newBuildingWidth - 1),
            height: buildingSize.height + (newBuildingHeight - 1),
        };
        const blockedRect = computeAdjacentRect(modifiedBase, modifiedSize, minimumSpace);

        for (let dx = 0; dx < range.width; ++dx) {
            for (let dy = 0; dy < range.height; ++dy) {
                const tile: Tile | undefined = mapApi.getTile(range.x + dx, range.y + dy);
                if (!tile || (onWater && tile.landType !== LandType.Water)) {
                    continue;
                }
                const index = marks.getIndex(tile);
                if (marks.listed[index] !== marks.current) {
                    marks.listed[index] = marks.current;
                    tiles.push(tile);
                }
                if (
                    tile.rx >= blockedRect.x &&
                    tile.rx < blockedRect.x + blockedRect.width &&
                    tile.ry >= blockedRect.y &&
                    tile.ry < blockedRect.y + blockedRect.height
                ) {
                    marks.removed[index] = marks.current;
                }
            }
        }
    }
    // Remove tiles containing buildings and potentially area around them removed as well.
    return tiles.filter((tile) => marks.removed[marks.getIndex(tile)] !== marks.current);
}

/**
 * Remarks about the tiles of the map while a place is looked for. A mark counts when it carries the number of the current search, so that
 * nothing has to be wiped in between: computer players look for places several times a second, among a thousand tiles each time.
 */
class TileMarks {
    current = 0;
    readonly listed: Uint32Array;
    readonly removed: Uint32Array;
    readonly crowded: Uint32Array;
    readonly crowding: Float64Array;

    constructor(
        readonly width: number,
        readonly height: number,
    ) {
        this.listed = new Uint32Array(width * height);
        this.removed = new Uint32Array(width * height);
        this.crowded = new Uint32Array(width * height);
        this.crowding = new Float64Array(width * height);
    }

    getIndex({ rx, ry }: Tile): number {
        return rx + ry * this.width;
    }
}

let tileMarks: TileMarks | undefined;

function startMarks({ width, height }: Size): TileMarks {
    if (tileMarks?.width !== width || tileMarks.height !== height) {
        tileMarks = new TileMarks(width, height);
    }
    tileMarks.current++;
    return tileMarks;
}

function distance(x1: number, y1: number, x2: number, y2: number) {
    var dx = x1 - x2;
    var dy = y1 - y2;
    let tmp = dx * dx + dy * dy;
    if (0 === tmp) {
        return 0;
    }
    return GameMath.sqrt(tmp);
}

const CROWDED_DISTANCE = 4;

let crowdedPlaces: { dx: number; dy: number; crowding: number }[] | undefined;

// The tiles that a building crowds, those within 3 tiles, and how much.
function getCrowdedPlaces() {
    if (!crowdedPlaces) {
        crowdedPlaces = [];
        for (let dx = -CROWDED_DISTANCE; dx <= CROWDED_DISTANCE; ++dx) {
            for (let dy = -CROWDED_DISTANCE; dy <= CROWDED_DISTANCE; ++dy) {
                const d = distance(dx, dy, 0, 0);
                if (d < CROWDED_DISTANCE) {
                    crowdedPlaces.push({ dx, dy, crowding: CROWDED_DISTANCE - d });
                }
            }
        }
    }
    return crowdedPlaces;
}

/**
 * Goes through the tiles by ascending score, those with the same score in the order of the list, until one of them suits. Nearly always
 * one of the first does, which is why they are not sorted beforehand.
 */
function findByScore(tiles: Tile[], scores: Float64Array, isSuitable: (tile: Tile) => boolean): Tile | undefined {
    if (scores.some((score) => Number.isNaN(score))) {
        return tiles
            .map((tile, i) => ({ tile, score: scores[i] }))
            .sort((a, b) => a.score - b.score)
            .find(({ tile }) => isSuitable(tile))?.tile;
    }
    // A heap of places in the list
    const heap = Int32Array.from(tiles, (_, i) => i);
    let size = heap.length;
    const isBefore = (a: number, b: number) => scores[a] < scores[b] || (scores[a] === scores[b] && a < b);
    const sink = (start: number) => {
        const item = heap[start];
        let position = start;
        for (;;) {
            let child = 2 * position + 1;
            if (child >= size) {
                break;
            }
            if (child + 1 < size && isBefore(heap[child + 1], heap[child])) {
                child++;
            }
            if (!isBefore(heap[child], item)) {
                break;
            }
            heap[position] = heap[child];
            position = child;
        }
        heap[position] = item;
    };
    for (let i = (size >> 1) - 1; i >= 0; --i) {
        sink(i);
    }
    while (size > 0) {
        const tile = tiles[heap[0]];
        if (isSuitable(tile)) {
            return tile;
        }
        heap[0] = heap[--size];
        sink(0);
    }
    return undefined;
}

export function getDefaultPlacementLocation(
    game: GameApi,
    playerData: PlayerData,
    idealPoint: Vector2,
    technoRules: TechnoRules,
    onWater: boolean = false,
    minSpace: number = 2,
): { rx: number; ry: number } | undefined {
    // Closest possible location near `startPoint`.
    const size: BuildingPlacementData = game.getBuildingPlacementData(technoRules.name) as any;
    if (!size) {
        return undefined;
    }
    const tiles = getAdjacencyTiles(game, playerData, technoRules, onWater, minSpace);

    // Score tiles: prefer close to ideal point but penalize crowding near many buildings.
    // This encourages a more spread-out base layout with room for unit movement.
    const { width, height } = game.mapApi.getRealMapSize();
    const marks = startMarks({ width, height });
    const buildings = game.getVisibleUnits(playerData.name, "self", (r: TechnoRules) => r.type === ObjectType.Building) as any;
    for (const bid of buildings) {
        const tile: Tile | undefined = game.peekObject(bid)?.tile;
        if (!tile) {
            continue;
        }
        // Every tile adds up the buildings around it in their order
        for (const { dx, dy, crowding } of getCrowdedPlaces()) {
            const x = tile.rx + dx;
            const y = tile.ry + dy;
            if (x >= 0 && x < width && y >= 0 && y < height) {
                const index = x + y * width;
                if (marks.crowded[index] !== marks.current) {
                    marks.crowded[index] = marks.current;
                    marks.crowding[index] = 0;
                }
                marks.crowding[index] += crowding;
            }
        }
    }

    const scores = new Float64Array(tiles.length);
    for (let i = 0; i < tiles.length; ++i) {
        const tile = tiles[i];
        const distToIdeal = distance(tile.rx, tile.ry, idealPoint.x, idealPoint.y);
        // Count nearby buildings within 3 tiles — more neighbors = higher crowding penalty
        const index = marks.getIndex(tile);
        const crowding = marks.crowded[index] === marks.current ? marks.crowding[index] : 0;
        // Combined score: distance matters most, but crowding adds a penalty
        scores[i] = distToIdeal + crowding * 0.8;
    }

    return findByScore(tiles, scores, (tile) => game.canPlaceBuilding(playerData.name, technoRules.name, tile));
}

// Priority 0 = don't build.
export type TechnoRulesWithPriority = { unit: TechnoRules; priority: number };

export const DEFAULT_BUILDING_PRIORITY = 0;

export const BUILDING_NAME_TO_RULES = new Map<string, AiBuildingRules>([
    // Allied
    ["GAPOWR", new PowerPlant()],
    ["GAREFN", new ResourceCollectionBuilding(10, 3)], // Refinery
    ["GAWEAP", new BasicBuilding(15, 3)], // War Factory
    ["GAPILE", new BasicBuilding(12, 1)], // Barracks
    ["CMIN", new Harvester(15, 4, 2)], // Chrono Miner
    ["GADEPT", new BasicBuilding(1, 1, 10000)], // Repair Depot
    ["GAAIRC", new BasicBuilding(10, 1, 500)], // Airforce Command
    ["AMRADR", new BasicBuilding(10, 1, 500)], // Airforce Command (USA)

    ["GATECH", new BasicBuilding(20, 1, 4000)], // Allied Battle Lab
    ["GAYARD", new BasicBuilding(0, 0, 0)], // Naval Yard, disabled

    ["GAPILL", new AntiGroundStaticDefence(2, 1, 7.5, 5)], // Pillbox
    ["ATESLA", new AntiGroundStaticDefence(2, 1, 10, 3)], // Prism Cannon
    ["NASAM", new AntiAirStaticDefence(1, 1, 7.5)], // Patriot Missile
    ["GAWALL", new AntiGroundStaticDefence(0, 0, 0, 0)], // Walls

    ["E1", new BasicGroundUnit(2, 2, 0.2, 0)], // GI
    ["ENGINEER", new BasicGroundUnit(1, 0, 0)], // Engineer
    ["MTNK", new BasicGroundUnit(10, 3, 2, 0)], // Grizzly Tank
    ["MGTK", new BasicGroundUnit(10, 1, 2.5, 0)], // Mirage Tank
    ["FV", new BasicGroundUnit(5, 2, 0.5, 1)], // IFV
    ["JUMPJET", new BasicAirUnit(10, 1, 1, 1)], // Rocketeer
    ["ORCA", new BasicAirUnit(7, 1, 2, 0)], // Rocketeer
    ["SREF", new ArtilleryUnit(10, 5, 3, 3)], // Prism Tank
    ["CLEG", new BasicGroundUnit(0, 0)], // Chrono Legionnaire (Disabled - we don't handle the warped out phase properly and it tends to bug both bots out)
    ["SHAD", new BasicGroundUnit(0, 0)], // Nighthawk (Disabled)

    // Soviet
    ["NAPOWR", new PowerPlant()],
    ["NAREFN", new ResourceCollectionBuilding(10, 3)], // Refinery
    ["NAWEAP", new BasicBuilding(15, 3)], // War Factory
    ["NAHAND", new BasicBuilding(12, 1)], // Barracks
    ["HARV", new Harvester(15, 4, 2)], // War Miner
    ["NADEPT", new BasicBuilding(1, 1, 10000)], // Repair Depot
    ["NARADR", new BasicBuilding(10, 1, 500)], // Radar
    ["NANRCT", new PowerPlant()], // Nuclear Reactor
    ["NAYARD", new BasicBuilding(0, 0, 0)], // Naval Yard, disabled

    ["NATECH", new BasicBuilding(20, 1, 4000)], // Soviet Battle Lab

    ["NALASR", new AntiGroundStaticDefence(2, 1, 7.5, 5)], // Sentry Gun
    ["NAFLAK", new AntiAirStaticDefence(1, 1, 7.5)], // Flak Cannon
    ["TESLA", new AntiGroundStaticDefence(2, 1, 10, 3)], // Tesla Coil
    ["NAWALL", new AntiGroundStaticDefence(0, 0, 0, 0)], // Walls

    ["E2", new BasicGroundUnit(2, 2, 0.2, 0)], // Conscript
    ["SENGINEER", new BasicGroundUnit(1, 0, 0)], // Soviet Engineer
    ["FLAKT", new BasicGroundUnit(2, 2, 0.1, 0.3)], // Flak Trooper
    ["YURI", new BasicGroundUnit(1, 1, 1, 0)], // Yuri
    ["DOG", new BasicGroundUnit(1, 1, 0, 0)], // Soviet Attack Dog
    ["HTNK", new BasicGroundUnit(10, 3, 3, 0)], // Rhino Tank
    ["APOC", new BasicGroundUnit(6, 1, 5, 0)], // Apocalypse Tank
    ["HTK", new BasicGroundUnit(5, 2, 0.33, 1.5)], // Flak Track
    ["ZEP", new BasicAirUnit(5, 1, 5, 1)], // Kirov
    ["V3", new ArtilleryUnit(9, 10, 0, 3)], // V3 Rocket Launcher
]);

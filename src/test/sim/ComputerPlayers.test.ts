import { describe, expect, test } from 'bun:test';
import { GameApi, GameMath, LandType, ObjectType, TerrainType, Vector2 } from '@/game/ai/thirdpartbot/builtIn/game-api';
import { getDefaultPlacementLocation } from '@/game/ai/thirdpartbot/builtIn/bot/logic/building/buildingRules';
import { canBuildOnTile, computeAdjacentRect } from '@/game/ai/thirdpartbot/builtIn/bot/logic/common/tileUtils';
import { BuildSpaceCache } from '@/game/ai/thirdpartbot/builtIn/bot/logic/map/buildSpaceCache';
import {
    BasicIncrementalGridCache,
    SequentialScanStrategy,
    StagedScanStrategy,
} from '@/game/ai/thirdpartbot/builtIn/bot/logic/map/incrementalGridCache';
import { TiberiumTrait } from '@/game/gameobject/trait/TiberiumTrait';
import { Player } from '@/game/Player';
import { Production } from '@/game/player/production/Production';
import { World } from '@/game/World';

/** A source of numbers of its own, so that a run can be repeated. */
function createRandom(seed: number) {
    return (count: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return (seed >> 8) % count;
    };
}
/** A map with its corners cut off, like all maps of the game. */
function createMap(size: number, random: (count: number) => number) {
    const tiles: any[][] = [];
    for (let rx = 0; rx < size; rx++) {
        tiles[rx] = [];
        for (let ry = 0; ry < size; ry++) {
            if (rx + ry >= size / 2 && rx + ry < size * 1.5 && Math.abs(rx - ry) < size / 2) {
                tiles[rx][ry] = {
                    id: rx + '_' + ry,
                    rx,
                    ry,
                    rampType: random(40) ? 0 : 1,
                    terrainType: TerrainType.Clear,
                    landType: random(60) ? LandType.Clear : LandType.Tiberium,
                };
            }
        }
    }
    return { width: size, height: size, getTile: (x: number, y: number) => tiles[x]?.[y] };
}
type TestMap = ReturnType<typeof createMap>;

function getBounds({ width, height, getTile }: TestMap) {
    const xStarts: number[] = new Array(height).fill(width);
    const xEnds: number[] = new Array(height).fill(0);
    let yStart = height;
    let yEnd = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (getTile(x, y)) {
                xStarts[y] = Math.min(xStarts[y], x);
                xEnds[y] = x + 1;
                yStart = Math.min(yStart, y);
                yEnd = y + 1;
            }
        }
    }
    return { xStarts, xEnds, yStart, yEnd };
}

/** The search for free space as it was written before: with an object for every cell and every look at it. */
class PlainBuildSpaceCache {
    private strategy: StagedScanStrategy;
    private grid: BasicIncrementalGridCache<number, number>;
    constructor({ width, height }: { width: number; height: number }, gameApi: any, bounds: any) {
        this.strategy = new StagedScanStrategy([
            new SequentialScanStrategy(1, bounds),
            new SequentialScanStrategy(1, bounds),
            new SequentialScanStrategy(1, bounds).setReverse(),
        ]).setRepeating();
        const near = (x: number, y: number) => this.grid.getCell(x, y)!.value + 1;
        this.grid = new BasicIncrementalGridCache<number, number>(width, height, () => Number.MAX_VALUE, (x, y, value, pass) => {
            if (pass === 0) {
                const tile = gameApi.mapApi.getTile(x, y);
                return tile && canBuildOnTile(tile, gameApi) ? value : 0;
            }
            if (pass === 1) {
                return x === 0 || y === 0 ? value : Math.min(value, near(x - 1, y), near(x, y - 1));
            }
            return x === width - 1 || y === height - 1 ? value : Math.min(value, near(x + 1, y), near(x, y + 1));
        }, this.strategy, () => 0);
    }
    update(tick: number) {
        this.grid.updateCells(this.strategy.isFinished() ? 128 : 256, tick);
    }
    getCell(x: number, y: number) {
        return this.grid.getCell(x, y);
    }
    findSpace(tiles: number) {
        const candidates: { pos: Vector2; value: number }[] = [];
        if (this.strategy.isFinished()) {
            this.grid.forEach((x, y, { value, lastUpdatedTick }) => {
                if (lastUpdatedTick === null || value < tiles) {
                    return;
                }
                const pos = new Vector2(x, y);
                const other = candidates.find((candidate) => candidate.pos.distanceToSquared(pos) < tiles * tiles);
                if (!other) {
                    candidates.push({ pos, value });
                }
                else if (other.value < value) {
                    other.pos = pos;
                    other.value = value;
                }
            });
        }
        return candidates.map(({ pos }) => pos);
    }
}

/** The tiles for a new building in the order in which they were tried before: all of them listed, scored and sorted. */
function listPlacesPlainly(map: TestMap, buildings: any[], idealPoint: Vector2, technoRules: any, foundation: any, space: number) {
    const tiles = new Map<string, any>();
    const removed = new Set<string>();
    for (const { tile, rules, size } of buildings) {
        if (!rules.baseNormal) {
            continue;
        }
        const range = computeAdjacentRect(new Vector2(tile.rx, tile.ry), size, technoRules.adjacent, foundation);
        const blocked = computeAdjacentRect(
            new Vector2(tile.rx - (foundation.width - 1), tile.ry - (foundation.height - 1)),
            { width: size.width + foundation.width - 1, height: size.height + foundation.height - 1 },
            space,
        );
        for (let x = range.x; x < range.x + range.width; x++) {
            for (let y = range.y; y < range.y + range.height; y++) {
                const other = map.getTile(x, y);
                if (other) {
                    tiles.set(other.id, other);
                    if (x >= blocked.x && x < blocked.x + blocked.width && y >= blocked.y && y < blocked.y + blocked.height) {
                        removed.add(other.id);
                    }
                }
            }
        }
    }
    const measure = (tile: any, x: number, y: number) => {
        const square = (tile.rx - x) * (tile.rx - x) + (tile.ry - y) * (tile.ry - y);
        return square ? GameMath.sqrt(square) : 0;
    };
    return [...tiles.values()]
        .filter(({ id }) => !removed.has(id))
        .map((tile) => {
            let crowding = 0;
            for (const building of buildings) {
                const distance = measure(tile, building.tile.rx, building.tile.ry);
                if (distance < 4) {
                    crowding += 4 - distance;
                }
            }
            return { tile, score: measure(tile, idealPoint.x, idealPoint.y) + crowding * 0.8 };
        })
        .sort((a, b) => a.score - b.score)
        .map(({ tile }) => tile);
}

describe('computer players', () => {
    test('find the same free space for a new base', () => {
        for (let seed = 1; seed <= 4; seed++) {
            const random = createRandom(seed);
            const map = createMap(40 + random(20), random);
            let isFree = (tile: any) => (tile.rx * 7 + tile.ry * 13) % 97 > 0;
            const gameApi: any = { mapApi: map, map: { isPassableTile: (tile: any) => isFree(tile) } };
            const bounds = getBounds(map);
            const cache = new BuildSpaceCache(map, gameApi, bounds);
            const plain = new PlainBuildSpaceCache(map, gameApi, bounds);
            let different = 0;
            let places = 0;
            for (let tick = 0; tick < 200; tick++) {
                if (tick === 90) {
                    // Somebody builds in the middle of a scan
                    isFree = (tile) => (tile.rx * 11 + tile.ry * 5) % 83 > 0;
                }
                cache.update(tick);
                plain.update(tick);
                if (tick % 9 === 0) {
                    for (const tiles of [3, 6, 9]) {
                        const found = cache.findSpace(tiles);
                        places += found.length;
                        different += Number(JSON.stringify(found) !== JSON.stringify(plain.findSpace(tiles)));
                    }
                    for (let x = 0; x < map.width; x++) {
                        for (let y = 0; y < map.height; y++) {
                            const cell = cache._cache.getCell(x, y)!;
                            const other = plain.getCell(x, y)!;
                            different += Number(cell.value !== other.value || cell.lastUpdatedTick !== other.lastUpdatedTick);
                        }
                    }
                }
            }
            expect(different).toBe(0);
            expect(places).toBeGreaterThan(20);
        }
    });
    test('try the same places for a building in the same order, without copies of all their buildings', () => {
        for (let seed = 1; seed <= 30; seed++) {
            const random = createRandom(seed);
            const map = createMap(48, random);
            const buildings: any[] = [];
            while (buildings.length < 1 + random(25)) {
                const tile = map.getTile(random(map.width), random(map.height));
                if (tile) {
                    const size = { width: 1 + random(4), height: 1 + random(3) };
                    buildings.push({ tile, size, getFoundation: () => size, rules: { type: ObjectType.Building, baseNormal: random(6) > 0 } });
                }
            }
            const foundation = { width: 1 + random(4), height: 1 + random(4) };
            const technoRules: any = { name: 'house', adjacent: 1 + random(5) };
            const idealPoint = new Vector2(random(map.width), random(map.height));
            const space = random(3);
            const expected = listPlacesPlainly(map, buildings, idealPoint, technoRules, foundation, space);
            const suitable = random(expected.length + 5);
            const tried: any[] = [];
            const place = getDefaultPlacementLocation({
                mapApi: { ...map, getRealMapSize: () => map },
                getBuildingPlacementData: () => ({ foundation }),
                getVisibleUnits: () => buildings.map((_, i) => i),
                peekObject: (id: number) => buildings[id],
                canPlaceBuilding: (_player: string, _name: string, tile: any) => tried.push(tile) > suitable,
            } as any, { name: 'computer' } as any, idealPoint, technoRules, false, space);
            expect(tried.map(({ id }) => id).join()).toBe(expected.slice(0, suitable + 1).map(({ id }) => id).join());
            expect(place as any).toBe(expected[suitable]);
        }
    });
    test('see the same, and ask about the shroud only for what they look for', () => {
        const random = createRandom(5);
        const createPlayer = (name: string, isFighting: boolean) => Object.assign(Object.create(Player.prototype), {
            name,
            objectsByType: new Map(),
            isCombatant: () => isFighting,
        });
        const players = [createPlayer('me', true), createPlayer('friend', true), createPlayer('foe', true), createPlayer('nobody', false)];
        const world = new World();
        const map = createMap(40, random);
        let questions = 0;
        const shroud = { isShrouded: (tile: any, level: number) => (questions++, (tile.rx + tile.ry * 3 + level) % 5 > 0) };
        const game: any = {
            rules: {},
            map: { tiles: { getByMapCoords: map.getTile } },
            getPlayerByName: (name: string) => players.find((player) => player.name === name),
            getWorld: () => world,
            alliances: { areAllied: (one: any, other: any) => [one, other].every(({ name }) => name === 'me' || name === 'friend') },
            mapShroudTrait: { getPlayerShroud: () => shroud },
        };
        const api = new GameApi(game, false);
        const objects: any[] = [];
        for (let id = 0; id < 400; id++) {
            const tile = map.getTile(random(map.width), random(map.height));
            if (!tile) {
                continue;
            }
            const owner = players[random(players.length)];
            const size = { width: 1 + random(3), height: 1 + random(3) };
            const object = {
                id, tile, owner, tileElevation: random(3), getFoundation: () => size,
                isTechno: () => id % 7 > 0, isDestroyed: random(9) === 0, rules: { type: random(4), cost: random(10) },
            };
            objects.push(object);
            world.spawnObject(object as any);
        }
        const getPlainly = (type: string, filter: (rules: any) => boolean) => objects.filter((object) => {
            const { owner, tile, tileElevation, rules } = object;
            const isAllied = owner.name === 'me' || owner.name === 'friend';
            if (!world.hasObjectId(object.id) || !object.isTechno() || object.isDestroyed || !filter(rules)) {
                return false;
            }
            if (type === 'allied') {
                return isAllied;
            }
            const { width, height } = object.getFoundation();
            let isSeen = false;
            for (let x = tile.rx; x < tile.rx + width; x++) {
                for (let y = tile.ry; y < tile.ry + height; y++) {
                    isSeen ||= !!map.getTile(x, y) && !shroud.isShrouded(map.getTile(x, y), tileElevation);
                }
            }
            return isSeen && !isAllied && (type === 'hostile' || owner.name === 'foe');
        }).map(({ id }) => id);
        for (let round = 0; round < 10; round++) {
            for (const type of ['allied', 'hostile', 'enemy'] as any[]) {
                const filter = ({ type, cost }: any) => type !== round % 5 && cost >= round;
                expect(api.getVisibleUnits('me', type, filter) as any).toEqual(getPlainly(type, filter));
            }
            // Somebody leaves, and what is listed has to change with it
            world.removeObject(world.getAllObjects()[random(world.getAllObjects().length)]);
        }
        questions = 0;
        api.getVisibleUnits('me', 'allied');
        expect(questions).toBe(0);
        const isTheirs = ({ isTechno, isDestroyed, owner, id }: any) => world.hasObjectId(id) && isTechno() && !isDestroyed && owner.name === 'foe';
        api.getVisibleUnits('me', 'enemy');
        expect(questions).toBeLessThanOrEqual(objects.filter(isTheirs).reduce((sum, { getFoundation }) => sum + getFoundation().width * getFoundation().height, 0));
    });
    test('add up the ore of a rectangle as tile by tile', () => {
        const random = createRandom(3);
        const map = createMap(30, random);
        const onTile = new Map<any, any[]>();
        const createObject = (kind: string, bails: number) => ({
            isOverlay: () => kind !== 'tree',
            isTiberium: () => kind === 'ore',
            isTerrain: () => kind === 'tree',
            rules: { spawnsTiberium: bails % 2 === 0 },
            traits: new Map([[TiberiumTrait, { getBailCount: () => bails, getTiberiumType: () => bails % 3 }]]),
        });
        for (let x = 0; x < 30; x++) {
            for (let y = 0; y < 30; y++) {
                onTile.set(map.getTile(x, y), Array.from({ length: random(3) }, () => createObject(['ore', 'tree', 'wall'][random(3)], random(12))));
            }
        }
        const api = new GameApi({
            rules: {},
            map: {
                tiles: { getByMapCoords: map.getTile },
                mapBounds: { isWithinBounds: () => true },
                tileOccupation: { peekObjectsOnTile: (tile: any) => new Set(onTile.get(tile)) },
            },
        } as any, false).mapApi;
        for (let i = 0; i < 40; i++) {
            const rect = { x: random(30), y: random(30), width: random(9), height: random(9) };
            let sum = 0;
            for (let x = rect.x; x < rect.x + rect.width; x++) {
                for (let y = rect.y; y < rect.y + rect.height; y++) {
                    const data = map.getTile(x, y) && api.getTileResourceData(map.getTile(x, y));
                    sum += data ? data.ore + data.gems : 0;
                }
            }
            expect(api.getResourceAmountInRect(rect)).toBe(sum);
        }
    });
    test('get the list of what they can build worked out only when there is a reason', () => {
        let questions = 0;
        const buildings = new Set<any>();
        const player: any = { isAi: true, buildings, country: {} };
        const objects = Array.from({ length: 50 }, (_, needs) => ({ needs }));
        const production = new Production(player, 10, { superWeapons: true }, {}, objects) as any;
        production.isAvailableForProduction = ({ needs }: any) => {
            questions++;
            return needs <= buildings.size + production.stolenTech.size;
        };
        const expectList = (count: number, isWorkedOutAgain: boolean) => {
            questions = 0;
            const list = production.getAvailableObjects();
            expect(list).toEqual(objects.slice(0, count));
            expect(questions).toBe(isWorkedOutAgain ? objects.length : 0);
            // Everybody gets a list of their own
            list.length = 0;
        };
        const house = { name: 'house', rules: {} };
        const factory = { name: 'factory', rules: {}, factoryTrait: { type: 1 } };
        expectList(1, true);
        expectList(1, false);
        buildings.add(house);
        expectList(2, true);
        expectList(2, false);
        buildings.add(factory);
        expectList(3, true);
        // One goes and another one comes: as many as before
        buildings.delete(house);
        buildings.add({ name: 'tower', rules: {} });
        expectList(3, true);
        expectList(3, false);
        production.stolenTech.add(1);
        expectList(4, true);
        production.maxTechLevel = 3;
        expectList(4, true);
        buildings.delete(factory);
        expectList(3, true);
        expectList(3, false);
    });
    test('get the same roots, to the last digit', () => {
        const iterate = (value: number) => {
            let previous;
            let result = value / 3;
            while (Math.abs((previous = result) - (result = (value / result + result) / 2)) > 5e-15)
                ;
            return result;
        };
        let different = 0;
        for (let value = 1; value < 70000; value++) {
            different += Number(GameMath.sqrt(value) !== iterate(value) || GameMath.sqrt(value) !== iterate(value));
        }
        for (let value = 0.013; value < 500; value += 0.37) {
            different += Number(GameMath.sqrt(value) !== iterate(value));
        }
        expect(different).toBe(0);
        expect(GameMath.sqrt(0)).toBe(0);
    });
});

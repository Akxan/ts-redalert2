import { describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { OrderType } from '@/game/order/OrderType';
import { ChronoSphereEffect } from '@/game/superweapon/ChronoSphereEffect';
import { IronCurtainEffect } from '@/game/superweapon/IronCurtainEffect';
import { ParadropEffect } from '@/game/superweapon/ParadropEffect';
import { LandType } from '@/game/type/LandType';
import { PowerupType } from '@/game/type/PowerupType';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, canStand, type Place, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
/** Low ground in the west, high ground in the east. The wall between them faces west. */
const CLIFF: Landscape = { size: 40, level: (x) => Number(x >= 44) * 4 };
const objectsOn = (match: HeadlessMatch, place: Place) => match.game.map.getObjectsOnTile(tileAt(match, place)).filter((object: any) => !object.isSmudge());
const worker = ({ game }: HeadlessMatch) => game.getConstructionWorker(game.getCombatants()[0]);
function dig(match: HeadlessMatch, from: number, to: number, ry = 40, power = 1000): void {
    for (let rx = from; rx <= to; rx++) {
        bomb(match, at(rx, ry), power);
        match.step(1);
    }
}

describe.skipIf(!hasGameFiles)('things on ground that breaks', () => {
    test('the wreck of a building does not hold the ground and goes with it', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { game } = match, removed: any[] = [];
        game.getWorld().onObjectRemoved.subscribe((object: any) => removed.push(object));
        const house = match.spawn('CAHSE07', 0, 44, 40), { width, height } = house.getFoundation();
        match.step(1);
        const places = [...Array(width * height).keys()].map((i) => at(44 + i % width, 40 + Math.floor(i / width)));
        bomb(match, at(43, 40));
        match.step(1);
        expect(tileAt(match, at(44, 40)).z).toBe(4);
        game.destroyObject(house);
        // As in every match its wreck lies there for ever.
        match.step(31);
        expect(places.every((place) => objectsOn(match, place).includes(house))).toBe(true);
        expect(removed).not.toContain(house);
        bomb(match, at(43, 40), 10);
        match.step(1);
        expect(tileAt(match, at(44, 40)).z).toBeLessThan(4);
        expect(places.filter((place) => objectsOn(match, place).length)).toEqual([]);
        expect(removed).toContain(house);
        expect(game.getWorld().hasObjectId(house.id)).toBe(false);
        expect(canStand(match, at(44, 40), SpeedType.Track)).toBe(true);
        match.step(100);
    }, 120000);
    test('buildings need ground of one level, on both sides of a wall there is no place for them', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF);
        match.reveal(0);
        match.step(1);
        // The way is five cells wide, 38 to 42, its sides are four levels higher.
        dig(match, 43, 55);
        expect([37, 38, 42, 43].map((ry) => tileAt(match, at(48, ry)).z)).toEqual([4, 0, 0, 4]);
        const canPlace = (name: string, rx: number, ry: number) => worker(match).canPlaceAt(name, { rx, ry } as any, { normalizedTile: true, ignoreAdjacent: true });
        expect([canPlace('GAPOWR', 48, 38), canPlace('GAPOWR', 48, 41)]).toEqual([true, true]);
        expect([canPlace('GAPOWR', 48, 37), canPlace('GAPOWR', 48, 42)]).toEqual([false, false]);
        const preview = worker(match).getPlacementPreview('GAPOWR', tileAt(match, at(48, 42)), { normalizedTile: true, ignoreAdjacent: true });
        expect(preview.map(({ ry, buildable }) => [ry, buildable])).toEqual([[42, true], [43, false], [42, true], [43, false]]);
        // The slope at the end of the way is no place either.
        const slope = [...Array(12).keys()].map((i) => at(48 + i, 40)).find((place) => tileAt(match, place).rampType)!;
        expect(canPlace('GAPILL', slope.rx, slope.ry)).toBe(false);
    }, 120000);
    test('walls between two posts do not climb over the side of a way', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), [player] = match.game.getCombatants();
        match.reveal(0);
        match.step(1);
        dig(match, 43, 55);
        const [post] = worker(match).placeAt('GAWALL', tileAt(match, at(48, 36)) as any, true);
        expect(post.owner).toBe(player);
        // On the floor of the way, three cells beside the post, and then on its own level.
        expect(worker(match).placeAt('GAWALL', tileAt(match, at(48, 39)) as any, true)).toHaveLength(1);
        expect(worker(match).placeAt('GAWALL', tileAt(match, at(51, 36)) as any, true)).toHaveLength(3);
    }, 120000);
    test('people from the air land on slopes and floors and walk on', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { game } = match, [player] = game.getCombatants();
        match.step(1);
        dig(match, 43, 50);
        const target = tileAt(match, at(49, 40)), before = new Set(game.getWorld().getAllObjects());
        const effect: any = new ParadropEffect(undefined as any, player as any, target, undefined as any, undefined as any);
        Object.assign(effect, { passengerRules: game.rules.getObject('E1', ObjectType.Infantry), passengerCount: 6, spawnDelay: 0 });
        for (let i = 0; i < 900 && !effect.onTick(game); i++) {
            match.step(1);
            if (i === 60) {
                // Ground sinks while some of them may be in the air.
                bomb(match, at(50, 40), 3000);
            }
        }
        const people = game.getWorld().getAllObjects().filter((object: any) => !before.has(object) && object.isInfantry?.()) as any[];
        expect(people).toHaveLength(6);
        stepUntil(match, 1500, () => people.every((person) => !person.unitOrderTrait.hasTasks()));
        expect(people.map((person) => [person.isDestroyed, person.position.tileElevation])).toEqual(Array(6).fill([false, 0]));
        match.order(people, OrderType.Move, at(38, 40));
        stepUntil(match, 1500, () => people.every((person) => person.tile.rx < 42));
        expect(people.map((person) => person.tile.rx < 42)).toEqual(Array(6).fill(true));
    }, 120000);
    test('the chronosphere puts tanks on a new slope, and wheels beside it as long as it is coarse', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { game } = match, [player] = game.getCombatants(), slope = at(45, 40);
        const tank = match.spawn('HTNK', 0, 36, 40), jeep = match.spawn('FV', 0, 36, 41);
        match.step(1);
        const effect = new ChronoSphereEffect(undefined, player, tileAt(match, at(36, 40)), tileAt(match, slope));
        effect.onStart(game);
        // The cliff falls while they are on their way.
        bomb(match, at(44, 40));
        match.step(1);
        while (!effect.onTick(game)) {
            match.step(1);
        }
        match.step(1);
        const { z, landType } = tileAt(match, slope);
        expect([tank.isDestroyed, tank.tile.rx, tank.tile.ry, tank.tile.z, landType]).toEqual([false, slope.rx, slope.ry, z, LandType.Rubble]);
        expect(z).toBeLessThan(4);
        expect(jeep.isDestroyed).toBe(false);
        expect(jeep.tile.landType).not.toBe(LandType.Rubble);
        match.order([tank], OrderType.Move, at(50, 40));
        stepUntil(match, 600, () => tank.tile.rx >= 49);
        expect(tank.tile.z).toBe(4);
    }, 120000);
    test('what the iron curtain covers comes out of a rock fall without a scratch', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { game } = match, [player] = game.getCombatants();
        const [covered, bare] = [match.spawn('HTNK', 0, 44, 39), match.spawn('HTNK', 0, 44, 42)];
        match.step(1);
        new IronCurtainEffect(undefined, player as any, tileAt(match, at(44, 38))).onStart(game);
        bomb(match, at(44, 40));
        match.step(1);
        expect([covered, bare].map((tank) => tank.tile.z < 4)).toEqual([true, true]);
        expect(covered.healthTrait.health).toBe(100);
        expect(bare.healthTrait.health).toBeLessThan(100);
    }, 120000);
    test('trees, fences, ore and walls on ground that breaks are gone, a crate stays', async () => {
        const land: Landscape = { ...CLIFF, overlays: [{ name: 'TIB01', rx: 45, ry: 39, value: 5 }, { name: 'FENCE01', rx: 45, ry: 41 }], terrain: [{ name: 'TREE01', rx: 45, ry: 40 }] };
        const match = await startMatch(MAP, breakable, {}, land), { game } = match, { breaches } = recordBreaches(match);
        match.step(1);
        const wall = match.spawn('GAWALL', 0, 42, 39), crate = (game as any).crateGeneratorTrait.spawnCrateAt(tileAt(match, at(44, 40)), { type: PowerupType.Money, data: '2000' }, game);
        expect(objectsOn(match, at(44, 40))).toEqual([crate]);
        bomb(match, at(44, 40));
        match.step(1);
        expect(breaches).toHaveLength(1);
        expect([39, 40, 41].flatMap((ry) => objectsOn(match, at(45, ry)))).toEqual([]);
        expect(wall.isDestroyed).toBe(true);
        expect(objectsOn(match, at(44, 40))).toEqual([crate]);
        expect(tileAt(match, at(45, 39)).landType).toBe(LandType.Rubble);
        const tank = match.spawn('MTNK', 0, 40, 40);
        match.order([tank], OrderType.Move, at(44, 40));
        stepUntil(match, 600, () => !crate.isSpawned);
        expect(crate.isSpawned).toBe(false);
    }, 120000);
    test('nothing moves at the border, below a start place, beside a tunnel or an ore drill', async () => {
        const land: Landscape = {
            size: 40, level: (x, y) => Number(x >= 44 && y < 60) * 4, terrain: [{ name: 'TIBTRE01', rx: 44, ry: 40 }], starts: [{ x: 48, y: 30 }, { x: 34, y: 44 }],
        };
        const match = await startMatch(MAP, breakable, {}, land), { game } = match, { breaches, cracks } = recordBreaches(match);
        match.step(1);
        const kept = [at(44, 40), at(44, 30), at(44, 41)];
        kept.forEach((place) => expect(game.breachTrait!.describe(tileAt(match, place))).toBeUndefined());
        kept.forEach((place) => bomb(match, place, 5000));
        match.step(1);
        expect(breaches).toHaveLength(0);
        expect(cracks).toHaveLength(0);
        // All edges at the border of the map that would leave it.
        const { plan } = (game.breachTrait as any).excavation, { tiles, mapBounds } = game.map;
        const shapes = new Map(tiles.getAll().map((tile: any) => [tile, [tile.z, tile.rampType, tile.terrainType].join()]));
        const outer = tiles.getAll().filter(({ dx, dy, z }: any) => ![0, z + 4].every((level) => mapBounds.isWithinBounds({ dx, dy, z: level } as any)));
        outer.forEach(({ rx, ry }: any) => bomb(match, at(rx, ry), 5000));
        match.step(1);
        expect(outer.length).toBeGreaterThan(20);
        expect(plan.changed.size).toBeGreaterThan(0);
        expect(outer.filter((tile: any) => shapes.get(tile) !== [tile.z, tile.rampType, tile.terrainType].join())).toEqual([]);
        bomb(match, at(44, 48));
        match.step(1);
        expect(tileAt(match, at(44, 48)).z).toBeLessThan(4);
    }, 120000);
});

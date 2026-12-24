import { describe, expect, test } from 'bun:test';
import { BreachCause } from '@/game/breach/groundTypes';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, canStand, hasWay, type Place, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
const MIDDLE = 48, WEST = at(34, MIDDLE), EAST = at(66, MIDDLE);
/** A ridge from one side of the map to the other, eight cells deep and four levels high. Ore only lies behind it. */
const RIDGE: Landscape = {
    size: MIDDLE, level: (x) => Number(x >= 48 && x < 56) * 4,
    overlays: [44, 45, 46, 47, 48, 49, 50, 51, 52].flatMap((ry) => [64, 65, 66, 67, 68].map((rx) => ({ name: 'TIB01', rx, ry, value: 11 }))),
};
const distance = (x: number, y: number) => Math.max(Math.abs(x - MIDDLE), Math.abs(y - MIDDLE));
/** Fires along a line of cells until all of it is a level way. */
function digThrough(match: HeadlessMatch, from: number, to: number, ry = MIDDLE): void {
    for (let rx = from; rx <= to; rx++) {
        bomb(match, at(rx, ry), 3000);
        match.step(1);
    }
}
const levels = (match: HeadlessMatch, from: number, to: number, ry = MIDDLE) => Array.from({ length: to - from + 1 }, (_, i) => tileAt(match, at(from + i, ry)).z);
const isAt = (unit: any, { rx, ry }: Place, margin = 2) => Math.max(Math.abs(unit.tile.rx - rx), Math.abs(unit.tile.ry - ry)) <= margin;

describe.skipIf(!hasGameFiles)('ways through the high ground', () => {
    test('six tanks blast one right through a ridge of eight cells after a single order, and miners take it by themselves', async () => {
        const match = await startMatch(MAP, breakable, {}, RIDGE), { breaches } = recordBreaches(match);
        match.reveal(0);
        const tanks = [45, 46, 47, 48, 49, 50].map((ry) => match.spawn('HTNK', 0, 42, ry));
        match.spawn('GAPOWR', 0, 28, 44);
        const refinery = match.spawn('NAREFN', 0, 30, 47);
        match.step(30);
        const miners = match.game.getWorld().getAllObjects().filter((object: any) => object.isVehicle?.() && object.harvesterTrait) as any[];
        expect(refinery.owner).toBe(tanks[0].owner);
        expect(miners).toHaveLength(1);
        [SpeedType.Foot, SpeedType.Track, SpeedType.Wheel, SpeedType.Hover, SpeedType.Amphibious].forEach((speed) => expect(hasWay(match, WEST, EAST, speed)).toBe(false));
        match.order(tanks, OrderType.ForceAttack, at(48, MIDDLE));
        const opened = stepUntil(match, 6000, () => hasWay(match, WEST, EAST, SpeedType.Track));
        const done = opened + stepUntil(match, 6000, () => tanks.every((tank) => !tank.unitOrderTrait.hasTasks()));
        console.info(`ridge of 8 cells, six Rhinos: a way after ${Math.round(opened / 15)} s, level after ${Math.round(done / 15)} s, ${breaches.length} steps`);
        expect(breaches[0].event.cause).toBe(BreachCause.Collapse);
        expect(breaches.some(({ event }) => event.cause === BreachCause.Breakthrough)).toBe(true);
        expect(levels(match, 46, 57)).toEqual(Array(12).fill(0));
        [SpeedType.Foot, SpeedType.Track, SpeedType.Wheel, SpeedType.Hover, SpeedType.Amphibious].forEach((speed) => expect(hasWay(match, WEST, EAST, speed)).toBe(true));
        const { credits } = refinery.owner;
        stepUntil(match, 6000, () => refinery.owner.credits > credits);
        expect(refinery.owner.credits).toBeGreaterThan(credits);
        expect(miners[0].isDestroyed).toBe(false);
    }, 300000);
    test('one Kirov does it as well, and what it has not finished yet can already be walked', async () => {
        const match = await startMatch(MAP, breakable, {}, RIDGE), { breaches } = recordBreaches(match);
        match.reveal(0);
        const ship = match.spawn('ZEP', 0, 40, MIDDLE), walker = match.spawn('E1', 0, WEST.rx, WEST.ry);
        match.step(1);
        match.order([ship], OrderType.ForceAttack, at(48, MIDDLE));
        const opened = stepUntil(match, 9000, () => hasWay(match, WEST, EAST, SpeedType.Foot));
        console.info(`one Kirov: a way for people after ${Math.round(opened / 15)} s, ${breaches.length} steps`);
        match.order([ship], OrderType.Move, at(40, MIDDLE - 8));
        match.order([walker], OrderType.Move, EAST);
        stepUntil(match, 1500, () => isAt(walker, EAST));
        expect(isAt(walker, EAST)).toBe(true);
    }, 300000);
    test('units climb and descend a fresh slope', async () => {
        const match = await startMatch(MAP, breakable, {}, { size: MIDDLE, level: (x) => Number(x >= 48) * 4 });
        const low = at(42, MIDDLE), high = at(56, MIDDLE), units = [match.spawn('E1', 0, 42, 48), match.spawn('HTNK', 0, 42, 47), match.spawn('LCRF', 0, 42, 49)], jeep = match.spawn('FV', 0, 42, 50);
        match.step(1);
        bomb(match, at(48, MIDDLE));
        match.step(1);
        expect(tileAt(match, at(48, MIDDLE)).landType).toBe(LandType.Rubble);
        for (const goal of [high, low]) {
            match.order([...units, jeep], OrderType.Move, goal);
            stepUntil(match, 900, () => units.every((unit) => isAt(unit, goal)));
            expect(units.map((unit) => isAt(unit, goal))).toEqual([true, true, true]);
            expect(units.map((unit) => unit.tile.z)).toEqual(Array(3).fill(goal === high ? 4 : 0));
            // No wheels on coarse stones.
            expect(jeep.tile.z).toBe(0);
        }
        bomb(match, at(48, MIDDLE), 500);
        match.step(1);
        match.order([jeep], OrderType.Move, high);
        stepUntil(match, 900, () => isAt(jeep, high));
        expect(jeep.tile.z).toBe(4);
    }, 300000);
    test('a closed valley is opened', async () => {
        const valley: Landscape = { size: MIDDLE, level: (x, y) => Number(distance(x, y) >= 6 && distance(x, y) < 12) * 4 };
        const match = await startMatch(MAP, breakable, {}, valley), inside = at(MIDDLE, MIDDLE), outside = at(MIDDLE - 16, MIDDLE);
        const scout = match.spawn('FV', 0, outside.rx, outside.ry);
        match.step(1);
        expect(hasWay(match, outside, inside, SpeedType.Wheel)).toBe(false);
        digThrough(match, MIDDLE - 12, MIDDLE - 5);
        expect(hasWay(match, outside, inside, SpeedType.Wheel)).toBe(true);
        match.order([scout], OrderType.Move, inside);
        stepUntil(match, 900, () => isAt(scout, inside, 1));
        expect(isAt(scout, inside, 1)).toBe(true);
    }, 300000);
    test('a base on a hill without a ramp is stormed over a new slope, which stays as long as the base needs it', async () => {
        const hill: Landscape = { size: MIDDLE, level: (x, y) => Number(distance(x, y) < 9) * 4, starts: [{ x: MIDDLE - 20, y: MIDDLE }, { x: MIDDLE + 20, y: MIDDLE }] };
        const match = await startMatch(MAP, breakable, {}, hill), edge = at(MIDDLE - 8, MIDDLE);
        match.reveal(0);
        const house = match.spawn('NAHAND', 1, MIDDLE, MIDDLE), tanks = [45, 46, 47, 48, 49, 50].map((ry) => match.spawn('HTNK', 0, MIDDLE - 16, ry));
        match.step(1);
        expect(house.tile.z).toBe(4);
        match.order(tanks, OrderType.ForceAttack, edge);
        stepUntil(match, 3000, () => hasWay(match, at(MIDDLE - 16, MIDDLE), at(MIDDLE - 3, MIDDLE), SpeedType.Track));
        match.order(tanks, OrderType.Attack, at(MIDDLE, MIDDLE), house);
        stepUntil(match, 3000, () => house.isDestroyed);
        expect(house.isDestroyed).toBe(true);
        expect(tanks.some((tank) => tank.tile.z === 4)).toBe(true);
    }, 300000);
    test('two terraces, one after the other', async () => {
        const steps: Landscape = { size: MIDDLE, level: (x) => Number(x >= 48) * 4 + Number(x >= 56) * 4 };
        const match = await startMatch(MAP, breakable, {}, steps), low = at(42, MIDDLE), top = at(66, MIDDLE), tank = match.spawn('HTNK', 0, low.rx, low.ry);
        match.step(1);
        bomb(match, at(48, MIDDLE), 1000);
        bomb(match, at(56, MIDDLE), 1000);
        match.step(1);
        expect(hasWay(match, low, top, SpeedType.Track)).toBe(true);
        match.order([tank], OrderType.Move, top);
        stepUntil(match, 1500, () => isAt(tank, top));
        expect(tank.tile.z).toBe(8);
        // Further on the lower way runs on level ground to the foot of the upper wall, which is as high as both together then.
        match.order([tank], OrderType.Move, low);
        stepUntil(match, 1500, () => isAt(tank, low));
        digThrough(match, 48, 55);
        digThrough(match, 55, 60);
        expect(levels(match, 46, 57)).toEqual(Array(12).fill(0));
        expect(hasWay(match, low, top, SpeedType.Track)).toBe(true);
    }, 300000);
    test('a sideways cut opens the side of a way', async () => {
        const match = await startMatch(MAP, breakable, {}, { size: MIDDLE, level: (x) => Number(x >= 48) * 4 }), low = at(42, MIDDLE), above = at(56, MIDDLE - 8);
        match.step(1);
        digThrough(match, 48, 60);
        expect(levels(match, 48, 60)).toEqual(Array(13).fill(0));
        // The way is five cells wide, and its side is a cliff like every other.
        const side = at(55, MIDDLE - 3), foot = at(55, MIDDLE - 2);
        expect([foot, side].map((place) => [canStand(match, place, SpeedType.Wheel), tileAt(match, place).z, match.game.breachTrait!.describe(tileAt(match, place))?.kind])).toEqual([[true, 0, 'wall'], [true, 4, 'wall']]);
        const path = () => match.game.map.terrain.computePath(SpeedType.Track, false, tileAt(match, at(55, MIDDLE)), false, tileAt(match, at(55, MIDDLE - 6)), false).length;
        const before = path();
        bomb(match, side, 1000);
        match.step(1);
        expect(tileAt(match, side).landType).toBe(LandType.Rubble);
        expect(path()).toBeLessThan(before);
        expect(path()).toBeLessThan(9);
        expect(hasWay(match, low, above, SpeedType.Track)).toBe(true);
    }, 300000);
});

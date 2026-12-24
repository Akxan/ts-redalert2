import { describe, expect, test } from 'bun:test';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, canStand, hasWay, type Place, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
/** The sea in the west, high ground in the east that ends right at the water. */
const COAST: Landscape = { size: 48, level: (x) => Number(x >= 44) * 4, isWater: (x) => x < 44, starts: [{ x: 74, y: 48 }, { x: 74, y: 60 }] };
const EDGE = at(44, 48), SEA = at(32, 48), INLAND = at(56, 48), SHORE = at(43, 48);
const isAt = (unit: any, { rx, ry }: Place, margin = 2) => Math.max(Math.abs(unit.tile.rx - rx), Math.abs(unit.tile.ry - ry)) <= margin;

describe.skipIf(!hasGameFiles)('a cliff at the water', () => {
    test('becomes a landing place for what swims and drives, not for ships', async () => {
        const match = await startMatch(MAP, breakable, {}, COAST);
        match.step(1);
        [SpeedType.Hover, SpeedType.Amphibious].forEach((speed) => expect(hasWay(match, SEA, INLAND, speed)).toBe(false));
        bomb(match, EDGE);
        match.step(1);
        expect([42, 43, 44, 45].map((rx) => tileAt(match, at(rx, 48)).landType)).toEqual(Array(4).fill(LandType.Rubble));
        [SpeedType.Hover, SpeedType.Amphibious].forEach((speed) => expect(hasWay(match, SEA, INLAND, speed)).toBe(true));
        expect(hasWay(match, SHORE, INLAND, SpeedType.Foot)).toBe(true);
        expect([canStand(match, SHORE, SpeedType.Float), canStand(match, at(41, 48), SpeedType.Float)]).toEqual([false, true]);
        for (let rx = 43; rx < 50; rx++) {
            bomb(match, at(rx, 48));
            match.step(1);
        }
        expect(tileAt(match, SHORE)).toMatchObject({ z: 0, rampType: 0, landType: LandType.Road });
        expect(hasWay(match, SHORE, INLAND, SpeedType.Wheel)).toBe(true);
        expect(canStand(match, SHORE, SpeedType.Float)).toBe(false);
        // Nobody walks on the sea behind it.
        expect(canStand(match, at(41, 48), SpeedType.Foot)).toBe(false);
    }, 120000);
    test('is brought down by a dreadnought, and people land there from a hovercraft that had come down over it', async () => {
        const match = await startMatch(MAP, breakable, {}, COAST), { breaches } = recordBreaches(match);
        match.reveal(0);
        const ship = match.spawn('DRED', 0, 28, 48), craft = match.spawn('LCRF', 0, INLAND.rx, INLAND.ry), people = [46, 47, 49].map((ry) => match.spawn('E1', 0, 57, ry));
        match.step(1);
        match.order(people, OrderType.EnterTransport, INLAND, craft);
        stepUntil(match, 600, () => craft.transportTrait.units.length === 3);
        expect(craft.transportTrait.units).toHaveLength(3);
        match.order([ship], OrderType.ForceAttack, EDGE);
        const fallen = stepUntil(match, 3000, () => !!breaches.length);
        console.info(`one dreadnought: the cliff falls after ${Math.round(fallen / 15)} s`);
        match.order([ship], OrderType.Stop, SEA);
        match.order([craft], OrderType.Move, SEA);
        stepUntil(match, 900, () => isAt(craft, SEA));
        expect(craft.tile.landType).toBe(LandType.Water);
        match.order([craft], OrderType.Move, SHORE);
        stepUntil(match, 900, () => isAt(craft, SHORE, 0));
        expect(craft.tile).toBe(tileAt(match, SHORE));
        match.order([craft], OrderType.DeploySelected, SHORE);
        stepUntil(match, 600, () => !craft.transportTrait.units.length);
        expect(people.every((person) => person.isSpawned)).toBe(true);
        match.order(people, OrderType.Move, INLAND);
        stepUntil(match, 1500, () => people.every((person) => isAt(person, INLAND)));
        expect(people.map((person) => [person.isDestroyed, person.tile.z])).toEqual(Array(3).fill([false, 4]));
    }, 240000);
    test('and so do rockets from the land', async () => {
        const match = await startMatch(MAP, breakable, {}, COAST), { breaches } = recordBreaches(match);
        match.reveal(0);
        const launchers = [46, 50].map((ry) => match.spawn('V3', 0, 57, ry));
        match.step(1);
        match.order(launchers, OrderType.ForceAttack, EDGE);
        const fallen = stepUntil(match, 3000, () => !!breaches.length);
        console.info(`two V3: the cliff falls after ${Math.round(fallen / 15)} s`);
        expect(breaches[0].event.cells.length).toBeGreaterThan(12);
    }, 240000);
    test('leaves a ship that lies below in peace and free to go', async () => {
        const match = await startMatch(MAP, breakable, {}, COAST), ship = match.spawn('DEST', 0, 43, 48);
        match.step(1);
        bomb(match, EDGE);
        match.step(1);
        expect(tileAt(match, EDGE).z).toBeLessThan(4);
        expect(ship.isDestroyed).toBe(false);
        expect(ship.tile.landType).toBe(LandType.Water);
        match.order([ship], OrderType.Move, SEA);
        stepUntil(match, 900, () => isAt(ship, SEA));
        expect(isAt(ship, SEA)).toBe(true);
    }, 120000);
});

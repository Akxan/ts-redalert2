import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { BreachCause, type CellChange } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { CLIFF_STRENGTH, getRockBlast } from '@/game/breach/rockPower';
import { DIRECTIONS, findWall } from '@/game/breach/findCut';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { NukeEffect } from '@/game/superweapon/NukeEffect';
import { OrderType } from '@/game/order/OrderType';
import { Prng } from '@/game/Prng';
import { LandType } from '@/game/type/LandType';
import { SpeedType } from '@/game/type/SpeedType';
import { hasGameFiles, type HeadlessMatch, loadBots, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map';
/** Foot of a straight cliff of four levels. The high ground behind it is 18 cells deep, a ramp leads down on its other side. */
const FOOT = { rx: 49, ry: 57 };
const breakable = { breakableTerrain: true };
// Whole matches take a while on a busy computer.
setDefaultTimeout(60000);

function recordBreaches({ game }: HeadlessMatch): { tick: number; event: TerrainBreachEvent }[] {
    const breaches: { tick: number; event: TerrainBreachEvent }[] = [], start = game.currentTick;
    game.events.subscribe((event: any) => {
        if (event.type === EventType.TerrainBreach) {
            breaches.push({ tick: game.currentTick - start, event });
        }
    });
    return breaches;
}
/** Four tanks of a kind that fire at the foot of the cliff. */
function besiege(match: HeadlessMatch, unit: string): any[] {
    match.reveal(0);
    const tanks = [55, 56, 57, 58].map((ry) => match.spawn(unit, 0, 45, ry));
    match.step(1);
    match.order(tanks, OrderType.ForceAttack, FOOT);
    return tanks;
}
const tileAt = ({ game }: HeadlessMatch, rx: number, ry: number) => game.map.tiles.getByMapCoords(rx, ry);
const bomb = (match: HeadlessMatch, at: { rx: number; ry: number }, power = 1000, radius = 0) =>
    match.game.breachTrait!.strike({ power, falloff: 0.5, radius, isTotal: false, tile: tileAt(match, at.rx, at.ry) });
/** Hits a wall or a slope anywhere on the map, the same one in every copy of a match that has got the same numbers. */
function bombAnywhere(match: HeadlessMatch, random: Prng): void {
    const { plan } = (match.game.breachTrait as any).excavation, tiles = match.game.map.tiles.getAll() as any[];
    for (let i = 0; i < 300; i++) {
        const { rx, ry } = tiles[random.generateRandomInt(0, tiles.length - 1)];
        if (plan.changed.get(plan.indexOf(rx, ry))?.loose || DIRECTIONS.some((direction) => findWall(plan, rx, ry, direction))) {
            bomb(match, { rx, ry }, random.generateRandomInt(1, 4) * 500, random.generateRandomInt(0, 2));
            return;
        }
    }
}
const hasWay = ({ game }: HeadlessMatch, from: { rx: number; ry: number }, to: { rx: number; ry: number }, speedType: SpeedType) => {
    const { terrain, tiles } = game.map, isInfantry = speedType === SpeedType.Foot;
    const islands = terrain.getIslandIdMap(speedType, isInfantry);
    const [start, end] = [from, to].map(({ rx, ry }) => islands.get(tiles.getByMapCoords(rx, ry), false));
    return start !== undefined && start === end;
};

describe.skipIf(!hasGameFiles)('BreachTrait', () => {
    test('is not there without the option', async () => {
        const match = await startMatch(MAP), breaches = recordBreaches(match);
        besiege(match, 'MTNK');
        match.step(600);
        expect(match.game.breachTrait).toBeUndefined();
        expect(match.game.map.tiles.brokenGround).toBeUndefined();
        expect(breaches).toHaveLength(0);
    });
    test('four medium tanks bring a piece of a cliff down in about 25 seconds and then make a way', async () => {
        const match = await startMatch(MAP, breakable), breaches = recordBreaches(match);
        besiege(match, 'MTNK');
        match.step(1300);
        expect(breaches.map(({ event }) => event.cause)).toEqual([BreachCause.Collapse, BreachCause.Crush, BreachCause.Crush, BreachCause.Advance]);
        const [first] = breaches;
        expect(first.tick).toBeGreaterThan(22 * 15);
        expect(first.tick).toBeLessThan(30 * 15);
        expect(first.event.center).toBe(tileAt(match, 50, 57));
        expect(first.event.direction).toEqual({ x: 1, y: 0 });
        expect(first.event.blow!.x).toBeGreaterThan(0);
    });
    test('guns follow the slope through the high ground after a single order and rest when the way is done', async () => {
        const match = await startMatch(MAP, breakable), tanks = besiege(match, 'HTNK');
        for (let ticks = 0; ticks < 9000 && (!ticks || tanks.some((tank) => tank.unitOrderTrait.hasTasks())); ticks += 150) {
            match.step(150);
        }
        expect(tanks.every((tank) => !tank.unitOrderTrait.hasTasks())).toBe(true);
        for (let rx = 50; rx < 72; rx++) {
            expect([rx, tileAt(match, rx, 57).z, tileAt(match, rx, 57).rampType]).toEqual([rx, 0, 0]);
        }
        // They had to drive on to reach it, and nobody was hurt by his own stones.
        expect(tanks.every((tank) => tank.tile.rx > 55 && tank.healthTrait.health === 100)).toBe(true);
    });
    test('rifles crack a wall but never bring it down', async () => {
        const match = await startMatch(MAP, breakable), breaches = recordBreaches(match), damage = () => match.game.breachTrait!.getDamage(tileAt(match, 50, 57));
        match.reveal(0);
        const rifles = Array.from({ length: 12 }, (_, i) => match.spawn(i % 2 ? 'E1' : 'E2', 0, 46 + i % 3, 55 + (i >> 2)));
        match.step(1);
        match.order(rifles, OrderType.ForceAttack, FOOT);
        match.step(300);
        const early = damage();
        expect(early).toBeGreaterThan(0);
        match.step(2700);
        expect(damage()).toBe(0.75);
        expect(early).toBeLessThan(0.5);
        expect(breaches).toHaveLength(0);
        bomb(match, FOOT, 250);
        match.step(1);
        expect(breaches.length).toBeGreaterThan(0);
    });
    test('flames, electricity and dogs do nothing to rock', async () => {
        const match = await startMatch(MAP, breakable);
        match.reveal(0);
        const people = ['SHK', 'DOG'].map((name, i) => match.spawn(name, 0, 47, 55 + i));
        match.step(1);
        match.order(people, OrderType.ForceAttack, FOOT);
        match.step(900);
        expect(match.game.breachTrait!.getDamage(tileAt(match, 50, 57))).toBe(0);
    });
    test('the slope leads up for tracks and people first, for wheels as soon as the rubble is crushed', async () => {
        const match = await startMatch(MAP, breakable), low = { rx: 40, ry: 57 }, high = { rx: 55, ry: 62 };
        // The ramp on the other side of the plateau leads up in any case, so a part of the plateau is looked at from the slope.
        match.step(1);
        const slope = { rx: 50, ry: 57 };
        bomb(match, FOOT);
        match.step(1);
        expect(tileAt(match, slope.rx, slope.ry).landType).toBe(LandType.Rubble);
        expect(hasWay(match, low, slope, SpeedType.Track)).toBe(true);
        expect(hasWay(match, slope, high, SpeedType.Foot)).toBe(true);
        expect(match.game.map.terrain.getPassableSpeed(tileAt(match, slope.rx, slope.ry), SpeedType.Wheel, false, false)).toBe(0);
        bomb(match, slope);
        match.step(1);
        expect(hasWay(match, low, { rx: 52, ry: 57 }, SpeedType.Wheel)).toBe(true);
    });
    test('goes through the high ground to the other side and leaves flat ground that can be built on', async () => {
        const match = await startMatch(MAP, breakable);
        match.step(1);
        for (let rx = 49; rx < 74; rx++) {
            bomb(match, { rx, ry: 57 }, 2000);
            match.step(1);
        }
        for (let rx = 50; rx < 74; rx++) {
            const { z, rampType, landType } = tileAt(match, rx, 57);
            expect([rx, z, rampType, match.game.rules.getLandRules(landType).buildable]).toEqual([rx, 0, 0, true]);
        }
        expect(hasWay(match, { rx: 40, ry: 57 }, { rx: 60, ry: 57 }, SpeedType.Wheel)).toBe(true);
        // Its sides are cliffs.
        expect(tileAt(match, 55, 54).z).toBe(4);
        expect(hasWay(match, { rx: 60, ry: 57 }, { rx: 60, ry: 54 }, SpeedType.Foot)).toBe(true);
        const { path } = { path: match.game.map.terrain.computePath(SpeedType.Foot, true, tileAt(match, 60, 57), false, tileAt(match, 60, 54), false) };
        expect(path.length).toBeGreaterThan(8);
    });
    test('people under the rocks die, tanks sink with their ground and are hurt', async () => {
        const match = await startMatch(MAP, breakable);
        const below = match.spawn('E1', 0, 49, 57), edge = match.spawn('E2', 1, 50, 57), tank = match.spawn('HTNK', 1, 50, 56), far = match.spawn('E1', 0, 44, 57);
        match.step(1);
        bomb(match, FOOT);
        match.step(1);
        expect([below, edge, tank, far].map(({ isDestroyed }) => isDestroyed)).toEqual([true, true, false, false]);
        expect(tank.healthTrait.health).toBeLessThan(75);
        expect(tank.tile.z).toBe(2);
        expect(tank.position.tileElevation).toBe(0);
    });
    test('a building holds the ground under it until it is gone', async () => {
        const match = await startMatch(MAP, breakable);
        const house = match.spawn('GAPILE', 0, 50, 56);
        match.step(1);
        bomb(match, FOOT);
        match.step(1);
        const before = tileAt(match, 50, 57).z;
        expect(before).toBe(4);
        expect(match.game.breachTrait!.describe(tileAt(match, 50, 57))).toMatchObject({ kind: 'wall', isHeld: true });
        match.game.destroyObject(house);
        match.step(30);
        bomb(match, FOOT, 10);
        match.step(1);
        expect(tileAt(match, 50, 57).z).toBeLessThan(4);
    });
    test('a nuclear strike tears a wide bay into the high ground', async () => {
        const match = await startMatch(MAP, breakable), breaches = recordBreaches(match), low = { rx: 40, ry: 57 };
        match.step(1);
        new NukeEffect(undefined as any, match.game.getCombatants()[0] as any, tileAt(match, FOOT.rx, FOOT.ry) as any, 'NukePayload').onStart(match.game);
        match.step(300);
        // It all comes down within a second, but not in a single tick.
        expect(breaches[breaches.length - 1].tick - breaches[0].tick).toBeLessThanOrEqual(15);
        expect([54, 55, 56, 57, 58, 59, 60, 61].filter((ry) => tileAt(match, 52, ry).z === 0).length).toBeGreaterThan(6);
        expect(hasWay(match, low, { rx: 60, ry: 57 }, SpeedType.Wheel)).toBe(true);
    });
    test('a few missiles, bombs or charges do what a tank needs minutes for', async () => {
        const match = await startMatch(MAP, breakable), { game } = match, { v3Warhead, dMislWarhead, ivanWarhead, c4Warhead } = game.rules.combatDamage as any;
        const count = (warhead: string, damage: number) => {
            const rules = game.rules.getWarhead(warhead), { power } = getRockBlast(rules, damage, rules.cellSpread, [ivanWarhead, c4Warhead])!;
            return Math.ceil(CLIFF_STRENGTH / power);
        };
        expect([count(v3Warhead, 200), count(dMislWarhead, 300), count('BlimpHE', 250), count(ivanWarhead, 400), count(c4Warhead, 2500), count('DemobombWH', 300)]).toEqual([4, 3, 3, 2, 1, 1]);
        expect(getRockBlast(game.rules.getWarhead('SA'), 100, 0, [])).toEqual({ power: 20, falloff: 0, radius: 0, isTotal: false, isGunfire: true });
    });
    test('a cliff at the border of the map never cracks', async () => {
        const match = await startMatch(MAP, breakable), { tiles } = match.game.map, cracks: any[] = [];
        match.step(1);
        const border = tiles.getAll().filter((tile: any) => tiles.brokenGround!.isEdge(tile) && !match.game.breachTrait!.describe(tile));
        expect(border.length).toBeGreaterThan(0);
        match.game.events.subscribe((event: any) => event.type === EventType.RockDamage && cracks.push(event));
        border.forEach((tile: any) => bomb(match, tile, 600));
        match.step(1);
        expect(cracks.filter(({ tile }) => border.includes(tile))).toHaveLength(0);
    });
    test('nobody loses the only way down from a hill', async () => {
        const match = await startMatch(MAP, breakable), { tiles } = match.game.map;
        match.step(1);
        // Without the ramp of the map there is only the slope of the cut.
        const guest = match.spawn('E1', 1, 60, 50);
        for (let rx = 49; rx < 74; rx++) {
            bomb(match, { rx, ry: 57 }, 2000);
            match.step(31);
        }
        expect(guest.isDestroyed).toBe(false);
        expect(hasWay(match, guest.tile, { rx: 40, ry: 57 }, SpeedType.Foot)).toBe(true);
        expect(tiles.getByMapCoords(55, 57).z).toBe(0);
    });
    test('is the same on two computers, tick by tick', async () => {
        const matches = [await startMatch(MAP, breakable), await startMatch(MAP, breakable)];
        matches.forEach((match) => besiege(match, 'HTNK'));
        for (let i = 0; i < 30; i++) {
            const states = matches.map((match) => {
                match.step(30);
                return match.game.getHash();
            });
            expect(states[1]).toBe(states[0]);
        }
        expect(matches[0].game.breachTrait!.cuts).toHaveLength(1);
        expect(matches[0].game.breachTrait!.getHash()).not.toBe(0);
    });
    test('hands out what every cell was before', async () => {
        const match = await startMatch(MAP, breakable), breaches = recordBreaches(match);
        match.step(1);
        const heights = new Map(match.game.map.tiles.getAll().map((tile: any) => [tile, tile.z]));
        bomb(match, FOOT);
        match.step(1);
        const { cells } = breaches[0].event;
        cells.forEach(({ tile, before, after }: CellChange) => {
            expect(before.z).toBe(heights.get(tile)!);
            expect(after.z).toBe(tile.z);
        });
        const moved = match.game.map.tiles.getAll().filter((tile: any) => tile.z !== heights.get(tile));
        expect(moved.every((tile: any) => cells.some((change) => change.tile === tile))).toBe(true);
    });
    test('units on their way go on while cliffs fall all around them, and none is stuck', async () => {
        const matches = await Promise.all([0, 1].map(async () => {
            const match = await startMatch(MAP, breakable), random = Prng.factory('drive', 1), tiles = match.game.map.tiles.getAll() as any[];
            match.step(1);
            const pick = (canStand: (tile: any) => boolean) => {
                let tile;
                do {
                    tile = tiles[random.generateRandomInt(0, tiles.length - 1)];
                } while (!match.game.map.isWithinBounds(tile) || !canStand(tile));
                return tile;
            };
            const units = Array.from({ length: 30 }, (_, i) => {
                const { rx, ry } = pick((tile) => match.game.map.terrain.getPassableSpeed(tile, SpeedType.Wheel, false, false) > 0 && !match.game.map.getObjectsOnTile(tile).length);
                return match.spawn(['MTNK', 'E1', 'HARV', 'HTNK', 'FV'][i % 5], 0, rx, ry);
            });
            return { match, random, units, pick, stays: new Map<any, { tile: any; checks: number }>() };
        }));
        for (let i = 0; i < 40; i++) {
            const states = matches.map(({ match, random, units, pick, stays }) => {
                units.forEach((unit, k) => {
                    const goal = pick(() => true);
                    if (!unit.isDestroyed && (i + k) % 4 === 0) {
                        match.order([unit], OrderType.Move, goal);
                    }
                });
                bombAnywhere(match, random);
                match.step(20);
                units.filter((unit) => !unit.isDestroyed).forEach((unit) => {
                    const isLost = !match.game.map.terrain.getPassableSpeed(unit.tile, unit.rules.speedType, unit.isInfantry(), unit.onBridge, [], true), last = stays.get(unit);
                    const checks = isLost && last?.tile === unit.tile ? last!.checks + 1 : 0;
                    stays.set(unit, { tile: unit.tile, checks });
                    expect(checks).toBeLessThan(4);
                    expect(Number.isFinite(unit.position.worldPosition.y)).toBe(true);
                });
                return match.game.getHash();
            });
            expect(states[1]).toBe(states[0]);
        }
        expect(matches[0].match.game.breachTrait!.cuts.length).toBeGreaterThan(10);
    }, 60000);
    test('computer players go on building on ground that changes, and two copies stay equal', async () => {
        const ai = (countryId: number, startPos: number) => ({ difficulty: AiDifficulty.Medium, countryId, colorId: startPos, startPos, teamId: startPos });
        const { log, info, debug } = console;
        Object.assign(console, { log: () => { }, info: () => { }, debug: () => { } });
        try {
            const options = { ...breakable, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }], aiPlayers: [ai(0, 1), ai(8, 2)] };
            const matches = await Promise.all([0, 1].map(async () => ({ match: await startMatch(MAP, options as any, loadBots()), random: Prng.factory('bots', 1) })));
            matches.forEach(({ match }) => match.step(1));
            for (let i = 0; i < 120; i++) {
                const states = matches.map(({ match, random }) => {
                    bombAnywhere(match, random);
                    match.step(20);
                    return match.game.getHash();
                });
                expect(states[1]).toBe(states[0]);
            }
            const { game } = matches[0].match, bots = game.getCombatants().filter((player: any) => player.isAi) as any[];
            expect(game.breachTrait!.cuts.length).toBeGreaterThan(20);
            expect(bots).toHaveLength(2);
            bots.forEach((bot) => expect(bot.getOwnedObjects().filter((object: any) => object.isBuilding()).length).toBeGreaterThan(2));
        }
        finally {
            Object.assign(console, { log, info, debug });
        }
    }, 60000);
});

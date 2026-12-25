import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { BreachCause } from '@/game/breach/groundTypes';
import { getRockBlast } from '@/game/breach/rockPower';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, canStand, hasWay, type Place, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
const SMALL = at(42, 40), BIG = at(45, 40), FENCE = at(48, 40), BOXES = at(48, 43), TREE = at(48, 46), DRILL = at(42, 47), ICE = at(36, 47), ROCKY = at(36, 43);
const GROUND_SPEEDS = [SpeedType.Foot, SpeedType.Track, SpeedType.Wheel, SpeedType.Hover, SpeedType.Amphibious];
/** A meadow with one of everything that could be broken. */
const SCENERY: Landscape = {
    size: 40,
    overlays: [{ name: 'TROCK01', ...SMALL }, { name: 'TROCK04', ...BIG }, { name: 'FENCE01', ...FENCE }],
    terrain: [{ name: 'BOXES01', ...BOXES }, { name: 'TREE01', ...TREE }, { name: 'TIBTRE01', ...DRILL }, { name: 'ICE01', ...ICE }],
};
/** High ground from one side of the map to the other with a gap that boulders close. */
const GAP: Landscape = {
    size: 40, level: (x, y) => Number(x >= 40 && x < 44 && Math.abs(y - 40) > 2) * 4,
    overlays: [38, 39, 40, 41, 42].map((ry) => ({ name: ry % 2 ? 'TROCK02' : 'TROCK03', rx: 41, ry })),
};
const objectsOn = (match: HeadlessMatch, place: Place) => match.game.map.getObjectsOnTile(tileAt(match, place)).filter((object: any) => !object.isSmudge()).map(({ name }: any) => name);
const canBuild = ({ game }: HeadlessMatch, { rx, ry }: Place) => game.getConstructionWorker(game.getCombatants()[0]).canPlaceAt('GAPILL', game.map.tiles.getByMapCoords(rx, ry) as any, { ignoreAdjacent: true });
/** The maps at hand have no rocky ground, so a cell is made rocky before the match looks at it. */
function makeRocky(match: HeadlessMatch, place: Place): void {
    const tile = tileAt(match, place);
    tile.terrainType = TerrainType.Rock1;
    match.game.map.tileOccupation.refreshLandType(tile);
    match.game.map.terrain.invalidateTiles([tile]);
}

describe.skipIf(!hasGameFiles)('rocks', () => {
    test('crack, split and are gone, and their cells are as good as any other', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY), { breaches, cracks } = recordBreaches(match), { breachTrait } = match.game;
        makeRocky(match, ROCKY);
        match.reveal(0);
        match.step(1);
        const rocks = [{ place: SMALL, name: 'TROCK01', hits: 6 }, { place: BIG, name: 'TROCK04', hits: 9 }, { place: ROCKY, name: '', hits: 12 }], HIT = 50;
        for (const { place, name, hits } of rocks) {
            const boulder = match.game.map.getObjectsOnTile(tileAt(match, place))[0];
            expect(GROUND_SPEEDS.filter((speed) => canStand(match, place, speed))).toEqual([]);
            expect(canBuild(match, place)).toBe(false);
            expect(breachTrait!.describe(tileAt(match, place))).toEqual({ kind: 'rock', damage: 0, isHeld: false });
            for (let hit = 1; hit < hits; hit++) {
                bomb(match, place, HIT);
                match.step(1);
                expect(breachTrait!.describe(tileAt(match, place))!.damage).toBeCloseTo(hit / hits);
            }
            expect(breaches).toHaveLength(0);
            expect(cracks.splice(0).map(({ tile, stage, object, direction }) => [tile, stage, object, direction])).toEqual([1, 2].map((stage) => [tileAt(match, place), stage, boulder, undefined]));
            bomb(match, place, HIT);
            match.step(1);
            expect(breaches).toHaveLength(1);
            expect(breaches.pop()!.event).toMatchObject({ cause: BreachCause.Rock, center: tileAt(match, place), direction: { x: 0, y: 0 }, power: HIT, cutId: 0 });
            expect(breachTrait!.describe(tileAt(match, place))).toBeUndefined();
            expect(breachTrait!.brokenRocks.get(place.rx + place.ry * match.game.map.tiles.getMapSize().width)).toBe(name);
            expect(objectsOn(match, place)).toEqual([]);
            expect(GROUND_SPEEDS.filter((speed) => canStand(match, place, speed))).toEqual(GROUND_SPEEDS);
            expect(canBuild(match, place)).toBe(true);
            expect(tileAt(match, place).z).toBe(0);
        }
        expect(tileAt(match, ROCKY).landType).toBe(LandType.Road);
    }, 60000);
    test('bullets crack a boulder bit by bit and never break it, a shell does', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY), { breaches, cracks } = recordBreaches(match), damage = () => match.game.breachTrait!.describe(tileAt(match, SMALL))?.damage;
        match.reveal(0);
        match.step(1);
        const soldiers = [0, 1, 2, 3, 4, 5].map((i) => match.spawn('E1', 0, SMALL.rx - 3 + i % 2, SMALL.ry - 1 + (i >> 1)));
        match.step(5);
        match.order(soldiers, OrderType.ForceAttack, SMALL);
        const steps = [200, 200, 200].map((ticks) => (match.step(ticks), damage()!));
        expect(steps[0]).toBeGreaterThan(0);
        expect(steps[1]).toBeGreaterThan(steps[0]);
        stepUntil(match, 3000, () => damage() === 0.75);
        match.step(600);
        expect(damage()).toBe(0.75);
        expect(cracks.map(({ stage }) => stage)).toEqual([1, 2]);
        expect(breaches).toHaveLength(0);
        soldiers.forEach((soldier) => match.game.unspawnObject(soldier));
        const tank = match.spawn('HTNK', 0, SMALL.rx - 4, SMALL.ry);
        match.order([tank], OrderType.ForceAttack, SMALL);
        expect(stepUntil(match, 600, () => breaches.length > 0)).toBeLessThan(400);
        expect(objectsOn(match, SMALL)).toEqual([]);
    }, 60000);
    test('the stronger a shell is, the more it does and the further it reaches', async () => {
        const match = await startMatch(MAP, breakable, {}, GAP), { game } = match;
        const work = (warhead: string, damage: number) => {
            const rules = game.rules.getWarhead(warhead) as any;
            return getRockBlast(rules, damage, rules.cellSpread, [])!;
        };
        // A rifle, a tank, an Apocalypse, a V3 rocket and a nuclear strike.
        const blasts = [work('SA', 15), work((game.rules as any).getWeapon('120mm').warhead, 90), work('ApocAP', 100), work(game.rules.combatDamage.v3Warhead as any, 200), work('NUKE', 1000)];
        expect(blasts.map(({ isGunfire }) => !!isGunfire)).toEqual([true, false, false, false, false]);
        blasts.slice(1).forEach(({ power, radius }, i) => {
            expect(power).toBeGreaterThan(blasts[i].power);
            expect(radius).toBeGreaterThanOrEqual(blasts[i].radius);
        });
        // The rocket opens three cells of a row of boulders at once, for which a tank has to aim anew each time.
        match.step(1);
        const rows = [38, 39, 40, 41, 42].map((ry) => at(41, ry)), left = () => rows.filter((place) => objectsOn(match, place).length).length;
        const { power, falloff, radius } = blasts[3];
        for (let i = 0; i < 3; i++) {
            match.game.breachTrait!.strike({ power, falloff, radius, isTotal: false, tile: tileAt(match, rows[2]) });
            match.step(1);
        }
        expect(left()).toBe(2);
        // One of a tank only takes what it was aimed at, with however many shells.
        const tank = blasts[1], last = rows.find((place) => objectsOn(match, place).length)!;
        for (let i = 0; i < 20; i++) {
            match.game.breachTrait!.strike({ ...tank, tile: tileAt(match, last) });
            match.step(1);
        }
        expect(left()).toBe(1);
    }, 60000);
    test('fences and boxes break at once, trees, ice and ore drills do not count as rock', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY), { breaches, cracks } = recordBreaches(match);
        match.step(1);
        [FENCE, BOXES].forEach((place) => bomb(match, place, 100));
        match.step(1);
        expect(breaches.map(({ event }) => [event.cause, event.center])).toEqual([FENCE, BOXES].map((place) => [BreachCause.Rock, tileAt(match, place)]));
        [FENCE, BOXES].forEach((place) => {
            expect(objectsOn(match, place)).toEqual([]);
            expect(canStand(match, place, SpeedType.Wheel)).toBe(true);
        });
        [TREE, DRILL, ICE].forEach((place) => bomb(match, place, 5000));
        match.step(1);
        expect([TREE, DRILL, ICE].map((place) => objectsOn(match, place)[0])).toEqual(['TREE01', 'TIBTRE01', 'ICE01']);
        expect(breaches).toHaveLength(2);
        expect(cracks).toHaveLength(0);
    }, 60000);
    test('an explosion works on everything around it, less further away', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY);
        match.step(1);
        bomb(match, at(43, 40), 200, 2);
        match.step(1);
        const damages = [SMALL, BIG, FENCE].map((place) => match.game.breachTrait!.describe(tileAt(match, place))!.damage);
        expect(damages).toEqual([150 / 300, 100 / 450, 0]);
    }, 60000);
    test('tanks shoot them to pieces after one order and then rest, two riflemen hardly scratch them', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY);
        match.reveal(0);
        const tanks = [38, 39, 40, 41].map((ry) => match.spawn('MTNK', 0, 38, ry)), others = [44, 45].map((ry) => match.spawn('MTNK', 0, 44, ry)), people = [37, 38].map((ry) => match.spawn('E1', 0, 45, ry));
        match.step(1);
        match.order(tanks, OrderType.ForceAttack, SMALL);
        match.order(others, OrderType.ForceAttack, BOXES);
        match.order(people, OrderType.ForceAttack, BIG);
        // Eight hits with 38 each.
        const ticks = stepUntil(match, 900, () => !objectsOn(match, SMALL).length);
        expect(ticks).toBeGreaterThan(50);
        expect(ticks).toBeLessThan(250);
        match.step(120);
        expect(objectsOn(match, BOXES)).toEqual([]);
        expect([...tanks, ...others].filter((tank) => tank.unitOrderTrait.hasTasks())).toEqual([]);
        expect(match.game.breachTrait!.describe(tileAt(match, BIG))!.damage).toBeLessThan(0.2);
    }, 60000);
    test('tanks rest as well when they have broken rocky ground', async () => {
        const match = await startMatch(MAP, breakable, {}, SCENERY);
        makeRocky(match, ROCKY);
        match.reveal(0);
        const tanks = [41, 42, 43, 44].map((ry) => match.spawn('HTNK', 0, 32, ry));
        match.step(1);
        match.order(tanks, OrderType.ForceAttack, ROCKY);
        stepUntil(match, 900, () => canStand(match, ROCKY, SpeedType.Wheel));
        expect(tileAt(match, ROCKY).terrainType).toBe(TerrainType.Dirt);
        match.step(60);
        expect(tanks.filter((tank) => tank.unitOrderTrait.hasTasks())).toEqual([]);
    }, 60000);
    test('open a gap that they have closed', async () => {
        const match = await startMatch(MAP, breakable, {}, GAP), west = at(34, 40), east = at(50, 40);
        match.reveal(0);
        const tank = match.spawn('HARV', 0, west.rx, west.ry);
        match.step(1);
        expect(GROUND_SPEEDS.filter((speed) => hasWay(match, west, east, speed))).toEqual([]);
        bomb(match, at(41, 40), 600);
        match.step(1);
        expect(GROUND_SPEEDS.filter((speed) => hasWay(match, west, east, speed))).toEqual(GROUND_SPEEDS);
        match.order([tank], OrderType.Move, east);
        stepUntil(match, 900, () => tank.tile === tileAt(match, east));
        expect([tank.tile.rx, tank.tile.ry]).toEqual([50, 40]);
    }, 60000);
    test('at the foot of a cliff break beside it, and what a cliff hides stays closed', async () => {
        const land: Landscape = { size: 40, level: (x) => Number(x >= 44) * 4, overlays: [{ name: 'TROCK01', rx: 43, ry: 40 }, { name: 'TROCK01', rx: 38, ry: 40 }] };
        const match = await startMatch(MAP, breakable, {}, land), { breachTrait, map } = match.game, foot = at(43, 40), hidden = at(38, 40);
        (map.tiles as any).hiddenTiles.add(tileAt(match, hidden));
        match.step(1);
        // The wall comes first for whoever looks at it, but the boulder before it feels every hit as well.
        expect(breachTrait!.describe(tileAt(match, foot))).toMatchObject({ kind: 'wall' });
        [foot, hidden].forEach((place) => bomb(match, place, 600));
        match.step(1);
        [foot, hidden].forEach((place) => expect(objectsOn(match, place)).toEqual([]));
        expect(breachTrait!.getDamage(tileAt(match, at(44, 40)))).toBe(0.6);
        expect(canStand(match, hidden, SpeedType.Track)).toBe(false);
    }, 60000);
    test('are a part of what players compare', async () => {
        const matches = [await startMatch(MAP, breakable, {}, SCENERY), await startMatch(MAP, breakable, {}, SCENERY)], [one, other] = matches;
        matches.forEach((match) => match.step(1));
        bomb(one, SMALL, 100);
        matches.forEach((match) => match.step(1));
        expect(one.game.getHash()).not.toBe(other.game.getHash());
        bomb(other, SMALL, 100);
        matches.forEach((match) => match.step(1));
        expect(one.game.getHash()).toBe(other.game.getHash());
        expect((one.game.breachTrait as any).debugGetState().rocks.work).toHaveLength(1);
    }, 60000);
    test('stand for ever without the option', async () => {
        const match = await startMatch(MAP, {}, {}, SCENERY);
        match.reveal(0);
        const tanks = [38, 39].map((ry) => match.spawn('HTNK', 0, 38, ry)), others = [44, 45].map((ry) => match.spawn('HTNK', 0, 44, ry));
        match.step(1);
        match.order(tanks, OrderType.ForceAttack, SMALL);
        match.order(others, OrderType.ForceAttack, BOXES);
        match.step(900);
        expect([SMALL, BOXES].map((place) => objectsOn(match, place)[0])).toEqual(['TROCK01', 'BOXES01']);
        // Nobody fires at boxes in the original game.
        expect(others.some((tank) => tank.unitOrderTrait.hasTasks())).toBe(false);
    }, 60000);
});

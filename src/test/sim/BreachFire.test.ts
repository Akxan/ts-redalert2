import { describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { PointerType } from '@/engine/type/PointerType';
import { getRockBlast } from '@/game/breach/rockPower';
import { CollisionHelper } from '@/game/gameobject/unit/CollisionHelper';
import { CollisionType } from '@/game/gameobject/unit/CollisionType';
import { LosHelper } from '@/game/gameobject/unit/LosHelper';
import { Loose } from '@/game/breach/GroundPlan';
import { AttackOrder } from '@/game/order/AttackOrder';
import { OrderType } from '@/game/order/OrderType';
import { at, bomb, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
/** Low ground in the west, high ground in the east. The wall between them faces west. */
const EDGE = at(44, 40), FOOT = at(43, 40);
const CLIFF: Landscape = { size: 40, level: (x) => Number(x >= EDGE.rx) * 4 };
const targetOf = (unit: any) => unit.attackTrait.currentTarget?.tile;

describe.skipIf(!hasGameFiles)('fire at rock', () => {
    test('who is told to fire at the edge of a cliff from below fires at the wall under it and stays there', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { breaches } = recordBreaches(match);
        match.reveal(0);
        const tanks = [37, 38, 39, 40, 41, 42].map((ry) => match.spawn('HTNK', 0, 37, ry)), above = match.spawn('HTNK', 0, 50, 40);
        match.step(1);
        const order = new AttackOrder(match.game, { forceAttack: true });
        order.set(tanks[0], match.game.createTarget(undefined, tileAt(match, EDGE)));
        expect(order.isValid()).toBe(true);
        match.order([...tanks, above], OrderType.ForceAttack, EDGE);
        match.step(60);
        tanks.forEach((tank) => expect(targetOf(tank)).toBe(tileAt(match, FOOT)));
        expect(targetOf(above)).toBe(tileAt(match, EDGE));
        // The pointer says that they are in range and see it.
        expect(order.getPointerType(false, tanks)).toBe(PointerType.AttackRange);
        stepUntil(match, 900, () => !!breaches.length);
        expect(breaches[0].event.center).toBe(tileAt(match, EDGE));
        expect(tanks.every((tank) => tank.tile.rx < EDGE.rx && tank.tile.z === 0)).toBe(true);
    }, 120000);
    test('finds the wall that faces the gun, and none on the other side of a hill', async () => {
        const hill: Landscape = { size: 40, level: (x, y) => Number(Math.abs(x - 40) < 2 && Math.abs(y - 40) < 2) * 4 };
        const match = await startMatch(MAP, breakable, {}, hill), { breachTrait } = match.game;
        match.step(1);
        const find = (edge: [number, number], from: [number, number]) => {
            const foot = breachTrait!.findFoot(tileAt(match, at(...edge)), tileAt(match, at(...from)));
            return foot && [foot.rx, foot.ry];
        };
        expect(find([39, 39], [30, 38])).toEqual([38, 39]);
        expect(find([39, 39], [38, 30])).toEqual([39, 38]);
        expect(find([41, 41], [50, 42])).toEqual([42, 41]);
        expect(find([41, 40], [30, 40])).toBeUndefined();
        expect(find([40, 40], [30, 40])).toBeUndefined();
        // Nobody aims lower who stands as high.
        expect(find([39, 40], [41, 40])).toBeUndefined();
    }, 120000);
    test('the sides of a cut hide who stands above, from below but not from above', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { map } = match.game, sight = new LosHelper(map.tiles as any, map.tileOccupation);
        match.step(1);
        for (let rx = 43; rx < 54; rx++) {
            bomb(match, at(rx, 40), 2000);
            match.step(1);
        }
        const below = match.spawn('HTNK', 0, 48, 40), above = match.spawn('HTNK', 1, 48, 36), onFloor = match.spawn('HTNK', 1, 44, 40);
        expect([below, above, onFloor].map(({ tile }) => tile.z)).toEqual([0, 4, 0]);
        const sees = (from: any, to: any) => sight.hasLineOfSight(from, to, from.primaryWeapon);
        expect([sees(below, above), sees(above, below), sees(below, onFloor)]).toEqual([false, true, true]);
        // Up the slope there is no wall in between.
        const top = match.spawn('HTNK', 1, 58, 40);
        expect(top.tile.z).toBe(4);
        expect(sees(below, top)).toBe(true);
    }, 120000);
    test('shells burst at walls that are lower than a cliff of the maps, but not at slopes', () => {
        const helper = new CollisionHelper({ getObjectsOnTile: () => [], getBridgeOnTile: () => undefined });
        const check = (rise: number, isEdge?: boolean) => helper.checkCollisions({ tile: { z: rise }, tileElevation: -0.5 }, { tile: { z: 0 }, tileElevation: 1 },
            { cliffs: true, brokenGround: isEdge === undefined ? undefined : { isEdge: () => isEdge, isWallBetween: () => isEdge, getLoose: () => Loose.None } }).type;
        expect([check(4), check(2), check(2, true), check(2, false), check(1, true)]).toEqual([CollisionType.Cliff, CollisionType.None, CollisionType.Cliff, CollisionType.None, CollisionType.None]);
    });
    test('a tank destroyer works like a tank, what swims under water does nothing', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), { game } = match, { rules, breachTrait } = game;
        match.step(1);
        const power = (name: string) => {
            const weapon = rules.getWeapon(name), warhead = rules.getWarhead(weapon.warhead);
            return getRockBlast(warhead as any, weapon.damage, warhead.cellSpread, [])?.power;
        };
        expect([power('SABOT'), power('105mm'), power('120mm'), power('155mm')]).toEqual([60, 38, 53, 60]);
        const fire = (name: string, weaponName: string) => {
            const unit = game.createUnitForPlayer(rules.getObject(name, ObjectType.Vehicle), game.getCombatants()[0]), weapon = rules.getWeapon(weaponName);
            const before = breachTrait!.getDamage(tileAt(match, EDGE)), warhead = rules.getWarhead(weapon.warhead);
            breachTrait!.onBlast(warhead as any, weapon.damage, warhead.cellSpread, tileAt(match, FOOT), { obj: unit, weapon }, game);
            match.step(1);
            return breachTrait!.getDamage(tileAt(match, EDGE)) > before;
        };
        expect([fire('SUB', 'SubTorpedo'), fire('SQD', 'SquidPunch'), fire('DEST', '155mm')]).toEqual([false, false, true]);
    }, 120000);
});

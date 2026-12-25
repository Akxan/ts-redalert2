import { afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { AllianceStatus } from '@/game/Alliances';
import { hasPuddle } from '@/game/conduction/findLiquid';
import { ConductionEvent, Liquid } from '@/game/event/ConductionEvent';
import { EventType } from '@/game/event/EventType';
import type { Game } from '@/game/Game';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Tile } from '@/game/map/TileCollection';
import { OrderType } from '@/game/order/OrderType';
import { SpecialWarheadType } from '@/game/SpecialWarheadType';
import { LightningStormEffect } from '@/game/superweapon/LightningStormEffect';
import { LandType } from '@/game/type/LandType';
import { Warhead } from '@/game/Warhead';
import { fireAt, listen, paint } from './conductionFixture';
import { hasGameFiles, startMatch, type HeadlessMatch } from './headlessMatch';

/** A map with a real lake, beaches and a bridge. */
const MAP = 'mp03t4.map';
/** Damage of a shot of the Tesla tank. */
const POWER = 135;

describe.skipIf(!hasGameFiles)('electric current in a match', () => {
    let match: HeadlessMatch, game: Game, currents: ConductionEvent[], lake: Tile, shooter: any;
    /** What a test has placed, the start units of the players stay. */
    const placed: any[] = [];
    const at = (x: number, y: number, from = lake) => game.map.tiles.getByMapCoords(from.rx + x, from.ry + y)!;
    const put = (name: string, x: number, y: number, player = 1, from = lake): any => {
        const unit = match.spawn(name, player, from.rx + x, from.ry + y);
        placed.push(unit);
        return unit;
    };
    const pointsOf = (unit: any): number => unit.isDestroyed ? 0 : unit.healthTrait.getHitPoints();
    // Only numbers are compared: a test that fails would print the whole match with every object in it.
    const placeOf = ({ rx, ry }: Tile) => `${rx} ${ry}`;
    /** Hit points that every one of these loses while something happens. */
    const measure = (units: any[], action: () => void) => {
        const before = units.map(pointsOf);
        action();
        return units.map((unit, i) => before[i] - pointsOf(unit));
    };
    const soak = (wetness: number) => Object.assign(game, { weather: { wetness } });

    beforeAll(async () => {
        // Three players, so that two of them can be friends.
        const humanPlayers = ['one', 'two', 'three'].map((name, i) => ({ name, countryId: i, colorId: i, startPos: i, teamId: i }));
        match = await startMatch(MAP, { conduction: true, humanPlayers });
        ({ game } = match);
        match.step(1);
        const isOpen = (tile: Tile) => Array.from({ length: 121 }, (_, i) => at((i % 11) - 5, Math.floor(i / 11) - 5, tile))
            .every((other) => other?.landType === LandType.Water && !game.map.getObjectsOnTile(other).length);
        lake = game.map.tiles.getAll().find((tile) => tile.rx > 5 && tile.ry > 5 && isOpen(tile))!;
        currents = listen(game);
        // Far away and high above the water: the bolt is there at once all the same.
        shooter = match.spawn('TTNK', 0, 60, 60);
    }, 300_000);

    afterEach(() => {
        placed.splice(0).filter(({ isDestroyed }) => !isDestroyed).forEach((unit) => game.destroyObject(unit, undefined, true));
        // What a test has painted.
        paint(game, at(-5, -5), Array(11).fill('~'.repeat(11)));
        soak(0);
        currents.length = 0;
    });

    test('the match has its lake', () => {
        expect(lake).toBeDefined();
        expect(game.conductionTrait).toBeDefined();
    });

    test('the target loses what it always lost, the others what their distance leaves', () => {
        const target = put('DEST', 0, 0);
        const others = [1, 2, 3, 4, 5].map((x) => put('TANY', x, 0));
        expect(measure([target, ...others], () => fireAt(match, shooter, target))).toEqual([135, 60, 33, 16, 8, 0]);
        expect(currents.length).toBe(1);
        const [{ source, power, path, hurt }] = currents;
        expect([source?.id, power, placeOf(path[0].tile)]).toEqual([shooter.id, POWER, placeOf(target.tile)]);
        expect(hurt.map(({ obj, damage, step }) => [obj.id, damage, placeOf(path[step].tile)])).toEqual(others.slice(0, 4).map((unit, i) => [unit.id, [60, 33, 16, 8][i], placeOf(unit.tile)]));
    });

    test('everybody feels it in his own way', () => {
        const target = put('DEST', 0, 0);
        const feelings = {
            // Swimmers and animals all of it, thin skins less.
            TANY: 60, GHOST: 60, DLPH: 51, SQD: 51,
            // On a cushion of air or in the water and on land one half.
            LCRF: 25, SAPC: 30,
            // Hulls of steel a third.
            DEST: 21, AEGIS: 18, SUB: 21, HYD: 21, CARRIER: 21, DRED: 21,
            // Electric things and everything in the air nothing.
            TTNK: 0, SHK: 0, ZEP: 0, JUMPJET: 0, SHAD: 0, HIND: 0, ORCA: 0,
        };
        for (const [name, damage] of Object.entries(feelings)) {
            const unit = put(name, 1, 1);
            expect([name, ...measure([unit], () => fireAt(match, shooter, target))]).toEqual([name, damage]);
            game.destroyObject(unit, undefined, true);
            target.healthTrait.health = 100;
        }
    });

    test('on wet ground it is weaker, wheels and tracks feel a quarter of that', () => {
        paint(game, at(-5, 0), ['b'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11)]);
        const feelings = {
            E1: 29, E2: 29, ENGINEER: 29, DOG: 29, COW: 29,
            MTNK: 7, HTNK: 7, HARV: 7, FV: 6, DRON: 14, V3: 6, AMCV: 7,
            TTNK: 0, SHK: 0,
        };
        for (const [name, damage] of Object.entries(feelings)) {
            const target = put('HTNK', 0, 0), unit = put(name, 1, 0);
            expect([name, ...measure([unit], () => fireAt(match, shooter, target))]).toEqual([name, damage]);
            game.destroyObject(unit, undefined, true);
            game.destroyObject(target, undefined, true);
        }
        const target = put('E2', 0, 0), neighbours = [put('E2', 0, 0), put('E2', 0, 0), put('E2', -1, 0), put('E2', 2, 0), put('E2', 3, 0), put('E2', 0, 1)];
        expect(measure(neighbours, () => fireAt(match, shooter, target))).toEqual([54, 54, 29, 13, 0, 0]);
    });

    test('friend, foe and the own side alike, unless the weapon spares its friends', () => {
        const [own, other] = game.getCombatants(), target = put('DEST', 0, 0);
        const units = [put('TANY', 1, 0, 0), put('TANY', -1, 0, 1)];
        expect(measure(units, () => fireAt(match, shooter, target))).toEqual([60, 60]);
        const { rules } = shooter.primaryWeapon.warhead;
        rules.affectsAllies = false;
        try {
            expect(measure(units, () => fireAt(match, shooter, target))).toEqual([0, 60]);
            game.alliances.setAlliance(own, other, AllianceStatus.Formed);
            expect(measure(units, () => fireAt(match, shooter, target))).toEqual([0, 0]);
            game.alliances.breakAlliance(own, other);
        }
        finally {
            rules.affectsAllies = true;
        }
    });

    test('who fires in the same water feels it himself, unless he is insulated', () => {
        const target = put('DEST', 0, 0), trooper = put('SHK', 1, 0, 0), ship = put('DEST', 1, 1, 0);
        expect(measure([trooper, ship], () => fireAt(match, trooper, target))).toEqual([0, Math.floor(50 * 0.45 * 0.35)]);
        // Nobody builds that, but the rule stands: a ship that fires the weapon of somebody else.
        expect(measure([ship, target], () => fireAt(match, ship, target, shooter.primaryWeapon))).toEqual([21, POWER]);
    });

    test('a vehicle is insulated as long as a Tesla trooper fires out of it', () => {
        paint(game, at(-5, 0), ['b'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11), '.'.repeat(11)]);
        const target = put('HTNK', 0, 0), car = put('FV', 1, 0), [trooper, soldier] = ['SHK', 'E1'].map((name) => game.createUnitForPlayer(game.rules.getObject(name, ObjectType.Infantry), car.owner));
        const drive = (passengers: any[]) => {
            // It only looks for another gunner after the old one has got out.
            for (const units of [[], passengers]) {
                car.transportTrait.units.splice(0, 1, ...units);
                match.step(1);
            }
            return measure([car], () => fireAt(match, shooter, target));
        };
        try {
            expect(drive([])).toEqual([6]);
            expect(drive([trooper])).toEqual([0]);
            expect(car.primaryWeapon.rules.isElectricBolt).toBe(true);
            expect(drive([soldier])).toEqual([6]);
        }
        finally {
            car.transportTrait.units.length = 0;
        }
    });

    test('nobody is hurt twice, and the target only by the shot itself', () => {
        const target = put('DEST', 0, 0), others = [put('TANY', 1, 0), put('TANY', 1, 1), put('DEST', 0, 1)];
        fireAt(match, shooter, target);
        const { hurt } = currents[0];
        // Each of them once, and the target is not one of them.
        expect(hurt.map(({ obj, damage }) => [obj.id, damage])).toEqual([[others[0].id, 60], [others[2].id, 21], [others[1].id, 60]]);
    });

    test('a ship on its way from one cell to the next has both of them, but feels it once and where it is', () => {
        const target = put('DEST', 0, 2), ship = put('DEST', -3, 0);
        const cellsOf = (unit: any) => Array.from({ length: 25 }, (_, i) => at((i % 5) - 2, Math.floor(i / 5) - 2, unit.tile)).filter((tile) => game.map.getObjectsOnTile(tile).includes(unit));
        match.order([ship], OrderType.Move, at(3, 0));
        // Within reach of the target, and with the next cell already its own.
        for (let tick = 0; tick < 300 && !(ship.tile.rx === target.tile.rx && cellsOf(ship).length > 1); tick++) {
            match.step(1);
        }
        expect(cellsOf(ship).length).toBe(2);
        // A pass of the rule without a step of the match, which would move the ship on.
        const { conductionTrait } = game, weapon = shooter.primaryWeapon, before = pointsOf(ship);
        conductionTrait!.onHit({ warhead: weapon.warhead, damage: POWER, tile: target.tile, position: target.position.worldPosition.clone(), zone: ZoneType.Water,
            collisionType: undefined, target: game.createTarget(target, target.tile) as any, attacker: { player: shooter.owner, obj: shooter, weapon }, struck: new Set([target]) }, game);
        const [{ hurt, path }] = currents;
        expect(hurt.map(({ obj, step }) => [obj.id, placeOf(path[step].tile)])).toEqual([[ship.id, placeOf(ship.tile)]]);
        expect(before - pointsOf(ship)).toBe(hurt[0].damage);
    });

    test('kills and experience go to the shooter, people die of electricity', () => {
        const [own] = game.getCombatants(), target = put('CARRIER', 0, 0), victims = [put('TANY', 1, 0), put('DLPH', 0, 1)];
        const experience = () => (shooter.veteranTrait as any).xp, before = { kills: own.getUnitsKilled(), experience: experience() };
        victims.forEach((unit) => (unit.healthTrait.health = 1));
        const deaths: any[] = [], stop = game.events.subscribe(EventType.ObjectDestroy as any, ({ target: obj, attackerInfo }: any) => obj.isUnit() && deaths.push([obj.id, attackerInfo?.obj?.id]));
        fireAt(match, shooter, target);
        stop();
        expect(victims.map(({ isDestroyed }) => isDestroyed)).toEqual([true, true]);
        expect(deaths).toEqual(victims.map(({ id }) => [id, shooter.id]));
        expect(victims[0].infDeathType).toBe(InfDeathType.Electro);
        expect(own.getUnitsKilled() - before.kills).toBe(2);
        expect(experience()).toBeGreaterThan(before.experience);
    });

    test('nothing gets through the Iron Curtain, but a ship under it still brings the current into its water', () => {
        const target = put('DEST', 0, 0), units = [put('DEST', 1, 0), put('DEST', -1, 0)];
        [target, units[0]].forEach((unit) => unit.invulnerableTrait.setActiveFor(1000, game.currentTick));
        expect(measure([target, ...units], () => fireAt(match, shooter, target))).toEqual([0, 0, 21]);
    });

    test('a submarine has to come up', () => {
        const target = put('DEST', 0, 0), boat = put('SUB', 1, 0);
        boat.submergibleTrait.setCooldown(1);
        match.step(2);
        expect(boat.submergibleTrait.isSubmerged()).toBe(true);
        expect(measure([boat], () => fireAt(match, shooter, target))).toEqual([21]);
        expect(boat.submergibleTrait.isSubmerged()).toBe(false);
    });

    test('a shot at something in the air does not reach the water, and what is in the air feels nothing', () => {
        const balloon = put('ZEP', 0, 0), swimmer = put('TANY', 1, 0), jumper = put('E1', -1, 0);
        [balloon, jumper].forEach((unit) => (unit.zone = ZoneType.Air));
        expect(measure([swimmer], () => fireAt(match, shooter, balloon))).toEqual([0]);
        expect(currents.length).toBe(0);
        expect(measure([swimmer, jumper], () => fireAt(match, shooter, at(0, 0)))).toEqual([Math.floor(POWER * 0.45), 0]);
    });

    test('bridges keep it up there and keep it off', () => {
        const tile = game.map.tiles.getAll().find((candidate) => candidate.landType === LandType.Water && candidate.onBridgeLandType !== undefined)!;
        const bridge = game.map.tileOccupation.getBridgeOnTile(tile);
        expect(bridge).toBeDefined();
        const above = put('MTNK', 0, 0, 1, tile), below = put('DEST', 0, 0, 1, tile);
        above.onBridge = true;
        above.zone = ZoneType.Ground;
        above.position.tileElevation = bridge.tileElevation;
        expect(measure([above, below], () => fireAt(match, shooter, above))).toEqual([POWER, 0]);
        expect(currents.length).toBe(0);
        expect(measure([above, below], () => fireAt(match, shooter, bridge))).toEqual([0, 0]);
        expect(currents.length).toBe(0);
        expect(measure([above, below], () => fireAt(match, shooter, below))).toEqual([0, POWER]);
        expect(currents.length).toBe(1);
        expect(currents[0].hurt.length).toBe(0);
    });

    test('puddles carry it in the rain, how far depends on how wet it is', () => {
        paint(game, at(-5, -5), Array(11).fill('.'.repeat(11)));
        const isWet = (wetness: number) => (x: number, y: number) => hasPuddle(at(x, y), wetness);
        const cells = Array.from({ length: 25 }, (_, i) => [(i % 5) - 2, Math.floor(i / 5) - 2] as const);
        const [x, y] = cells.find(([cx, cy]) => isWet(40)(cx, cy))!;
        const around = Array.from({ length: 8 }, (_, i) => i < 4 ? i : i + 1).map((i) => [x + (i % 3) - 1, y + Math.floor(i / 3) - 1] as const);
        const target = put('HTNK', x, y), soldiers = around.map(([cx, cy]) => put('E2', cx, cy));
        const shoot = (wetness: number) => {
            soak(wetness);
            [target, ...soldiers].forEach((unit) => (unit.healthTrait.health = 100));
            return measure(soldiers, () => fireAt(match, shooter, target));
        };
        for (const wetness of [0, 39]) {
            expect(shoot(wetness)).toEqual(Array(8).fill(0));
        }
        expect(currents.length).toBe(0);
        for (const wetness of [40, 55, 70, 85, 100]) {
            const inReach = currents.length, hurt = shoot(wetness);
            expect(currents.length).toBe(inReach + 1);
            expect(currents[inReach].path.every(({ liquid, tile }) => liquid === Liquid.Wet && hasPuddle(tile, wetness))).toBe(true);
            // A soldier in a puddle beside the hit feels 22 percent, whoever stands dry nothing.
            expect(hurt).toEqual(around.map(([cx, cy]) => isWet(wetness)(cx, cy) ? 29 : 0));
        }
    });

    test('every stroke of a lightning storm runs on through the water, also without anybody who sent it', () => {
        const storm = game.rules.general.lightningStorm, warhead = new Warhead(game.rules.getWarhead(storm.warhead));
        const units = [0, 1, 2, 3, 4, 5].map((x) => put('SAPC', x, 0));
        const strike = (sender: any) => warhead.detonate(game as any, storm.damage, at(0, 0) as any, 0, units[0].position.worldPosition.clone(), ZoneType.Water, undefined,
            game.createTarget(undefined, at(0, 0)) as any, sender, SpecialWarheadType.LightningStrike);
        expect(storm.damage).toBe(250);
        // Its own blast reaches two cells, from there on there is only the current: 12 and 6 percent, one half of it for a hovercraft.
        const sent = measure(units, () => strike({ player: game.getCombatants()[0] }));
        expect(sent.slice(3)).toEqual([15, 7, 0]);
        const [{ source, power, hurt }] = currents;
        expect([source?.id, power, ...hurt.map(({ obj }) => obj.id)]).toEqual([undefined, 250, units[3].id, units[4].id]);
        expect(measure(units, () => strike(undefined)).slice(3)).toEqual([15, 7, 0]);
    });

    test('a whole storm over the lake and over the bridge', () => {
        const effect = new LightningStormEffect(undefined, game.getCombatants()[0], at(0, 0));
        const strokes: any[] = [], stop = game.events.subscribe(EventType.WarheadDetonate as any, (event: any) => strokes.push(event));
        effect.onStart(game);
        for (let tick = 0; tick < 1000 && !effect.onTick(game); tick++) { }
        stop();
        const wet = strokes.filter(({ position, isLightningStrike }) => isLightningStrike && [...currents].some((current) => current.position.equals(position)));
        expect(strokes.length).toBeGreaterThan(25);
        expect(wet.length).toBeGreaterThan(15);
        expect(currents.every(({ path }) => path.length > 0 && path.length <= 81)).toBe(true);
    });

    test('only electric weapons do this, and only where there is water', () => {
        const target = put('DEST', 0, 0), swimmer = put('TANY', 1, 0);
        for (const name of ['MTNK', 'SREF', 'E1', 'TNKD']) {
            const other = match.spawn(name, 0, 60, 62);
            target.healthTrait.health = 100;
            fireAt(match, other, target);
            match.step(20);
            game.destroyObject(other, undefined, true);
        }
        expect(currents.length).toBe(0);
        fireAt(match, shooter, game.map.tiles.getByMapCoords(61, 60)!);
        expect(currents.length).toBe(0);
        expect(swimmer.isDestroyed).toBeFalsy();
        fireAt(match, shooter, at(0, 0));
        expect(currents.length).toBe(1);
    });

    test('electric weapons and lightning kill by electricity', () => {
        const names = ['ElectricBolt', 'ElectricBoltE', 'TeslaFragment', 'TankBolt', 'TankBoltE', 'CoilBolt', 'OPCoilBolt', 'CRElectricBolt'];
        for (const name of names) {
            const { isElectricBolt, warhead } = game.rules.getWeapon(name);
            expect([name, isElectricBolt, game.rules.getWarhead(warhead).infDeath]).toEqual([name, true, InfDeathType.Electro]);
        }
        expect(game.rules.getWarhead(game.rules.general.lightningStorm.warhead).infDeath).toBe(InfDeathType.Electro);
    });

    test('all electric weapons of the rules do it', () => {
        const target = put('CARRIER', 0, 0);
        const fire = (weapon: any) => {
            const count = currents.length;
            target.healthTrait.health = 100;
            fireAt(match, shooter, target, weapon);
            return currents.length - count;
        };
        for (const name of ['TTNK', 'SHK']) {
            const unit = match.spawn(name, 0, 60, 62);
            expect(fire(unit.primaryWeapon)).toBe(1);
            game.destroyObject(unit, undefined, true);
        }
        const coil = match.spawn('TESLA', 0, 62, 62);
        expect(fire(coil.primaryWeapon)).toBe(1);
        expect(fire(coil.secondaryWeapon)).toBe(1);
        game.destroyObject(coil, undefined, true);
    });
});

describe.skipIf(!hasGameFiles)('a match without the option', () => {
    test('has no electric current in water', async () => {
        const match = await startMatch(MAP), { game } = match, currents = listen(game);
        expect(game.conductionTrait).toBeUndefined();
        const water = game.map.tiles.getAll().filter(({ landType }) => landType === LandType.Water)[200];
        const shooter = match.spawn('TTNK', 0, 60, 60), units = [0, 1].map(() => match.spawn('TANY', 1, water.rx, water.ry));
        fireAt(match, shooter, units[0]);
        expect(units[1].healthTrait.health).toBe(100);
        expect(currents.length).toBe(0);
    }, 300_000);
});

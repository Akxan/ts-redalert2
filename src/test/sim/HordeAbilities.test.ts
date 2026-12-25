import { describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { EventType } from '@/game/event/EventType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { HordeSignal, type HordeSignalEvent } from '@/game/horde/hordeSignals';
import { BOSS, BRUTE, BURSTER, DOG, RUNNER, SPITTER } from '@/game/horde/kinds';
import { ZombieLevel } from '@/game/horde/zombieOpts';
import { Warhead } from '@/game/Warhead';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

/** Flat grass, one player, the first wave is far away. */
async function open(infection = true, level = ZombieLevel.Hard) {
    const match = await startMatch('mp03t4.map', { zombies: { level, waves: 5, infection, start: 1800 }, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: -2 }] } as any, {}, { starts: [{ x: 90, y: 90 }, { x: 100, y: 70 }] }), game = match.game as any;
    const signals: HordeSignalEvent[] = [], horde = game.hordeTrait;
    game.events.subscribe((event: any) => event.type === EventType.HordeSignal && signals.push(event));
    horde.owner.getOwnedObjectsByType(ObjectType.Infantry).forEach((one: any) => game.unspawnObject(one));
    horde.mind.wakeAll();
    const raise = (name: string, rx: number, ry: number) => horde.raise(name, game.map.tiles.getByMapCoords(rx, ry), game, false);
    const dead = () => horde.owner.getOwnedObjectsByType(ObjectType.Infantry) as any[];
    const count = (signal: HordeSignal) => signals.filter((event) => event.signal === signal).length;
    const hit = (target: any, damage: number, infDeath = InfDeathType.Gunfire) => {
        const rules = Object.assign(Object.create(game.rules.getWarhead('SA')), { infDeath }), warhead = new Warhead(rules), loss = warhead.computeDamage(damage, target, game);
        warhead.inflictDamage(loss, target, { player: game.getCombatants()[0], obj: undefined } as any, game, true);
        return loss;
    };
    return { match, game, horde, signals, raise, dead, count, hit };
}
const until = (match: HeadlessMatch, isDone: () => boolean, ticks = 900): boolean => { for (let i = 0; i < ticks && !isDone(); i++) { match.step(1); } return isDone(); };
const way = (a: any, b: any) => Math.hypot(a.tile.rx - b.tile.rx, a.tile.ry - b.tile.ry);

describe.skipIf(!hasGameFiles)('what the dead can do', () => {
    test('a soldier shrugs off the first hits, then helmet and vest are gone', async () => {
        const { raise, hit, count } = await open(), soldier = raise('ZSOLA', 50, 50);
        const losses = Array.from({ length: 6 }, () => hit(soldier, 20));
        expect(losses).toEqual([5, 5, 5, 5, 5, 20]);
        expect([count(HordeSignal.VestHit), count(HordeSignal.VestBroken)]).toEqual([4, 1]);
    });
    test('a walker gets up again, but not a third time, and not after fire or a tank', async () => {
        const { match, game, raise, dead, hit, count, horde } = await open();
        const shoot = (infDeath: InfDeathType, deathType = DeathType.Normal) => Array.from({ length: 30 }, (_, i) => raise('ZCIVA', 40 + i % 10 * 2, 40 + Math.floor(i / 10) * 2)).forEach((one) => {
            if (deathType === DeathType.Crush) {
                one.deathType = deathType;
                game.destroyObject(one, { player: game.getCombatants()[0], obj: undefined });
            }
            else { hit(one, 500, infDeath); }
        });
        shoot(InfDeathType.Fire);
        shoot(InfDeathType.Explode);
        shoot(InfDeathType.None, DeathType.Crush);
        expect(count(HordeSignal.Slump)).toBe(0);
        shoot(InfDeathType.Gunfire);
        const slumped = count(HordeSignal.Slump);
        expect(slumped).toBeGreaterThan(3);
        expect(slumped).toBeLessThan(20);
        expect([horde.tally.kills.ZWALK, horde.left]).toEqual([120 - slumped, slumped]);
        match.step(125);
        expect(dead()).toHaveLength(slumped);
        expect(dead().every(({ healthTrait }) => healthTrait.health <= 50)).toBe(true);
        dead().forEach((one) => hit(one, 500));
        match.step(125);
        expect([dead().length, count(HordeSignal.Slump), horde.tally.kills.ZWALK, horde.tally.infected]).toEqual([0, slumped, 120, 0]);
    }, 60000);
    test('a closed wall does not keep them out: a runner leaps over it, the others break it', async () => {
        const { match, game, raise, signals, count } = await open(), house = match.spawn('GAPOWR', 0, 50, 50), walls: any[] = [];
        for (let i = -4; i <= 6; i++) {
            [[i, -4], [i, 6], [-4, i], [6, i]].forEach(([x, y]) => game.map.getGroundObjectsOnTile(game.map.tiles.getByMapCoords(50 + x, 50 + y)).some((o: any) => o.wallTrait) || walls.push(match.spawn('GAWALL', 0, 50 + x, 50 + y)));
        }
        const runner = raise(RUNNER, 51, 66);
        expect(until(match, () => count(HordeSignal.Leap) > 0)).toBe(true);
        const leap = signals.find(({ signal }) => signal === HordeSignal.Leap)!, heights: number[] = [];
        expect(leap.tile.ry).toBeGreaterThan(56);
        expect(leap.more.to!.ry).toBeLessThan(56);
        until(match, () => { heights.push(runner.tileElevation); return runner.tile === leap.more.to; }, 40);
        expect([runner.tile === leap.more.to, Math.max(...heights) > 1, runner.tileElevation, walls.every(({ isDestroyed }) => !isDestroyed)]).toEqual([true, true, 0, true]);
        game.unspawnObject(runner);
        raise(BRUTE, 51, 66);
        expect(until(match, () => walls.some(({ isDestroyed }) => isDestroyed))).toBe(true);
        expect([count(HordeSignal.Charge) > 0, until(match, () => house.isDestroyed, 3000)]).toEqual([true, true]);
    }, 60000);
    test('a dog smells a person, runs past the house, its pack comes along, and the bitten one gets up soon', async () => {
        const { match, raise, dead, signals, count } = await open(), house = match.spawn('GAPOWR', 0, 50, 58), engineer = match.spawn('ENGINEER', 0, 50, 48);
        const pack = [raise(DOG, 50, 61), raise(DOG, 53, 61), raise(DOG, 47, 61)];
        expect(until(match, () => engineer.isDestroyed)).toBe(true);
        expect([count(HordeSignal.Scent), house.healthTrait.health]).toEqual([1, 100]);
        const infected = signals.find(({ signal }) => signal === HordeSignal.Infected)!;
        expect(infected.more.target).toBe(engineer);
        expect(infected.more.ticks!).toBeLessThan(50);
        match.step(60);
        expect(dead()).toHaveLength(pack.length + 1);
    }, 60000);
    test('acid stays on the ground, hurts, and eats armour for a while', async () => {
        const { match, raise, count, game } = await open(), tank = match.spawn('MTNK', 0, 50, 50);
        tank.attackTrait.setDisabled(true);
        const spitter = raise(SPITTER, 50, 54);
        expect(until(match, () => count(HordeSignal.Puddle) > 0)).toBe(true);
        game.destroyObject(spitter, undefined, true);
        const before = tank.healthTrait.getHitPoints();
        match.step(40);
        expect(tank.healthTrait.getHitPoints()).toBeLessThan(before);
        expect([tank.crateBonuses.armor, count(HordeSignal.Corrode) > 0]).toEqual([0.5, true]);
        match.step(300);
        const after = tank.healthTrait.getHitPoints();
        match.step(60);
        expect([tank.crateBonuses.armor, tank.healthTrait.getHitPoints(), game.hordeTrait.abilities.hazards.count]).toEqual([1, after, 0]);
    }, 60000);
    test('a burster runs into a group, and the gas turns people but leaves vehicles alone', async () => {
        const { match, raise, dead, count, horde } = await open(), people = [[50, 50], [51, 50], [50, 51], [51, 51]].map(([x, y]) => match.spawn('ENGINEER', 0, x, y)), tank = match.spawn('HTNK', 0, 52, 52), burster = raise(BURSTER, 50, 56);
        expect(until(match, () => burster.isDestroyed)).toBe(true);
        expect([way(burster, people[0]) < 3, count(HordeSignal.Burst), count(HordeSignal.Gas)]).toEqual([true, 1, 1]);
        const after = tank.healthTrait.getHitPoints();
        match.step(60);
        expect(tank.healthTrait.getHitPoints()).toBe(after);
        match.step(80);
        expect([people.every(({ isDestroyed }) => isDestroyed), horde.tally.kills.ZBURST]).toEqual([true, 0]);
        match.step(140);
        expect([horde.tally.infected, dead().length]).toEqual([4, 4]);
    }, 60000);
    test('a brute storms at a light vehicle and throws it aside, but not a heavy one', async () => {
        const { match, raise, signals, count } = await open(), car = match.spawn('FV', 0, 50, 50), { tile } = car;
        car.attackTrait.setDisabled(true);
        const brute = raise(BRUTE, 50, 57);
        expect(until(match, () => count(HordeSignal.Land) > 0)).toBe(true);
        const thrown = signals.find(({ signal }) => signal === HordeSignal.Throw)!;
        expect([count(HordeSignal.Charge), thrown.more.target === car, car.tile === thrown.more.to, car.tile !== tile, car.tileElevation, car.isDestroyed]).toEqual([1, true, true, true, 0, false]);
        expect(way(car, { tile })).toBeGreaterThanOrEqual(1);
        match.step(3);
        expect(brute.crateBonuses.speed).toBe(1);
        match.game.destroyObject(car, undefined, true);
        const tank = match.spawn('APOC', 0, brute.tile.rx, brute.tile.ry - 5), place = tank.tile, throws = count(HordeSignal.Throw);
        tank.attackTrait.setDisabled(true);
        until(match, () => tank.healthTrait.health < 80);
        expect([tank.tile === place, count(HordeSignal.Throw)]).toEqual([true, throws]);
    }, 60000);
    test('the roar of a boss makes the others faster for a while and calls new ones', async () => {
        const { match, raise, dead, signals, count } = await open(), house = match.spawn('GAPOWR', 0, 50, 40), walker = raise('ZCIVA', 52, 51), boss = raise(BOSS, 50, 50), came = match.game.currentTick;
        expect(until(match, () => count(HordeSignal.Roar) > 0)).toBe(true);
        // Not from below the ground.
        expect(match.game.currentTick - came).toBeGreaterThanOrEqual(84);
        expect([walker.crateBonuses.speed, boss.crateBonuses.speed, dead().length]).toEqual([1.5, 1, 7]);
        expect(signals.find(({ signal }) => signal === HordeSignal.Call)!.more.tiles).toHaveLength(5);
        match.step(80);
        expect([walker.crateBonuses.speed, house.isDestroyed]).toEqual([1, false]);
    }, 60000);
    test('without infection nobody who lives gets up', async () => {
        const { match, raise, dead, count } = await open(false);
        const engineer = match.spawn('ENGINEER', 0, 50, 48);
        raise(DOG, 50, 53);
        until(match, () => engineer.isDestroyed);
        match.step(140);
        expect([engineer.isDestroyed, dead().length, count(HordeSignal.Infected)]).toEqual([true, 1, 0]);
    }, 60000);
});

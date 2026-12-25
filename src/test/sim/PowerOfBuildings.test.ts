import { describe, expect, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { SuperWeaponStatus } from '@/game/SuperWeapon';
import { OrderType } from '@/game/order/OrderType';
import { hasGameFiles, startMatch } from './headlessMatch';

const start = async (options = {}) => {
    const match = await startMatch('mp03t4.map', options, {}, {}), { game, spawn, step, reveal } = match;
    const plant = spawn('GAPOWR', 0, 60, 60), house = spawn('GAPILE', 0, 66, 60), radar = spawn('GAAIRC', 0, 60, 66);
    reveal(1);
    step(1);
    const mine = plant.owner.powerTrait, erasing = spawn('CLEG', 1, 62, 63), weapon = erasing.primaryWeapon;
    return { ...match, plant, house, radar, erasing, mine,
        hold: (target: any) => { erasing.attackTrait.currentTarget = { obj: target }; erasing.temporalTrait.updateTarget(target, weapon, game); },
        release: () => erasing.temporalTrait.releaseCurrentTarget(game) };
};

describe.skipIf(!hasGameFiles)('the power of buildings', () => {
    test('falls with the health of a power plant and comes back with it', async () => {
        const { game, plant, mine } = await start(), full = mine.power;
        expect(full).toBe(plant.rules.power);
        plant.healthTrait.inflictDamage(Math.floor(plant.healthTrait.getHitPoints() / 2), undefined, game);
        expect(mine.power).toBe(Math.ceil(plant.rules.power * plant.healthTrait.health / 100));
        plant.healthTrait.healToFull(undefined, game);
        expect(mine.power).toBe(full);
    });

    test('stays as it is in recordings from before, also for buildings that time has erased', async () => {
        const { game, step, plant, radar, mine, hold, release } = await start({ steadyPower: true }), { power, drain } = mine;
        plant.healthTrait.inflictDamage(Math.floor(plant.healthTrait.getHitPoints() / 2), undefined, game);
        hold(radar);
        expect(radar.owner.radarTrait.isDisabled()).toBeFalse();
        release();
        hold(plant);
        game.destroyObject(plant, undefined, true);
        release();
        step(3);
        expect([mine.power, mine.drain]).toEqual([power, drain]);
    });

    test('grows when a damaged plant is captured and repaired', async () => {
        const { game, plant, erasing } = await start(), theirs = erasing.owner.powerTrait, before = theirs.power;
        plant.healthTrait.inflictDamage(Math.floor(plant.healthTrait.getHitPoints() / 2), undefined, game);
        game.changeObjectOwner(plant, erasing.owner);
        plant.healthTrait.healToFull(undefined, game);
        expect(theirs.power).toBe(before + plant.rules.power);
    });

    test('stops the clock of a super weapon while time holds its house', async () => {
        const { spawn, step, hold, release } = await start();
        [0, 1, 2, 3].forEach((i) => spawn('GAPOWR', 0, 72 + i * 3, 70));
        const house = spawn('GAWEAT', 0, 72, 60);
        step(1);
        const [weapon] = house.owner.superWeaponsTrait.getAll();
        const passes = (ticks: number) => { const from = weapon.chargeTicks; step(ticks); return weapon.chargeTicks !== from; };
        expect(passes(30)).toBeTrue();
        hold(house);
        expect(weapon.status).toBe(SuperWeaponStatus.Paused);
        release();
        expect(passes(30)).toBeTrue();
    });

    test('is gone while time holds them, comes back with them, and is gone for ever with those that were erased', async () => {
        const { step, order, spawn, erasing, plant, house, mine, hold, release } = await start(), { power, drain } = mine;
        for (const [thing, less, uses] of [[house, power, drain + house.rules.power], [plant, power - plant.rules.power, drain]] as const) {
            hold(thing);
            expect([mine.power, mine.drain]).toEqual([less, uses]);
            release();
            expect([mine.power, mine.drain]).toEqual([power, drain]);
        }
        for (const [thing, less, uses] of [[house, power, drain + house.rules.power], [plant, power - plant.rules.power, drain + house.rules.power]] as const) {
            order([erasing, spawn('CLEG', 1, 64, 64)], OrderType.Attack, thing.tile, thing);
            for (let i = 0; i < 9000 && !thing.isDestroyed; i++) {
                step(1);
            }
            expect(thing.deathType).toBe(DeathType.Temporal);
            step(3);
            expect([mine.power, mine.drain]).toEqual([less, uses]);
        }
    });

    test('is not given back to those that are destroyed while time holds them', async () => {
        const { game, step, plant, house, mine, hold, release } = await start(), { power, drain } = mine;
        for (const [thing, less, uses] of [[house, power, drain + house.rules.power], [plant, power - plant.rules.power, drain + house.rules.power]] as const) {
            hold(thing);
            game.destroyObject(thing, undefined, true);
            release();
            step(3);
            expect([mine.power, mine.drain]).toEqual([less, uses]);
        }
    });

    test('leaves the radar dark while time holds the house of the radar', async () => {
        const { radar, hold, release } = await start(), screen = radar.owner.radarTrait;
        expect(screen.isDisabled()).toBeFalse();
        hold(radar);
        expect(screen.isDisabled()).toBeTrue();
        release();
        expect(screen.isDisabled()).toBeFalse();
    });
});

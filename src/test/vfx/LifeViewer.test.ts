import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { Exhaust, getBuildingRole, isLively } from '@/engine/vfx/life/buildingRoles';
import { PowerFlicker } from '@/engine/vfx/life/PowerFlicker';
import { Viewer } from '@/engine/vfx/life/Viewer';
import { EventType } from '@/game/event/EventType';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { FactoryType } from '@/game/rules/TechnoRules';
import { PowerupType } from '@/game/type/PowerupType';
import { createHouse, createPlayer, createTank, startLife, type TestPlayer } from './lifeFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});

const me = createPlayer();
const ally = createPlayer();
const enemy = createPlayer();
const observer = createPlayer({ isObserver: true });
const start = (localPlayer: TestPlayer | undefined) => startLife({ localPlayer, players: [me, ally, enemy], allies: [me, ally] });

describe('Viewer', () => {
    const viewer = (localPlayer?: TestPlayer) => new Viewer({
        localPlayer, game: { alliances: { haveSharedIntel: (a, b) => a === b || (a !== enemy && b !== enemy) } },
    });

    test('knows friends, and an observer or a replay is a friend of everyone', () => {
        const all = [me, ally, enemy, undefined];
        expect(all.map((owner) => viewer(me).isFriend(owner))).toEqual([true, true, false, false]);
        expect(all.map((owner) => viewer(observer).isFriend(owner))).toEqual([true, true, true, true]);
        expect(all.map((owner) => viewer().isFriend(owner))).toEqual([true, true, true, true]);
    });

    test('money is only shown to its owner and to observers', () => {
        expect([me, ally, enemy].map((owner) => viewer(me).seesMoney(owner))).toEqual([true, false, false]);
        expect([me, ally, enemy].map((owner) => viewer(observer).seesMoney(owner))).toEqual([true, true, true]);
    });

    test('hidden things of an enemy stay hidden', () => {
        const hidden = [
            { cloakableTrait: { isCloaked: () => true } },
            { submergibleTrait: { isSubmerged: () => true } },
            { disguiseTrait: { isDisguised: () => true } },
        ];
        for (const traits of hidden) {
            expect(viewer(me).sees(createTank(enemy, traits))).toBe(false);
            expect(viewer(me).sees(createTank(ally, traits))).toBe(true);
            expect(viewer(observer).sees(createTank(enemy, traits))).toBe(true);
        }
        expect(viewer(me).sees(createTank(enemy))).toBe(true);
    });

    test('low power is only shown where the player knows about it', () => {
        const refinery = getBuildingRole({ refinery: true });
        const plant = getBuildingRole({ power: 200, aiBasePlanningSide: 0 });
        const owners = [me, ally, enemy];
        const isRunning = (role = refinery, options = {}) => owners.map((owner) => viewer(me).showsRunning(createHouse(owner, options), role));
        expect(isRunning()).toEqual([true, true, true]);
        owners.forEach((owner) => (owner.isLow = true));
        expect(isRunning()).toEqual([false, false, true]);
        expect(isRunning(plant)).toEqual([true, true, true]);
        owners.forEach((owner) => (owner.blackout = 100));
        expect(isRunning(plant)).toEqual([false, false, true]);
        // The game itself shows everyone that such a building stands still.
        expect(isRunning(refinery, { poweredTrait: { isPoweredOn: () => false } })).toEqual([false, false, false]);
        owners.forEach((owner) => Object.assign(owner, { isLow: false, blackout: 0 }));
    });

    test('a building without owner or power data simply runs', () => {
        const role = getBuildingRole({ refinery: true });
        expect(viewer(me).showsRunning(createHouse(undefined), role)).toBe(true);
        expect(viewer(me).showsRunning(createHouse(createPlayer({ powerTrait: undefined })), role)).toBe(true);
    });
});

describe('PowerFlicker', () => {
    const play = (flicker: PowerFlicker, isPowered: boolean, seconds: number) =>
        Array.from({ length: Math.round(seconds * 60) }, () => {
            flicker.update(isPowered, 1 / 60);
            return flicker.level;
        });

    test('light stutters and goes out when the power fails, and comes back the same way', () => {
        const flicker = new PowerFlicker();
        expect(new Set(play(flicker, true, 1))).toEqual(new Set([1]));
        const failing = play(flicker, false, 2);
        expect(failing.filter((level, i) => i && level > failing[i - 1]).length).toBeGreaterThan(1);
        expect(new Set(failing.slice(-50))).toEqual(new Set([0]));
        const returning = play(flicker, true, 2);
        expect(returning.filter((level, i) => i && level < returning[i - 1]).length).toBeGreaterThan(0);
        expect(new Set(returning.slice(-50))).toEqual(new Set([1]));
    });

    test('nothing flickers for a building that is dark from the start', () => {
        expect(new Set(play(new PowerFlicker(), false, 1))).toEqual(new Set([0]));
    });
});

describe('getBuildingRole', () => {
    test('finds out from the rules what comes out of the roof', () => {
        const exhaust = (rules: object) => getBuildingRole(rules).exhaust;
        expect(exhaust({ power: 200, aiBasePlanningSide: 0 })).toBe(Exhaust.Steam);
        expect(exhaust({ power: 150, aiBasePlanningSide: 1 })).toBe(Exhaust.Arcs);
        expect(exhaust({ power: 2000, aiBasePlanningSide: 1 })).toBe(Exhaust.Steam);
        expect(exhaust({ power: 100 })).toBe(Exhaust.None);
        expect(exhaust({ refinery: true, power: -50 })).toBe(Exhaust.Smoke);
        expect(exhaust({ factory: FactoryType.UnitType })).toBe(Exhaust.Smoke);
        expect(exhaust({ factory: FactoryType.InfantryType })).toBe(Exhaust.None);
        expect(exhaust({})).toBe(Exhaust.None);
    });

    test('walls and lamp posts stay plain', () => {
        const plain = getBuildingRole({});
        for (const rules of [{ wall: true }, { gate: true }, { isLightpost: true }, { invisibleInGame: true }]) {
            expect(getBuildingRole({ ...rules, power: 100, factory: FactoryType.UnitType })).toMatchObject({ exhaust: Exhaust.None, hasGate: false, canBeTall: false });
            expect(isLively(rules)).toBe(false);
        }
        expect(isLively({ isBaseDefense: true })).toBe(false);
        expect(isLively({})).toBe(true);
        expect(plain.canBeTall).toBe(true);
        expect(getBuildingRole({ isBaseDefense: true }).canBeTall).toBe(false);
    });
});

describe('signals in a match', () => {
    /** Sells a building of somebody and returns the sum on the screen. */
    function sell(localPlayer: TestPlayer | undefined, owner: TestPlayer): string {
        const { objects, send, readMoney, run } = start(localPlayer);
        const house = createHouse(owner);
        objects.push(house);
        run(0.3);
        house.isSpawned = false;
        send(EventType.ObjectUnspawn, { gameObject: house });
        owner.credits += 350;
        send(EventType.ObjectSell, { target: house });
        return readMoney();
    }

    test('the refund of a sold building is shown to its owner and to observers', () => {
        expect(sell(me, me)).toBe('+$350');
        expect(sell(me, ally)).toBe('');
        expect(sell(me, enemy)).toBe('');
        expect(sell(observer, enemy)).toBe('+$350');
        expect(sell(undefined, enemy)).toBe('+$350');
    });

    test('money from a crate belongs to the one who took it', () => {
        const take = (localPlayer: TestPlayer, player: TestPlayer, gain: number) => {
            const { send, readMoney } = start(localPlayer);
            send(EventType.ObjectUnspawn, { gameObject: { isBuilding: () => false, isOverlay: () => true, rules: { crate: true } } });
            player.credits += gain;
            send(EventType.CratePickup, { target: { type: PowerupType.Money }, player, tile: { rx: 8, ry: 8 } });
            return readMoney();
        };
        expect(take(me, me, 2000)).toBe('+$2000');
        expect(take(me, me, 0)).toBe('');
        expect(take(me, enemy, 2000)).toBe('');
        expect(take(observer, enemy, 2000)).toBe('+$2000');
    });

    test('a derrick shows what it pays, but only to its owner', () => {
        const pump = { isActive: false, produceCashCooldown: 0 };
        const derrick = createHouse(me, { rules: { produceCashAmount: 20, produceCashStartup: 500 }, traits: { find: () => pump } });
        const { objects, run, readMoney, life } = start(me);
        objects.push(derrick);
        run(0.6);
        expect(readMoney()).toBe('');
        Object.assign(pump, { isActive: true, produceCashCooldown: 90 });
        run(0.3);
        expect(readMoney()).toBe('+$500');
        run(3);
        expect(readMoney()).toBe('');
        pump.produceCashCooldown = 10;
        run(0.3);
        pump.produceCashCooldown = 90;
        run(0.3);
        expect(readMoney()).toBe('+$20');
        run(3);
        derrick.owner = enemy;
        pump.produceCashCooldown = 10;
        run(0.3);
        pump.produceCashCooldown = 90;
        run(0.3);
        expect(readMoney()).toBe('');
        expect(life.running.count).toBe(1);
    });

    test('only the side of the spy sees that a building was infiltrated', () => {
        const spyOut = (localPlayer: TestPlayer | undefined) => {
            const { send, count } = start(localPlayer);
            send(EventType.BuildingInfiltration, { target: createHouse(enemy), source: { owner: me } });
            return count().waves;
        };
        expect(spyOut(me)).toBe(1);
        expect(spyOut(ally)).toBe(1);
        expect(spyOut(enemy)).toBe(0);
        expect(spyOut(observer)).toBe(1);
    });

    test('plans of an enemy are not shown', () => {
        const plan = (owner: TestPlayer) => {
            const { send, count } = start(me);
            const factory = createHouse(owner, { rallyTrait: { getRallyPoint: () => ({ rx: 5, ry: 5 }) } });
            send(EventType.RallyPointChange, { target: factory });
            const flags = count().signs;
            send(EventType.PrimaryFactoryChange, { target: factory });
            return [flags > 0, count().waves];
        };
        expect(plan(me)).toEqual([true, 1]);
        expect(plan(ally)).toEqual([true, 1]);
        expect(plan(enemy)).toEqual([false, 0]);
    });

    test('a promotion is visible to everyone, except for hidden units', () => {
        const promote = (options: Record<string, unknown>) => {
            const { send, getSigns } = start(me);
            send(EventType.UnitPromote, { target: createTank(enemy, options) });
            return getSigns().filter((name) => name === 'lifeChevron' || name === 'lifeStar');
        };
        expect(promote({ veteranLevel: VeteranLevel.Veteran })).toEqual(['lifeChevron', 'lifeChevron']);
        expect(promote({ veteranLevel: VeteranLevel.Elite })).toEqual(['lifeChevron', 'lifeChevron', 'lifeStar']);
        expect(promote({ cloakableTrait: { isCloaked: () => true } })).toEqual([]);
        expect(promote({ disguiseTrait: { isDisguised: () => true } })).toEqual([]);
    });

    test('the lights fail while the player looks on, a house that has long been without power is just dark', () => {
        const owner = createPlayer({ isLow: true });
        const { objects, run, life } = start(owner);
        objects.push(createHouse(owner, { rules: { refinery: true } }));
        const watch = () => new Set(Array.from({ length: 45 }, () => {
            run(1 / 30);
            return [...(life.running as any).tracked.values()][0]?.flicker.level ?? 0;
        }));
        expect(watch()).toEqual(new Set([0]));
        expect(life.running.count).toBe(1);
        owner.isLow = false;
        expect(watch().size).toBeGreaterThan(2);
        expect(watch()).toEqual(new Set([1]));
        owner.isLow = true;
        expect(watch().size).toBeGreaterThan(2);
        expect(watch()).toEqual(new Set([0]));
    });

    test('the sign of a unit that dies at once stays where it stood', () => {
        const { send, life } = start(me);
        const tank = createTank(me);
        send(EventType.UnitPromote, { target: tank });
        tank.isSpawned = false;
        const { base } = (life as any).emblems.emblems.find((sign: any) => sign.sprite.name === 'lifeChevron');
        expect(base).toEqual(tank.position.worldPosition);
    });

    test('nothing is shown in the shroud', () => {
        const { send, shroud, count, ctx, run, life, objects } = start(me);
        shroud.isDark = true;
        const house = createHouse(enemy);
        objects.push(house);
        send(EventType.BuildingPlace, { target: house });
        send(EventType.BuildingCapture, { target: house });
        send(EventType.BuildingGarrison, { target: house });
        send(EventType.BuildingRepairFull, { target: house });
        send(EventType.UnitPromote, { target: createTank(enemy) });
        send(EventType.HealthChange, { target: createTank(enemy), currentHealth: 50, prevHealth: 40 });
        send(EventType.CratePickup, { target: { type: PowerupType.Money }, player: me, tile: { rx: 8, ry: 8 } });
        send(EventType.RallyPointChange, { target: createHouse(me, { rallyTrait: { getRallyPoint: () => ({ rx: 5, ry: 5 }) } }) });
        run(1);
        expect(count()).toEqual({ signs: 0, waves: 0, jobs: 0, works: 0, running: 0 });
        expect(ctx.particles.count + ctx.bodies.count).toBe(0);
        expect(life.nature.butterflies.count + life.nature.flocks.count).toBe(0);
    });

    test('nothing is shown outside of the screen', () => {
        const { send, count } = start(me);
        const house = createHouse(me, {}, -40, 60);
        send(EventType.BuildingPlace, { target: house });
        send(EventType.BuildingCapture, { target: house });
        send(EventType.UnitPromote, { target: createTank(me, {}, 80, -40) });
        expect(count()).toEqual({ signs: 0, waves: 0, jobs: 0, works: 0, running: 0 });
    });
});

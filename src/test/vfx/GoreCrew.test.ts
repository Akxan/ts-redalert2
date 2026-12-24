import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ArmorType } from '@/game/type/ArmorType';
import { EventType } from '@/game/event/EventType';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { countCrew, findSuit, hasDoors, Suit, type CrewRules } from '@/engine/vfx/gore/crew/occupants';
import { Ending, planByFate, planByWeapon } from '@/engine/vfx/gore/crew/ending';
import { createGore, createSoldier } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const TANK: CrewRules = { armor: ArmorType.Heavy, strength: 400, primary: '120mm', techLevel: 2 };
const TRUCK: CrewRules = { armor: ArmorType.Light, strength: 200, techLevel: -1 };
const SHELL = { rules: { damage: 90 }, warhead: { rules: { infDeath: InfDeathType.ExplodeAlt } } };
const BULLETS = { rules: { damage: 15 }, warhead: { rules: { bullets: true, infDeath: InfDeathType.Gunfire } } };
const FLAMES = { rules: { damage: 20 }, warhead: { rules: { infDeath: InfDeathType.Fire } } };

/** The part for the open sea takes over whoever dies there. */
const testAlone = test.skipIf('water' in createGore().ctx);

function createVehicle(rx: number, ry: number, rules: CrewRules = TANK, changes: object = {}): any {
    return {
        name: 'HTNK', isSpawned: true, deathType: DeathType.Normal, direction: 90, rules,
        position: { worldPosition: { x: rx * 256, y: 0, z: ry * 256 } },
        owner: { color: { asHex: () => 0x2f6fd8 }, country: { side: 1 } },
        isInfantry: () => false, isTechno: () => true, isBuilding: () => false, isAircraft: () => false, isVehicle: () => true,
        ...changes,
    };
}
/** The gore module with a vehicle that is about to die. The attacker stands to the left. */
function createScene(rules?: CrewRules, changes?: object, ...world: Parameters<typeof createGore>) {
    const scene = createGore(...world);
    const vehicle = createVehicle(4, 4, rules, changes);
    const killer = createVehicle(1, 4);
    const { x, y, z } = vehicle.position.worldPosition;
    return {
        ...scene, vehicle,
        blowUp: (power = 1) => scene.ctx.signals.blast.emit({ x, y: y + 24, z, power, kind: 'shell' }),
        ruin: (fate: string) => scene.ctx.signals.ruin.emit({ x, y, z, fate }),
        lose: (weapon: object = SHELL, attacker: any = killer) => scene.kill(vehicle, { obj: attacker, weapon }),
        crews: () => (scene.module as any).crews,
        count: scene.count,
    };
}

describe('who is inside', () => {
    const count = (rules: CrewRules, name = 'X', isAircraft = false) => {
        const random = new VfxRandom(5);
        return Array.from({ length: 40 }, () => countCrew({ name, rules, isAircraft }, random));
    };
    const range = (counts: number[]) => [Math.min(...counts), Math.max(...counts)];

    test('nobody sits in robots, missiles and animals', () => {
        expect(range(count({ ...TANK, armor: ArmorType.Special_1 }, 'DRON'))).toEqual([0, 0]);
        expect(range(count(TANK, 'ROBO'))).toEqual([0, 0]);
        expect(range(count({ missileSpawn: true, strength: 50 }, 'V3ROCKET', true))).toEqual([0, 0]);
        expect(range(count({ organic: true, naval: true, strength: 200 }, 'DLPH'))).toEqual([0, 0]);
    });
    test('the crew fits the vehicle', () => {
        expect(range(count(TANK))).toEqual([4, 4]);
        expect(range(count({ ...TANK, strength: 300 }))).toEqual([3, 3]);
        expect(range(count({ armor: ArmorType.Light, strength: 100, primary: 'x' }))).toEqual([1, 2]);
        expect(range(count({ armor: ArmorType.Heavy, strength: 1000, harvester: true }))).toEqual([2, 2]);
        expect(range(count(TRUCK))).toEqual([2, 2]);
        expect(range(count({ naval: true, strength: 600 }))).toEqual([4, 4]);
        expect(range(count({ naval: true, strength: 9000 }))).toEqual([8, 8]);
        expect(range(count({ strength: 75 }, 'HORNET', true))).toEqual([1, 1]);
        expect(range(count({ strength: 300, consideredAircraft: true }, 'SHAD'))).toEqual([2, 2]);
        expect(range(count({ strength: 2000, balloonHover: true }, 'ZEP'))).toEqual([8, 8]);
        expect(range(count({}))).toEqual([2, 2]);
    });
    test('they are dressed for their work', () => {
        expect(findSuit({ name: 'HTNK', rules: TANK, isAircraft: false }, 1)).toBe(Suit.Soviet);
        expect(findSuit({ name: 'MTNK', rules: TANK, isAircraft: false }, 0)).toBe(Suit.Allied);
        expect(findSuit({ name: 'DEST', rules: { naval: true, primary: 'x' }, isAircraft: false }, 0)).toBe(Suit.Sailor);
        expect(findSuit({ name: 'ORCA', rules: { primary: 'x', techLevel: 3 }, isAircraft: true }, 0)).toBe(Suit.Pilot);
        expect(findSuit({ name: 'BUS', rules: TRUCK, isAircraft: false }, 1)).toBe(Suit.Civilian);
        expect(findSuit({ name: 'HTNK', isAircraft: false }, undefined)).toBe(Suit.Civilian);
        expect([TANK, TRUCK].map((rules) => hasDoors({ name: '', rules, isAircraft: false }))).toEqual([false, true]);
    });
});

describe('how they end', () => {
    test('the weapon decides as long as nobody knows better', () => {
        expect(planByWeapon(SHELL).ending).toBe(Ending.Torn);
        expect(planByWeapon(undefined).ending).toBe(Ending.Torn);
        expect(planByWeapon(BULLETS).ending).toBe(Ending.Riddled);
        expect(planByWeapon(FLAMES).ending).toBe(Ending.Burnt);
        expect(planByWeapon({ rules: { damage: 200 }, warhead: { rules: { infDeath: InfDeathType.Fire } } }).ending).toBe(Ending.Torn);
        expect(planByWeapon({ rules: { isElectricBolt: true } }).ending).toBe(Ending.Shocked);
        expect(planByFate('burnOut')?.ending).toBe(Ending.Burnt);
        expect(planByFate('toString')).toBeUndefined();
    });

    test('an explosion tears them apart, away from the attacker', () => {
        const scene = createScene();
        scene.blowUp();
        scene.lose();
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(6);
        expect(scene.crews().count).toBe(0);
        const right = scene.crews().pieces.splashes.filter(({ x }: { x: number }) => x > 1024).length;
        expect(right).toBeGreaterThan(0);
        expect(scene.crews().pieces.splashes.length - right).toBe(0);
        scene.run(6);
        expect(scene.count().stains).toBeGreaterThan(8);
        expect(scene.blood()).toBeGreaterThan(0.5);
        expect(scene.ctx.decals.count).toBeGreaterThan(4);
    });

    test('when the ammunition burns first, they fly with the turret', () => {
        const scene = createScene();
        scene.ruin('cookOff');
        scene.blowUp(0.36);
        scene.lose();
        scene.run(1);
        expect(scene.count().bodies).toBe(0);
        expect(scene.crews().count).toBe(1);
        scene.blowUp(1.2);
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(6);
        expect(scene.crews().count).toBe(0);
    });

    test('bullets make holes: blood runs out, one hangs out of the hatch and falls down after a while', () => {
        let hung = 0;
        for (let i = 0; i < 6; i++) {
            const scene = createScene();
            scene.lose(BULLETS);
            scene.run(1.5);
            expect(scene.count().bodies).toBe(0);
            expect(scene.crews().hanging).toBeGreaterThan(0);
            const hangs = scene.crews().pieces.hanging.things.some(({ onEnd }: { onEnd?: object }) => onEnd);
            hung += hangs ? 1 : 0;
            expect(scene.count().corpses).toBe(0);
            scene.run(14);
            expect(scene.count().corpses).toBe(hangs ? 1 : 0);
            expect(scene.blood()).toBeGreaterThan(0.6);
        }
        expect(hung).toBeGreaterThan(0);
    });

    test('whatever the weapon was, a vehicle that bursts tears its crew apart', () => {
        const scene = createScene();
        scene.blowUp(1.2);
        scene.lose(BULLETS);
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(6);
    });

    test('fire leaves little blood', () => {
        const burnt = createScene();
        burnt.lose(FLAMES);
        burnt.run(5);
        const shot = createScene();
        shot.lose(BULLETS);
        shot.run(5);
        expect(burnt.blood()).toBeLessThan(shot.blood() * 0.5);
    });

    test('whoever hangs there is torn off when the wreck goes off after all', () => {
        const scene = createScene();
        scene.ruin('riddled');
        scene.lose(BULLETS);
        scene.run(1.2);
        scene.blowUp(1.2);
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(3);
        expect(scene.crews().pieces.hanging.things.some(({ onEnd }: { onEnd?: object }) => onEnd)).toBe(false);
    });

    test('whoever hangs there moves along with the wreck and falls when that breaks up', () => {
        const scene = createScene();
        const { x, y, z } = scene.vehicle.position.worldPosition;
        const hull = { shift: 0, isThere: true };
        const locate = (front: number, left: number, up: number) => hull.isThere ? { x: x + hull.shift + front * 50, y: y + up * 60, z: z + left * 40 } : undefined;
        const hanging = scene.crews().pieces.hanging;
        for (let tries = 0; !hanging.bodies && tries < 20; tries++) {
            scene.ctx.signals.ruin.emit({ x, y, z, fate: 'riddled', locate });
            scene.lose(BULLETS);
            scene.run(1);
        }
        const [body] = hanging.things.filter(({ onEnd }: { onEnd?: object }) => onEnd);
        const from = { x: body.x, y: body.y };
        expect(from.y).toBeCloseTo(66);
        hull.shift = 120;
        scene.run(0.3);
        expect(body.x - from.x).toBeCloseTo(120);
        const corpses = scene.count().corpses;
        hull.isThere = false;
        scene.run(0.3);
        expect(hanging.count).toBe(0);
        expect(scene.count().corpses).toBeGreaterThan(corpses);
    });

    test('a wreck that rolls on draws a trail, and its explosion is felt where it is by then', () => {
        const scene = createScene(TANK, { moveTrait: { velocity: { x: 9, z: 0 } } });
        const { x, y, z } = scene.vehicle.position.worldPosition;
        const hull = { shift: 0 };
        const locate = (front: number, left: number, up: number) => ({ x: x + hull.shift + front * 50, y: y + up * 60, z: z + left * 40 });
        scene.ctx.signals.ruin.emit({ x, y, z, fate: 'riddled', locate });
        scene.lose(BULLETS);
        scene.run(1.6, (seconds) => hull.shift += 260 * seconds);
        const { shift } = hull;
        const along = scene.spills.map((spill) => (spill.x - x) / shift);
        expect(along.length).toBeGreaterThan(2);
        expect(Math.min(...along)).toBeGreaterThan(0.05);
        expect(Math.max(...along)).toBeGreaterThan(0.75);
        scene.ctx.signals.blast.emit({ x: x + shift, y, z, power: 1.4, kind: 'shell' });
        scene.run(0.1);
        const { count, x: places } = scene.ctx.bodies as any;
        expect(count).toBeGreaterThan(3);
        expect(Math.min(...places.slice(0, count))).toBeGreaterThan(x + shift * 0.6);
    });

    test('what drove when it burst throws its crew forward', () => {
        const drift = (velocity: number) => {
            const scene = createScene(TANK, { moveTrait: { velocity: { x: 0, z: velocity } } });
            Object.assign(scene.ctx, { random: new VfxRandom(7) });
            scene.blowUp();
            scene.lose(SHELL, undefined);
            scene.run(0.05);
            // Limbs and clothes. The small bits are too light to go on for long.
            const own = new Set(scene.crews().pieces.types.values());
            const { count, vz, types } = scene.ctx.bodies as any;
            const speeds: number[] = [...vz.slice(0, count)].filter((_, i) => own.has(types[i]));
            return speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
        };
        expect(drift(12) - drift(0)).toBeGreaterThan(80);
        expect(drift(0) - drift(-12)).toBeGreaterThan(80);
    });

    test('a crushed vehicle bleeds to all sides without flying limbs', () => {
        const scene = createScene(TRUCK, { deathType: DeathType.Crush });
        scene.lose({}, createVehicle(4, 4));
        scene.run(0.1);
        const { splashes } = scene.crews().pieces;
        expect(splashes.some(({ x }: { x: number }) => x < 1024)).toBe(true);
        expect(splashes.some(({ x }: { x: number }) => x > 1024)).toBe(true);
        scene.run(3);
        expect(scene.blood()).toBeGreaterThan(0.6);
    });

    test('a crashed aircraft strews its crew in the direction of its flight', () => {
        const scene = createScene({ strength: 300, primary: 'x', techLevel: 3 }, { isAircraft: () => true, isVehicle: () => false });
        const { worldPosition } = scene.vehicle.position;
        worldPosition.y = 600;
        scene.events.dispatch({ type: EventType.ObjectCrashing, gameObject: scene.vehicle } as any);
        scene.run(1, (seconds) => {
            worldPosition.z -= 500 * seconds;
            worldPosition.y -= 600 * seconds;
        });
        worldPosition.y = 0;
        scene.lose();
        scene.run(0.1);
        const { splashes } = scene.crews().pieces;
        expect(splashes.length).toBeGreaterThan(2);
        expect(splashes.every(({ z }: { z: number }) => z < worldPosition.z)).toBe(true);
    });

    /** A helicopter that the match has destroyed already, while the player still sees it fall. */
    function createFall(fate: string) {
        const scene = createScene({ strength: 300, consideredAircraft: true, primary: 'x', techLevel: 3 });
        const { worldPosition } = scene.vehicle.position;
        const shown = { x: worldPosition.x, y: 500, z: worldPosition.z, isFalling: true };
        worldPosition.y = 500;
        scene.events.dispatch({ type: EventType.ObjectCrashing, gameObject: scene.vehicle } as any);
        scene.ctx.signals.ruin.emit({ ...shown, fate, unit: scene.vehicle, isFalling: () => shown.isFalling, locate: () => ({ ...shown }) });
        worldPosition.y = 0;
        scene.lose();
        return { ...scene, shown };
    }

    test('the crew of a helicopter comes out where and when the player sees it hit the ground', () => {
        const scene = createFall('loseRotor');
        const { splashes } = scene.crews().pieces;
        scene.run(1, (seconds) => {
            scene.shown.x -= 400 * seconds;
            scene.shown.y -= 450 * seconds;
        });
        expect([scene.count().bodies, splashes.length, scene.crews().count]).toEqual([0, 0, 1]);
        scene.shown.isFalling = false;
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(2);
        expect(splashes.length).toBeGreaterThan(2);
        expect(splashes.every(({ x }: { x: number }) => x < scene.shown.x)).toBe(true);
        expect(scene.crews().count).toBe(0);
    });

    test('one that fell to pieces in the air leaves its crew where the match has the crash', () => {
        // Vehicles have a way to burst as well, which is something else.
        const scene = createScene({ strength: 300, consideredAircraft: true, primary: 'x', techLevel: 3 });
        scene.events.dispatch({ type: EventType.ObjectCrashing, gameObject: scene.vehicle } as any);
        const { x, y, z } = scene.vehicle.position.worldPosition;
        scene.ctx.signals.ruin.emit({ x, y, z, fate: 'burst', unit: scene.vehicle, isFalling: () => false, locate: () => undefined });
        scene.lose();
        scene.run(0.1);
        expect(scene.crews().pieces.splashes.length).toBeGreaterThan(2);
        expect([scene.crews().count, scene.crews().hanging]).toEqual([0, 0]);
    });

    test('whoever lands hard dies when the wreck goes off', () => {
        const scene = createFall('hardLanding');
        scene.run(0.5);
        scene.shown.isFalling = false;
        scene.run(1);
        expect(scene.count().bodies).toBe(0);
        expect(scene.crews().count).toBe(1);
        const { x, z } = scene.shown;
        scene.ctx.signals.blast.emit({ x, y: 20, z, power: 1, kind: 'fire' });
        scene.run(0.1);
        expect(scene.count().bodies).toBeGreaterThan(2);
        expect(scene.crews().count).toBe(0);
    });

    test('what comes apart without an explosion lets its crew fall out', () => {
        const scene = createScene();
        for (let i = 0; i < 4; i++) {
            scene.ruin('fallApart');
            scene.lose(BULLETS);
        }
        scene.run(0.5);
        expect(scene.count().corpses).toBe(0);
        scene.run(1.5);
        expect(scene.count().corpses).toBeGreaterThan(2);
        expect(scene.crews().pieces.hanging.bodies).toBe(0);
        expect(scene.count().bodies).toBe(0);
    });

    test('blood sticks to the sides of the wreck that one can see', () => {
        const { x, y, z } = createVehicle(4, 4).position.worldPosition;
        for (const degrees of [0, 45, 100, 225, 300]) {
            const scene = createScene();
            const cos = Math.cos((degrees * Math.PI) / 180);
            const sin = Math.sin((degrees * Math.PI) / 180);
            const locate = (front: number, left: number, up: number) => ({
                x: x + front * 90 * cos - left * 50 * sin, y: y + up * 60, z: z + front * 90 * sin + left * 50 * cos,
            });
            for (let i = 0; i < 4; i++) {
                scene.ctx.signals.ruin.emit({ x, y, z, fate: 'riddled', locate });
                scene.lose(BULLETS);
            }
            scene.run(1.2);
            const smears = scene.crews().pieces.hanging.things.filter(({ onEnd }: { onEnd?: object }) => !onEnd);
            expect(smears.length).toBeGreaterThan(6);
            expect(smears.filter((smear: { x: number; z: number }) => smear.x + smear.z < x + z)).toEqual([]);
        }
    });

    const SHIP: CrewRules = { naval: true, strength: 600, primary: 'x' };
    const onWater = (changes: object = {}) => createScene(SHIP, changes, 8, () => ({ terrainType: TerrainType.Water }));

    testAlone('the crew of a ship ends in the water', () => {
        const scene = onWater();
        scene.blowUp();
        scene.lose();
        scene.run(1);
        expect(scene.count()).toMatchObject({ bodies: 0, corpses: 0, stains: 0 });
    });

    testAlone('whoever goes down without a hit comes up again in one piece', () => {
        const scene = onWater({ deathType: DeathType.Sink });
        scene.lose({});
        scene.run(1.5);
        expect(scene.count()).toMatchObject({ bodies: 0, corpses: 0 });
        scene.run(1.5);
        expect(scene.count()).toMatchObject({ bodies: 0, corpses: 2 });
    });

    test('the part for the open sea has crews of its own', () => {
        const scene = onWater();
        Object.assign(scene.ctx, { water: {} });
        scene.blowUp();
        scene.lose();
        scene.run(1);
        expect(scene.count()).toMatchObject({ bodies: 0, corpses: 0 });
        const onLand = createScene();
        Object.assign(onLand.ctx, { water: {} });
        onLand.blowUp();
        onLand.lose();
        onLand.run(0.1);
        expect(onLand.count().bodies).toBeGreaterThan(6);
    });
});

describe('limits', () => {
    test('nobody in it, nothing to see: robots, chrono weapons, hidden places, the option', () => {
        const check = (rules: CrewRules, changes: object, prepare: (scene: ReturnType<typeof createScene>) => void = () => { }) => {
            const scene = createScene(rules, changes);
            prepare(scene);
            scene.blowUp();
            scene.lose();
            scene.run(2);
            expect(scene.count()).toMatchObject({ bodies: 0, corpses: 0, stains: 0 });
            expect(scene.blood()).toBe(0);
        };
        check(TANK, { name: 'ROBO' });
        check(TANK, { deathType: DeathType.Temporal });
        check(TANK, { isSpawned: false });
        check(TANK, {}, (scene) => (scene.shroud.isHidden = true));
        check(TANK, {}, (scene) => (scene.settings.gore.value = false));
    });

    test('the survivor of the match is missing among the dead', () => {
        const lose = (survives: boolean) => {
            const scene = createScene(TRUCK, { crewedTrait: {} });
            if (survives) {
                scene.events.dispatch({ type: EventType.ObjectSpawn, gameObject: createSoldier(4, 4) } as any);
            }
            scene.lose(BULLETS);
            return scene.crews().waiting[0].people;
        };
        expect([lose(false), lose(true)]).toEqual([2, 1]);
    });

    test('many vehicles at once share what there is', () => {
        const scene = createScene();
        for (let i = 0; i < 24; i++) {
            const vehicle = createVehicle(1 + (i % 6), 1 + Math.floor(i / 6));
            scene.ctx.signals.blast.emit({ ...vehicle.position.worldPosition, power: 1, kind: 'shell' });
            scene.kill(vehicle, { weapon: SHELL });
        }
        scene.run(0.4);
        expect(scene.count().bodies).toBeGreaterThan(20);
        expect(scene.count().bodies).toBeLessThan(150);
        scene.run(5);
        expect(scene.crews().count).toBe(0);
        expect(scene.hasFailed()).toBe(false);
    });

    test('switched off in the middle, everything is gone', () => {
        const scene = createScene();
        scene.blowUp();
        scene.lose();
        // Soldiers were hit as well, their limbs are in the air just like those of the crew.
        scene.kill(createSoldier(5, 5, { infDeathType: InfDeathType.ExplodeAlt }));
        scene.run(0.3);
        expect(scene.count().bodies).toBeGreaterThan(10);
        scene.settings.gore.value = false;
        const spilled = scene.spills.length;
        scene.run(8);
        expect(scene.spills).toHaveLength(spilled);
        expect(scene.crews().hanging).toBe(0);
        expect(scene.count()).toMatchObject({ corpses: 0, stains: 0 });
        const { pieces } = scene.crews();
        scene.ctx.decals.lift(1024, 0, 1024, 4000, (type) => expect(pieces.flesh.has(type)).toBe(false));
        expect(scene.hasFailed()).toBe(false);
    });
});

import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { Object3D } from 'three';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { EventType } from '@/game/event/EventType';
import { AnimationState } from '@/engine/Animation';
import { TerrainType } from '@/engine/type/TerrainType';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import type { DecalOptions } from '@/engine/vfx/core/DecalPool';
import type { BlastKind } from '@/engine/vfx/core/VfxSignals';
import { Pose } from '@/engine/vfx/gore/Corpse';
import { setHeight } from '@/engine/vfx/motion/Motion';
import type { TileSpec } from './fixture';
import { createFile, createGore, createSoldier } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const LAKE = () => ({ terrainType: TerrainType.Water });
/** The match shows the deaths, as it does when too many die at once. */
const createCrowd = (size?: number, spec?: () => TileSpec) => createGore(size, spec, true);

/** A soldier as the match draws it: first the fall, then one of its general corpses. */
function createShown() {
    const frames = { fall: 0, body: 10 };
    const file = createFile();
    const shown: any = {
        renderableManager: {}, deathAnimSequencePlaying: true, currentSequenceParams: { startFrame: 8, frameCount: 4 },
        animRunner: { animation: { getState: () => AnimationState.RUNNING, getCurrentFrame: () => frames.fall } },
    };
    return {
        shown, frames,
        showBody: () => {
            shown.deadBodyAnimRenderable = {
                name: 'DEATH_A', palette: { getColorAsHex: (index: number) => index }, objectArt: { paletteType: 2 },
                animationRunner: { getCurrentFrame: () => frames.body }, getShpFile: () => file, getAnimProps: () => ({ start: 10, end: 11 }),
            };
        },
        end: () => {
            shown.renderableManager = undefined;
        },
    };
}
function createTank(x: number, z: number): any {
    return {
        name: 'HTNK', isSpawned: true, rules: { crusher: true }, position: { worldPosition: { x, y: 0, z } },
        isVehicle: () => true, isInfantry: () => false, isTechno: () => true, isBuilding: () => false, isAircraft: () => false,
    };
}

describe('deaths that the match shows', () => {
    test('a shot soldier falls, bleeds for a while and stays', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4), { obj: createTank(512, 1024) });
        scene.run(0.1);
        expect(scene.spills).toHaveLength(0);
        expect(scene.corpses[0].pose).toBe(Pose.Falling);
        scene.run(5);
        expect(scene.spills.length).toBeGreaterThan(2);
        expect(scene.blood()).toBeGreaterThan(0.9);
        expect(scene.blood()).toBeLessThan(1.3);
        expect(scene.corpses.map(({ pose, x, z }) => [pose, x, z])).toEqual([[Pose.Lying, 1024, 1024]]);
        expect(scene.count()).toMatchObject({ scenes: 0, wounds: 0, corpses: 1 });
        expect(scene.count().stains).toBeGreaterThan(3);
    });

    test('a strong explosion leaves parts instead of a body', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4, { infDeathType: InfDeathType.ExplodeAlt }));
        scene.run(0.1);
        expect(scene.count().corpses).toBe(0);
        expect(scene.count().bodies).toBeGreaterThan(8);
        scene.run(6);
        expect(scene.ctx.decals.count).toBeGreaterThan(5);
        expect(scene.blood()).toBeGreaterThan(0.8);
    });

    test('whoever blows himself up loses limbs, although the match lets him fall like someone who was shot', () => {
        const countLimbs = (isBomber: boolean) => {
            const scene = createCrowd();
            const soldier = createSoldier(4, 4);
            scene.kill(soldier, isBomber ? { obj: soldier } : {});
            scene.run(0.05);
            return scene.flying().filter((name) => name.includes('limbs')).length;
        };
        expect([countLimbs(false), countLimbs(true)]).toEqual([0, 2]);
    });

    test('everyone loses only what they carried', () => {
        const drop = (name: string, civilian = false) => {
            const scene = createGore();
            const rules = { isHuman: true, primary: 'GUN', civilian, ini: { getBool: () => false } };
            for (let i = 0; i < 8; i++) {
                scene.kill(createSoldier(2 + (i % 4), 3 + Math.floor(i / 4), { name, rules, infDeathType: InfDeathType.ExplodeAlt }));
            }
            const flown = new Set<string>();
            scene.run(3, () => scene.flying().forEach((sprite) => flown.add(sprite)));
            return [...flown].filter((sprite) => /helmet|weapon/.test(sprite)).sort();
        };
        expect(['E1', 'TANY', 'BRUTE', 'UNKNOWN'].map((name) => drop(name))).toEqual([
            ['gore-helmet', 'gore-weapon'], ['gore-weapon'], [], ['gore-helmet', 'gore-weapon'],
        ]);
        expect(drop('CIV1', true)).toEqual([]);
    });

    test('burnt ground and no blood below somebody who burned', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4, { infDeathType: InfDeathType.Fire }));
        const fires: { x: number; seconds: number }[] = [];
        scene.ctx.signals.fire.on((fire) => fires.push(fire));
        scene.run(4);
        expect(fires.map(({ x }) => x)).toEqual([1024]);
        expect(fires[0].seconds).toBeGreaterThan(3);
        expect(scene.soot).toEqual([{ x: 1024, z: 1024 }]);
        expect(scene.spills).toHaveLength(0);
        expect(scene.corpses[0]).toMatchObject({ burnt: true, pose: Pose.Lying });
    });

    test('nothing at all happens when somebody is erased from time or dies in the shroud', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4, { deathType: DeathType.Temporal }));
        scene.shroud.isHidden = true;
        scene.kill(createSoldier(4, 4));
        scene.run(0.5);
        expect(scene.count()).toEqual({ scenes: 0, corpses: 0, stains: 0, wounds: 0, trails: 0, waiting: 0, bodies: 0, dying: 0 });
        expect(scene.ctx.particles.count).toBe(0);
        expect(scene.spills).toHaveLength(0);
    });

    test('a body in a lake floats in a red cloud and goes down', () => {
        const scene = createCrowd(8, LAKE);
        scene.kill(createSoldier(4, 4, { zone: ZoneType.Water }));
        scene.run(1.5);
        expect(scene.corpses[0].pose).toBe(Pose.Floating);
        expect(scene.count().stains).toBe(0);
        scene.run(5);
        expect(scene.corpses[0].pose).toBe(Pose.Sinking);
        scene.run(2);
        expect(scene.count().corpses).toBe(0);
        expect(scene.spills).toHaveLength(0);
    });

    describe('a paratrooper', () => {
        function shoot(spec?: () => TileSpec) {
            const scene = createCrowd(8, spec);
            const soldier = createSoldier(4, 4, { stance: StanceType.Paradrop, position: { worldPosition: { x: 1024, y: 700, z: 1024 } } });
            const { shown } = createShown();
            shown.paradropAnim = {
                name: 'PARACH', palette: { getColorAsHex: (index: number) => index }, objectArt: { paletteType: 2 },
                getShpFile: () => createFile(), getAnimProps: () => ({ start: 0, end: 9, loopStart: 2 }),
            };
            scene.shown.set(soldier, shown);
            const { decals, signals } = scene.ctx;
            const placed: DecalOptions[] = [];
            const splashes: object[] = [];
            const add = decals.add.bind(decals);
            decals.add = (options) => {
                placed.push(options);
                return add(options);
            };
            // Nothing moves the parachute aside, but everything else that falls down.
            signals.splash.on((splash) => splash.x === 1024 && splash.z === 1024 && splashes.push(splash));
            scene.kill(soldier);
            return { scene, splashes, findCloth: () => placed.filter(({ sprite }) => sprite.name === 'gore:PARACH:cloth') };
        }

        test('falls out of his parachute, which comes down much later and stays there', () => {
            const { scene, findCloth } = shoot();
            scene.run(2);
            expect(scene.corpses[0]).toMatchObject({ pose: Pose.Lying, y: 0 });
            expect(findCloth()).toEqual([]);
            scene.run(6);
            expect(findCloth()).toHaveLength(1);
            expect(findCloth()[0]).toMatchObject({ x: 1024, y: 0, z: 1024 });
        });

        test('sinks into a lake, and so does his parachute', () => {
            const { scene, splashes, findCloth } = shoot(LAKE);
            scene.run(3);
            expect(scene.corpses[0].pose).toBe(Pose.Floating);
            expect(splashes).toHaveLength(0);
            scene.run(6);
            expect(scene.count().corpses).toBe(0);
            expect(splashes).toHaveLength(1);
            expect(findCloth()).toEqual([]);
        });
    });

    test('units without the usual data do not disturb the others', () => {
        const scene = createCrowd();
        const strange = [
            { owner: undefined, art: undefined, rules: undefined, zone: undefined, deathType: undefined, infDeathType: undefined },
            { art: { imageName: 'X', sequences: new Map() }, infDeathType: 99 }, { name: 'NEW', rules: {} },
            { owner: { color: undefined } }, { rules: { isHuman: false }, art: { imageName: 'BIRD' } },
        ];
        strange.forEach((changes, i) => scene.kill(createSoldier(2 + i, 4, changes), i & 1 ? {} : { obj: {} }));
        scene.run(3);
        expect(scene.hasFailed()).toBe(false);
        expect(scene.count().corpses).toBe(strange.length);
    });
});

describe('hand-over from the match', () => {
    function shoot() {
        const scene = createCrowd();
        const soldier = createSoldier(4, 4);
        const view = createShown();
        scene.shown.set(soldier, view.shown);
        scene.kill(soldier);
        scene.run(0.3);
        return { scene, view };
    }

    test('our body lies hidden below the one of the match until its last complete image', () => {
        const { scene, view } = shoot();
        expect(scene.count().corpses).toBe(0);
        scene.run(0.7);
        expect(scene.corpses[0].isHidden).toBe(true);
        view.showBody();
        scene.run(0.5);
        expect(scene.corpses[0].isHidden).toBe(true);
        view.frames.body = 11;
        scene.run(0.1);
        const [corpse] = scene.corpses;
        expect([corpse.isHidden, corpse.picture.sprite.name]).toEqual([false, 'gore:DEATH_A:11']);
        expect(corpse.isCovered()).toBe(true);
        expect(corpse.age).toBe(0);
        view.end();
        scene.run(0.1);
        expect(corpse.isCovered).toBeUndefined();
        expect(scene.count()).toMatchObject({ corpses: 1, scenes: 0 });
    });

    test('a corpse of the match without an image does not keep us waiting', () => {
        const { scene, view } = shoot();
        view.showBody();
        view.shown.deadBodyAnimRenderable.getShpFile = () => undefined;
        scene.run(1);
        expect(scene.corpses[0]).toMatchObject({ isHidden: false, isCovered: undefined });
    });

    test('an explosion cannot move the body of the match, but moves ours afterwards', () => {
        const { scene, view } = shoot();
        view.showBody();
        view.frames.body = 11;
        scene.run(1);
        const [corpse] = scene.corpses;
        const before = scene.count().bodies;
        const blast = { x: 1100, y: 0, z: 1024, power: 0.5, kind: 'shell' as const };
        scene.ctx.signals.blast.emit(blast);
        expect(corpse.pose).toBe(Pose.Lying);
        expect(scene.count().bodies).toBeGreaterThan(before);
        view.end();
        scene.run(0.1);
        scene.ctx.signals.blast.emit(blast);
        expect(corpse.pose).toBe(Pose.Flying);
        scene.run(3);
        expect(corpse.pose).toBe(Pose.Lying);
        expect(corpse.x).toBeLessThan(1000);
    });

    test('animals end with the last image of their own sequence', () => {
        const scene = createCrowd();
        const dog = createSoldier(4, 4, { rules: { isHuman: false } });
        const view = createShown();
        scene.shown.set(dog, view.shown);
        scene.kill(dog);
        scene.run(1);
        expect(scene.corpses[0].isHidden).toBe(true);
        view.frames.fall = 3;
        scene.run(0.1);
        expect(scene.corpses[0]).toMatchObject({ isHidden: false, picture: { sprite: { name: 'gore:GI:11' } } });
    });
});

describe('the dead and the fight around them', () => {
    test('a strong explosion tears a body apart', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4));
        scene.run(4);
        const { bodies } = scene.count();
        scene.ctx.signals.blast.emit({ x: 1040, y: 0, z: 1024, power: 1.5, kind: 'shell' });
        expect(scene.count().corpses).toBe(0);
        expect(scene.count().bodies).toBeGreaterThan(bodies + 2);
    });

    test('fire chars the dead, gas and electricity leave them as they are', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4));
        scene.run(4);
        const [corpse] = scene.corpses;
        const { palette } = corpse;
        const blow = (kind: BlastKind) => scene.ctx.signals.blast.emit({ x: 1100, y: 0, z: 1024, power: 0.4, kind });
        blow('toxic');
        blow('electric');
        expect(corpse).toMatchObject({ pose: Pose.Lying, burnt: false, palette });
        blow('fire');
        expect(corpse).toMatchObject({ pose: Pose.Flying, burnt: true });
        expect(corpse.palette).not.toBe(palette);
        const before = scene.blood();
        scene.run(3);
        expect(corpse.pose).toBe(Pose.Lying);
        expect(scene.blood()).toBe(before);
    });

    test('a tank leaves red tracks only behind the body it ran over', () => {
        const scene = createCrowd(12);
        const tank = createTank(1024, 1280);
        const soldier = createSoldier(5, 5, { deathType: DeathType.Crush });
        scene.kill(soldier, { obj: tank });
        const tracks: number[] = [];
        const stains = (scene.module as any).stains;
        const { track } = stains;
        stains.track = (x: number, ...rest: unknown[]) => {
            tracks.push(x);
            track.call(stains, x, ...rest);
        };
        scene.run(5, (seconds) => (tank.position.worldPosition.x += 300 * seconds));
        expect(scene.corpses[0].flat).toBe(true);
        expect(tracks.length).toBeGreaterThan(10);
        expect(tracks.length & 1).toBe(0);
        expect(Math.min(...tracks)).toBeGreaterThanOrEqual(1280);
        expect(Math.max(...tracks)).toBeLessThan(1280 + 1000);
        expect(scene.count().trails).toBe(0);
    });

    test('vehicles flatten the dead', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4));
        scene.run(4);
        expect(scene.corpses[0].flat).toBe(false);
        scene.objects.push(createTank(1030, 1024));
        scene.run(0.5);
        expect(scene.corpses[0].flat).toBe(true);
    });

    test('snow covers the dead until nothing of them is seen, and gives them back when it melts', () => {
        const scene = createCrowd();
        const shown = () => (scene.module as any).corpses.layer.ground.tints[3] / 255;
        scene.kill(createSoldier(4, 4));
        scene.run(3);
        expect(shown()).toBe(1);
        const { weather } = scene.ctx;
        Object.assign(weather, { snowfall: 1, snow: 0.8 });
        scene.run(40);
        expect(scene.corpses[0].snow).toBeGreaterThan(0.3);
        expect(shown()).toBe(1);
        Object.assign(weather, { snow: 1 });
        scene.run(140);
        expect(shown()).toBe(0);
        Object.assign(weather, { snowfall: 0, snow: 0 });
        scene.run(2);
        expect(scene.corpses[0].snow).toBe(0);
        expect(shown()).toBe(1);
    });

    test('rain washes drops away', () => {
        const count = (rain: number) => {
            const scene = createCrowd();
            scene.ctx.weather.rain = rain;
            for (let i = 0; i < 4; i++) {
                scene.module.hit(1024, 0, 1024, 1, 0, 1);
            }
            scene.run(9);
            return scene.count().stains;
        };
        expect(count(0)).toBeGreaterThan(3);
        expect(count(1)).toBe(0);
    });

    test('drops dry dark', () => {
        const scene = createCrowd();
        const redness = () => (scene.module as any).stains.batch.tints[0];
        scene.module.hit(1024, 0, 1024, 1, 0, 1);
        scene.run(2);
        expect(redness()).toBe(128);
        scene.run(14);
        expect(redness()).toBeLessThan(90);
        expect(redness()).toBeGreaterThan(50);
        scene.lighting.listeners.forEach((listener) => listener());
        scene.run(0.1);
        expect(redness()).toBeLessThan(90);
    });

    test('hits spray away from the attacker, but not from weapons that burn', () => {
        const scene = createCrowd();
        const hit = (infDeath: InfDeathType) => scene.events.dispatch({
            type: EventType.InflictDamage, target: createSoldier(4, 4), damageHitPoints: 30, currentHealth: 50,
            attacker: { obj: createTank(0, 1024), weapon: { warhead: { rules: { infDeath } } } },
        });
        hit(InfDeathType.Fire);
        expect(scene.ctx.particles.count).toBe(0);
        hit(InfDeathType.Gunfire);
        const particles = scene.ctx.particles as any;
        expect(particles.count).toBeGreaterThan(2);
        const speeds = [...particles.vx.subarray(0, particles.count)];
        expect(speeds.reduce((sum: number, vx: number) => sum + vx, 0)).toBeGreaterThan(0);
    });

    test('hits spray from the chest, lower when somebody lies down or swims', () => {
        const measure = (changes: object, spec?: () => TileSpec) => {
            const scene = createCrowd(8, spec);
            scene.events.dispatch({
                type: EventType.InflictDamage, target: createSoldier(4, 4, changes), damageHitPoints: 30, currentHealth: 50,
            });
            const { count, y } = scene.ctx.particles as any;
            return y.subarray(0, count).reduce((sum: number, height: number) => sum + height, 0) / count;
        };
        expect(measure({})).toBeGreaterThan(70);
        expect(measure({ stance: StanceType.Prone })).toBeLessThan(45);
        expect(measure({ zone: ZoneType.Water }, LAKE)).toBeLessThan(50);
        expect(measure({ zone: ZoneType.Water })).toBeGreaterThan(70);
    });

    test('hits spray from whoever has gone down into a crater, not from the air above him', () => {
        const scene = createCrowd();
        scene.ground.relief = () => -90;
        const soldier = createSoldier(4, 4);
        const poseObj = new Object3D();
        setHeight(poseObj.position, -90, 0);
        poseObj.updateMatrix();
        scene.shown.set(soldier, { getPosition: () => soldier.position.worldPosition, poseObj });
        scene.events.dispatch({ type: EventType.InflictDamage, target: soldier, damageHitPoints: 30, currentHealth: 50 });
        const { count, x, y, z } = scene.ctx.particles as any;
        const getMiddle = (values: Float32Array) => values.subarray(0, count).reduce((sum, value) => sum + value, 0) / count;
        expect(count).toBeGreaterThan(2);
        expect(getMiddle(y)).toBeWithin(-25, 5);
        expect(getMiddle(x)).toBeWithin(1024 - 30, 1024 + 30);
        expect(getMiddle(z)).toBeWithin(1024 - 30, 1024 + 30);
    });

    test('badly hurt soldiers lose drops while they walk', () => {
        const scene = createCrowd();
        const [weak, strong] = [20, 90].map((health, i) => createSoldier(2, 2 + i, { isMoving: true, healthTrait: { health } }));
        scene.objects.push(strong);
        scene.run(5);
        expect(scene.count().stains).toBe(0);
        scene.objects.push(weak);
        scene.run(5);
        expect(scene.count().stains).toBeGreaterThan(2);
        expect(scene.count().stains).toBeLessThan(25);
    });
});

describe('craters, puddles and bridges', () => {
    const HOLE = (depth: number) => (x: number, z: number) => (Math.hypot(x - 1024, z - 1024) < 150 ? -depth : 0);

    test('whoever stands above a crater dies on the ground, not in the air', () => {
        const scene = createCrowd();
        scene.ground.relief = HOLE(90);
        scene.kill(createSoldier(4, 4));
        scene.run(0.1);
        expect(scene.corpses[0].pose).toBe(Pose.Falling);
        scene.run(3);
        expect(scene.corpses[0]).toMatchObject({ pose: Pose.Lying, y: -90 });
    });

    test('a body slides into a crater below it, floats when it fills up and settles again', () => {
        const scene = createCrowd();
        scene.kill(createSoldier(4, 4));
        scene.run(2);
        const [corpse] = scene.corpses;
        const { x, z } = corpse;
        expect(corpse.y).toBe(0);
        scene.ground.relief = HOLE(60);
        scene.run(0.8);
        expect(corpse.y).toBeLessThan(0);
        scene.run(1);
        expect(corpse.y).toBe(-60);
        scene.ground.water = 30;
        scene.run(2);
        expect(corpse.y).toBe(-30);
        scene.ground.water = 0;
        scene.run(2);
        expect(corpse).toMatchObject({ x, y: -60, z, pose: Pose.Lying });
    });

    test('snow that fills the crater buries the body in it', () => {
        const scene = createCrowd();
        const shown = () => (scene.module as any).corpses.layer.ground.tints[3];
        scene.ground.relief = HOLE(60);
        scene.kill(createSoldier(4, 4));
        scene.run(3);
        expect(shown()).toBe(255);
        Object.assign(scene.ctx.weather, { snowfall: 0.2, snow: 1 });
        scene.run(1);
        scene.ground.relief = HOLE(30);
        scene.run(2);
        expect(scene.corpses[0].y).toBe(-60);
        expect(shown()).toBe(0);
    });

    test('a body that falls into a puddle splashes, elsewhere it thuds', () => {
        const count = (water: number) => {
            const scene = createCrowd();
            scene.ground.water = water;
            const heard: string[] = [];
            // Gear and bits splash as well, but somewhere else.
            scene.ctx.signals.splash.on(({ x, z }) => x === 1024 && z === 1024 && heard.push('splash'));
            scene.ctx.signals.clatter.on(({ material }) => material === 'flesh' && heard.push('thud'));
            scene.kill(createSoldier(4, 4));
            scene.run(1.5);
            return heard;
        };
        expect(count(0)).toEqual(['thud']);
        expect(count(12)).toEqual(['splash']);
    });

    test('nothing burns for long in a puddle', () => {
        const flames = (water: number) => {
            const scene = createCrowd();
            scene.ground.water = water;
            scene.kill(createSoldier(4, 4, { infDeathType: InfDeathType.Fire }));
            scene.run(3);
            return scene.count().scenes;
        };
        expect([flames(0), flames(12)]).toEqual([1, 0]);
    });

    const createBridge = (isHighBridge: boolean) => ({
        isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => isHighBridge, rules: {}, art: {},
        tile: { z: 0 }, tileElevation: 4,
    });
    const DECK: [number, number][] = [[4, 4], [3, 4], [4, 3], [3, 3]];

    test('blood on a bridge stays on it', () => {
        const scene = createCrowd();
        const bridge = createBridge(true);
        scene.place(bridge, DECK, true);
        const y = scene.ctx.ground.floorY(1024, 1024, 500);
        expect(y).toBeGreaterThan(300);
        scene.kill(createSoldier(4, 4, { position: { worldPosition: { x: 1024, y, z: 1024 } } }));
        scene.run(4);
        expect(scene.spills).toHaveLength(0);
        expect(scene.count().stains).toBeGreaterThan(3);
        expect(scene.corpses[0]).toMatchObject({ pose: Pose.Lying, y });
        scene.place(bridge, DECK, false);
        scene.run(0.1);
        expect(scene.count().stains).toBe(0);
        scene.run(0.9);
        expect(scene.corpses[0].pose).toBe(Pose.Flying);
        scene.run(2);
        expect(scene.corpses[0]).toMatchObject({ pose: Pose.Lying, y: 0 });
    });

    test('a low bridge that breaks gives its dead to the river', () => {
        const scene = createCrowd(8, LAKE);
        const bridge = createBridge(false);
        scene.place(bridge, DECK, true);
        scene.kill(createSoldier(4, 4));
        scene.run(3);
        expect(scene.corpses[0].pose).toBe(Pose.Lying);
        expect(scene.count().stains).toBeGreaterThan(3);
        scene.place(bridge, DECK, false);
        scene.run(1);
        expect(scene.corpses[0].pose).toBe(Pose.Floating);
        expect(scene.count().stains).toBe(0);
        scene.run(9);
        expect(scene.corpses).toHaveLength(0);
    });

    test('who stands on a bridge that breaks goes down with it', () => {
        const fall = (isHighBridge: boolean, terrainType: TerrainType) => {
            const scene = createCrowd(8, () => ({ terrainType }));
            const bridge = createBridge(isHighBridge);
            scene.place(bridge, DECK, true);
            const y = scene.ctx.ground.floorY(1024, 1024, 500);
            scene.kill(createSoldier(4, 4, { infDeathType: InfDeathType.None, position: { worldPosition: { x: 1024, y, z: 1024 } } }));
            scene.place(bridge, DECK, false);
            scene.run(0.1);
            const poses = [scene.corpses[0].pose];
            scene.run(2);
            return [...poses, scene.corpses[0].pose];
        };
        expect(fall(false, TerrainType.Water)).toEqual([Pose.Floating, Pose.Floating]);
        expect(fall(true, TerrainType.Water)).toEqual([Pose.Flying, Pose.Floating]);
        expect(fall(true, TerrainType.Clear)).toEqual([Pose.Flying, Pose.Lying]);
    });
});

describe('gore switched off', () => {
    test('only gear flies when the match shows the deaths', () => {
        const scene = createCrowd();
        scene.settings.gore.value = false;
        [1, 2, 3, 4, 5, 6, 7].forEach((infDeathType) => scene.kill(createSoldier(infDeathType, 4, { infDeathType })));
        scene.module.hit(1024, 0, 1024, 1, 0, 1);
        const sprites = new Set<string>();
        scene.run(4, () => scene.flying().forEach((name) => sprites.add(name)));
        expect([...sprites].sort()).toEqual(['gore-helmet', 'gore-weapon']);
        expect(scene.count()).toMatchObject({ corpses: 0, stains: 0, wounds: 0, scenes: 0 });
        expect([scene.spills.length, scene.soot.length]).toEqual([0, 0]);
    });

    test('takes away what is already there', () => {
        const scene = createGore();
        scene.kill(createSoldier(3, 3, { infDeathType: InfDeathType.ExplodeAlt }));
        scene.kill(createSoldier(4, 4));
        scene.run(1);
        expect(scene.spills).not.toHaveLength(0);
        scene.settings.gore.value = false;
        expect(scene.count()).toMatchObject({ corpses: 0, stains: 0, wounds: 0, scenes: 0 });
        expect(scene.spills).toHaveLength(0);
        scene.run(4);
        const left = (scene.ctx.decals as any).decals.filter((decal: any) => decal.alive).map((decal: any) => decal.loose.sprite.name);
        expect(left.filter((name: string) => !/helmet|weapon/.test(name))).toEqual([]);
        scene.settings.gore.value = true;
        scene.kill(createSoldier(4, 4));
        scene.run(7);
        expect(scene.count().corpses).toBe(1);
    });

    test('keeps the pieces of other modules', () => {
        const scene = createGore();
        const { bodies, decals } = scene.ctx;
        scene.kill(createSoldier(3, 3, { infDeathType: InfDeathType.ExplodeAlt }));
        scene.run(5);
        bodies.spawn(new BodyType({ sprite: scene.ctx.kit.shadow, palette: 0, radius: 8 }), 1024, 20, 1024, 0, 0, 0);
        scene.run(4);
        scene.settings.gore.value = false;
        const names = (decals as any).decals.filter((decal: any) => decal.alive).map((decal: any) => decal.loose.sprite.name);
        expect(names).toContain('shadow');
        expect(names.some((name: string) => name.includes('limbs'))).toBe(false);
    });
});

describe('limits', () => {
    test('hundreds of deaths at once stay within bounds', () => {
        const scene = createGore(12);
        const { maxBodies, maxDecals } = scene.ctx.quality;
        const most = { corpses: 0, scenes: 0, stains: 0, bodies: 0, wounds: 0, waiting: 0, spills: 0 };
        for (let wave = 0; wave < 10; wave++) {
            for (let i = 0; i < 120; i++) {
                const infDeathType = 1 + (i % 7);
                scene.kill(createSoldier(1 + (i % 10), 1 + ((i * 7) % 10), { infDeathType }));
            }
            const spilled = scene.spills.length;
            scene.run(1, () => {
                const now = scene.count() as any;
                Object.keys(most).filter((key) => key in now).forEach((key) => ((most as any)[key] = Math.max((most as any)[key], now[key])));
            });
            most.spills = Math.max(most.spills, scene.spills.length - spilled);
        }
        expect(most.waiting).toBeLessThanOrEqual(64);
        expect(most.wounds).toBeLessThanOrEqual(48);
        expect(most.scenes).toBeLessThanOrEqual(150);
        expect(most.corpses).toBeLessThanOrEqual(150);
        expect(most.stains).toBeLessThanOrEqual(maxDecals * 0.6);
        expect(most.bodies).toBeLessThanOrEqual(maxBodies);
        expect(most.spills).toBeLessThanOrEqual(25);
        scene.run(4);
        expect(scene.count().corpses).toBeLessThanOrEqual(Math.max(8, Math.round(maxDecals * 0.18)));
        expect(scene.hasFailed()).toBe(false);
    });

    test('a full transport throws out only a few of its passengers, burning and to different sides', () => {
        const scene = createCrowd(8);
        const fires: object[] = [];
        scene.ctx.signals.fire.on((fire) => fires.push(fire));
        for (let i = 0; i < 12; i++) {
            scene.kill(createSoldier(4, 4, { isSpawned: false }), { obj: createTank(0, 1024) });
        }
        scene.run(0.05);
        expect([scene.count().corpses, fires.length]).toEqual([5, 5]);
        const [a, b, c] = scene.corpses.map(({ x, z }) => Math.atan2(z - 1024, x - 1024));
        for (const [one, other] of [[a, b], [b, c], [c, a]]) {
            expect(Math.cos(one - other)).toBeLessThan(0.7);
        }
        scene.run(6);
        expect(scene.count()).toMatchObject({ corpses: 5, scenes: 0 });
        expect(scene.corpses.every(({ pose }) => pose === Pose.Lying)).toBe(true);
    });

    test('pictures are cut one by one as soon as a soldier is seen, not when he dies', () => {
        const scene = createCrowd();
        const soldier = createSoldier(4, 4);
        scene.objects.push(soldier);
        const before = scene.file.reads;
        let most = 0;
        let last = before;
        scene.run(2, () => {
            const { reads } = scene.file;
            most = Math.max(most, reads - last);
            last = reads;
        });
        const { reads } = scene.file;
        expect(reads).toBeGreaterThan(before + 1);
        expect(most).toBe(1);
        scene.kill({ ...soldier, infDeathType: InfDeathType.ExplodeAlt });
        scene.run(1);
        expect(scene.file.reads).toBe(reads);
    });

    test('leaves nothing behind after the match', () => {
        const scene = createGore();
        scene.kill(createSoldier(4, 4));
        scene.run(7);
        const meshes = scene.ctx.root.children.length;
        scene.system.dispose();
        expect(scene.ctx.root.children.length).toBe(meshes - 7);
        scene.kill(createSoldier(4, 4));
        expect(scene.count().waiting).toBe(0);
        expect(() => (scene.settings.gore.value = false)).not.toThrow();
        expect(scene.count().corpses).toBe(1);
    });
});

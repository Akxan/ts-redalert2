import { afterEach, describe, expect, test } from 'bun:test';
import { Object3D, Vector3 } from 'three';
import { EventType } from '@/game/event/EventType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { ArmorType } from '@/game/type/ArmorType';
import { SpeedType } from '@/game/type/SpeedType';
import { TerrainType } from '@/engine/type/TerrainType';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { setHeight } from '@/engine/vfx/motion/Motion';
import { pickRoofPlaces, readFirePlaces } from '@/engine/vfx/wreck/match/DamageWatch';
import { blowsItselfUp, classifyDeath, DeathKind } from '@/engine/vfx/wreck/match/deathKind';
import {
    describeBridge, describeBuilding, describeFootprint, describeSmallThing, describeTree, describeVehicle, getFabric, getPlace, getPush, getVehicleSize,
} from '@/engine/vfx/wreck/match/describe';
import type { MatchBridge, MatchObject } from '@/engine/vfx/wreck/match/matchTypes';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { boxCorners, createModel, FakeModels } from './pieceFixture';
import { createHouse, createImageFile, createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const createBridge = (extra: Record<string, unknown> = {}) => createObject('Overlay', 11, 12, {
    art: { imageName: 'bridge' }, rules: {}, overlayId: 24, isBridge: () => true, isXBridge: () => true, isHighBridge: () => true,
    getFoundation: () => ({ width: 1, height: 3 }), ...extra,
}) as unknown as MatchBridge;

describe('what counts as an explosion', () => {
    const kindOf = (object: MatchObject, extra: Partial<MatchObject> = {}) => classifyDeath(Object.assign(object, extra));

    test('vehicles, ships and aircraft that were shot', () => {
        expect(kindOf(createObject('Vehicle', 1, 1))).toBe(DeathKind.Vehicle);
        expect(kindOf(createObject('Aircraft', 1, 1))).toBe(DeathKind.Vehicle);
        expect(kindOf(createObject('Vehicle', 1, 1), { deathType: DeathType.Demolish })).toBe(DeathKind.Vehicle);
        expect(kindOf(createObject('Vehicle', 1, 1), { deathType: DeathType.Sink })).toBe(DeathKind.Sinking);
        expect(kindOf(createObject('Aircraft', 1, 1), { rules: { missileSpawn: true } })).toBe(DeathKind.Missile);
    });

    test('nothing that is erased, eaten, run over, alive or carried by something else', () => {
        for (const extra of [
            { deathType: DeathType.Temporal }, { deathType: DeathType.None }, { deathType: DeathType.Crush }, { deathType: undefined, isSpawned: false },
            { isSpawned: false }, { rules: { organic: true } },
        ]) {
            expect(kindOf(createObject('Vehicle', 1, 1), extra)).toBe(DeathKind.None);
        }
        expect(kindOf(createObject('Infantry', 1, 1))).toBe(DeathKind.None);
    });

    test('buildings by their size, walls, trees and bridges', () => {
        expect(kindOf(createHouse(1, 1))).toBe(DeathKind.Building);
        expect(kindOf(createHouse(1, 1), { rules: { wall: true } })).toBe(DeathKind.SmallThing);
        expect(kindOf(createHouse(1, 1), { rules: { isLightpost: true } })).toBe(DeathKind.None);
        expect(kindOf(createHouse(1, 1), { rules: { invisibleInGame: true } })).toBe(DeathKind.None);
        const lamp = { art: { imageName: 'x', foundation: { width: 1, height: 1 } }, rules: { strength: 100 } };
        expect(kindOf(createHouse(1, 1), lamp)).toBe(DeathKind.SmallThing);
        expect(kindOf(createHouse(1, 1), { ...lamp, explodes: true })).toBe(DeathKind.Building);
        expect(kindOf(createObject('Terrain', 1, 1))).toBe(DeathKind.Tree);
        expect(kindOf(createBridge())).toBe(DeathKind.Bridge);
        expect(kindOf(createBridge({ isBridge: () => false }))).toBe(DeathKind.None);
        expect(kindOf(createBridge({ isBridge: () => false, rules: { wall: true } }))).toBe(DeathKind.SmallThing);
    });

    test('a weapon that goes off at the death makes the explosion', () => {
        const truck = createObject('Vehicle', 1, 1, { explodes: true, rules: { deathWeapon: 'Demobomb' } });
        expect(blowsItselfUp(truck)).toBe(true);
        expect(blowsItselfUp({ ...truck, explodes: false })).toBe(false);
        expect(blowsItselfUp({ ...truck, rules: undefined })).toBe(false);
        const plane = (damage: number, bullets = false) => blowsItselfUp(createObject('Aircraft', 1, 1, {
            isCrashing: true, armedTrait: { deathWeapon: { rules: { damage }, warhead: { rules: { bullets } } } },
        }));
        expect([plane(200), plane(200, true), plane(20)]).toEqual([true, false, false]);
        expect(blowsItselfUp(createObject('Aircraft', 1, 1, { isCrashing: true }))).toBe(false);
    });
});

describe('reading the match', () => {
    test('needs nothing but a position', () => {
        const bare = (kind: Parameters<typeof createObject>[0]) => createObject(kind, 5, 6, {
            name: undefined, art: undefined, rules: undefined, owner: undefined, healthTrait: undefined, direction: undefined,
        });
        const vehicle = describeVehicle(bare('Vehicle'));
        expect(vehicle).toMatchObject({ x: 5 * TILE, z: 6 * TILE, direction: 0, vx: 0, vz: 0, size: 1, undercarriage: 'none', hasBlast: true });
        expect(vehicle.look).toBeUndefined();
        expect(describeBuilding(bare('Building'))).toMatchObject({ width: TILE, depth: TILE, levels: 1, fabric: 'concrete', isPowered: false, hasBlast: true });
        expect(describeSmallThing(bare('Overlay')).look).toBeUndefined();
        expect(describeTree(bare('Terrain'), { dirX: 1, dirZ: 0 })).toMatchObject({ x: 5.5 * TILE, dirX: 1, dirZ: 0, kind: 'sign' });
        for (const kind of ['Vehicle', 'Aircraft', 'Building', 'Overlay', 'Terrain'] as const) {
            expect(() => classifyDeath({ ...bare(kind), isBridge: () => false } as MatchObject)).not.toThrow();
        }
    });

    test('finds the middle of things the match keeps at a corner', () => {
        expect(getPlace(createObject('Terrain', 5, 6))).toEqual({ x: 5.5 * TILE, y: 0, z: 6.5 * TILE });
        expect(getPlace(createHouse(5, 6))).toEqual({ x: 5 * TILE, y: 0, z: 6 * TILE });
        expect(describeFootprint(createHouse(5, 6))).toEqual({ x: 4 * TILE, y: 0, z: 5 * TILE, width: 2 * TILE, depth: 2 * TILE, levels: 3 });
        expect(describeBridge(createBridge())).toMatchObject({ x: 11 * TILE, z: 12 * TILE, width: TILE, depth: 3 * TILE, isHigh: true, isAlongX: true });
    });

    test('tells wheels from tracks and does not throw what the match throws', () => {
        const describeUnder = (rules: MatchObject['rules'], extra = {}) => {
            const { undercarriage, hasOwnWheels, build } = describeVehicle(createObject('Vehicle', 1, 1, { rules, ...extra }));
            return [undercarriage, hasOwnWheels, build];
        };
        expect(describeUnder({ speedType: SpeedType.Track })).toEqual(['tracks', false, 'tank']);
        expect(describeUnder({ speedType: SpeedType.Wheel })).toEqual(['wheels', false, 'truck']);
        expect(describeUnder({ speedType: SpeedType.Wheel, strength: 100 })).toEqual(['wheels', false, 'car']);
        expect(describeUnder({ debrisTypes: ['TIRE'] })).toEqual(['wheels', false, 'truck']);
        expect(describeUnder({ debrisTypes: ['TIRE'], maxDebris: 3, speedType: SpeedType.Wheel })).toEqual(['wheels', true, 'truck']);
        expect(describeUnder({ speedType: SpeedType.Hover })).toEqual(['none', false, 'hover']);
        expect(describeUnder({ speedType: SpeedType.Track }, { art: { imageName: 'x', isVoxel: false } })).toEqual(['none', false, 'hover']);
    });

    test('knows the turret, the load and the size of a vehicle', () => {
        const tank = createObject('Vehicle', 1, 1, {
            turretTrait: { facing: 90 }, turretNo: 2, harvesterTrait: { ore: 10, gems: 30 }, rules: { storage: 20, strength: 300 },
            moveTrait: { velocity: { x: 2, y: 0, z: -4 } },
        });
        expect(describeVehicle(tank)).toMatchObject({
            turretDirection: 90, ore: 1, gems: 0.75, size: 1, vx: 60, vz: -120, look: { turretName: 'tanktur2', barrelName: 'tankbarl' },
        });
        expect(getVehicleSize(createObject('Vehicle', 1, 1, { rules: { strength: 5 } }))).toBe(0.6);
        expect(getVehicleSize(createObject('Vehicle', 1, 1, { rules: { strength: 99999 } }))).toBe(2);
    });

    test('knows what walls are made of', () => {
        expect(getFabric(createHouse(1, 1, { rules: { armor: ArmorType.Wood } }))).toBe('wood');
        expect(getFabric(createHouse(1, 1, { rules: { armor: ArmorType.Wood, power: 200 } }))).toBe('concrete');
        expect(getFabric(createHouse(1, 1, { rules: { armor: ArmorType.Wood, techLevel: 1 } }))).toBe('concrete');
        expect(getFabric(createHouse(1, 1, { rules: { armor: ArmorType.Steel } }))).toBe('steel');
        expect(describeSmallThing(createHouse(1, 1, { name: 'GASAND' })).fabric).toBe('sand');
    });

    test('things fall away from the attacker', () => {
        const fence = createObject('Overlay', 5, 5);
        expect(getPush(fence, { obj: createObject('Vehicle', 5.5, 9.5) }, 0)).toEqual({ dirX: 0, dirZ: -1 });
        const { dirX, dirZ } = getPush(fence, undefined, Math.PI / 2);
        expect(dirX).toBeCloseTo(0);
        expect(dirZ).toBeCloseTo(1);
    });

    test('tells trees from poles and signs', () => {
        const kindOf = (name: string) => describeTree(createObject('Terrain', 5, 5, { name }), { dirX: 1, dirZ: 0 }).kind;
        expect(['TREE05', 'TIBTRE01', 'POLE02', 'BOXES01', 'SIGN03'].map(kindOf)).toEqual(['tree', 'tree', 'pole', 'pole', 'sign']);
    });

    test('takes the places of fires from the art file or picks steady ones', () => {
        const house = (offsets: Record<string, string>) => createHouse(5, 5, {
            art: { imageName: 'house', height: 3, foundation: { width: 2, height: 2 }, art: { getString: (key: string) => offsets[key] } },
        });
        expect(readFirePlaces(house({ DamageFireOffset0: '10,-20', DamageFireOffset1: '-5.30', DamageFireOffset2: '1,2', DamageFireOffset3: '9,9' })))
            .toEqual([[10, -20], [-5, 30], [1, 2]]);
        expect(readFirePlaces(house({ DamageFireOffset0: 'none' }))).toEqual([]);
        expect(readFirePlaces(createHouse(5, 5))).toEqual([]);
        const footprint = describeFootprint(createHouse(5, 5));
        expect(pickRoofPlaces('house', footprint)).toEqual(pickRoofPlaces('house', footprint));
        expect(pickRoofPlaces('house', footprint)).toHaveLength(2);
    });
});

describe('events of the match', () => {
    test('blow a tank to pieces of itself', () => {
        const { kill, listen, ctx, run, count, tools } = createWreckScene();
        const blasts = listen<Blast>(ctx.signals.blast);
        const tank = createObject('Vehicle', 12.5, 12.5, { turretTrait: { facing: 10 }, rules: { strength: 300, speedType: SpeedType.Track } });
        kill(tank);
        // The wreck takes the place of the vehicle in the same moment.
        expect(tools.solids.count).toBeGreaterThan(0);
        run(3.5);
        expect(blasts.length).toBeGreaterThan(0);
        // Single shells may burst a little further away.
        expect(blasts.every(({ x, z, power }) => Math.hypot(x - 12.5 * TILE, z - 12.5 * TILE) < (power > 0.3 ? 1 : 1.5) * TILE)).toBe(true);
        expect(Math.max(...blasts.map(({ power }) => power))).toBeGreaterThan(0.3);
        run(8.5);
        expect(count().bodies).toBe(0);
        expect(tools.solids.count).toBeGreaterThan(0);
        expect(tools.fires.count).toBeGreaterThan(0);
    });

    test('let a vehicle in a crater end at the bottom, where it was seen', () => {
        const tank = createObject('Vehicle', 12.5, 12.5);
        const { worldPosition } = tank.position;
        const poseObj = new Object3D();
        const drawn = { getPosition: () => worldPosition, poseObj };
        const { kill, listen, ctx } = createWreckScene({ match: { renderableManager: { getRenderableByGameObject: () => drawn } } });
        ctx.ground.relief = () => -90;
        setHeight(poseObj.position, -90, 6);
        poseObj.position.x += 40;
        poseObj.updateMatrix();
        const blasts = listen<Blast>(ctx.signals.blast);
        kill(tank);
        expect(blasts.length).toBeGreaterThan(0);
        for (const { x, y, z } of blasts) {
            expect(Math.hypot(x - worldPosition.x - 40, z - worldPosition.z)).toBeLessThan(60);
            expect(y).toBeWithin(-91, -10);
        }
    });

    test('leave no trace of what vanished, was carried or belongs to others', () => {
        const { kill, listen, ctx, run, count } = createWreckScene();
        const blasts = listen<Blast>(ctx.signals.blast);
        kill(createObject('Vehicle', 12.5, 12.5, { deathType: DeathType.Temporal }));
        kill(createObject('Vehicle', 12.5, 12.5, { isSpawned: false }));
        kill(createObject('Vehicle', 12.5, 12.5, { rules: { organic: true } }));
        kill(createObject('Infantry', 12.5, 12.5));
        run(1);
        expect(blasts).toEqual([]);
        expect(count()).toEqual({ particles: 0, bodies: 0, decals: 0 });
    });

    test('are neither seen nor heard in the shroud', () => {
        const { kill, listen, ctx, run, count, events, objects } = createWreckScene({ isHidden: () => true });
        const heard = [listen(ctx.signals.blast), listen(ctx.signals.clatter), listen(ctx.signals.splash)];
        const plane = createObject('Aircraft', 12, 12, { isCrashing: true });
        const damaged = createObject('Vehicle', 13, 12, { healthTrait: { health: 20, level: HealthLevel.Red } });
        objects.push(damaged, plane);
        events.dispatch({ type: EventType.ObjectCrashing, gameObject: plane } as any);
        events.dispatch({ type: EventType.InflictDamage, target: damaged, currentHealth: 20, prevHealth: 60 } as any);
        for (const object of [createObject('Vehicle', 12, 12), createHouse(12, 12), createObject('Terrain', 12, 12, { name: 'TREE05' }), createBridge(), plane]) {
            kill(object);
        }
        run(2);
        expect(heard).toEqual([[], [], []]);
        expect(count()).toEqual({ particles: 0, bodies: 0, decals: 0 });
    });

    test('collapse a building, but not one that only leaves the map', () => {
        const { kill, listen, ctx, run, count, tools } = createWreckScene({ tier: EffectsQuality.Low });
        const blasts = listen<Blast>(ctx.signals.blast);
        const house = createHouse(12, 12);
        tools.art.prepareBuilding(house.art, false);
        run(1);
        kill(house);
        expect(blasts).toHaveLength(1);
        expect(blasts[0].kind).toBe('building');
        expect(tools.slabs.count).toBeGreaterThan(5);
        run(5);
        expect(tools.slabs.count).toBe(0);
        expect(count().decals).toBeGreaterThan(8);
        const before = count().decals;
        kill(createHouse(8, 12, { isSpawned: false }));
        expect(count().decals).toBe(before);
    });

    test('find every building in sight ready to fall, even if one bomb takes them all', () => {
        const fall = (tier: QualityTier) => {
            const { kill, run, objects, tools } = createWreckScene({ tier, match: { imageFinder: { tryFind: () => createImageFile(60, 50) } } });
            const houses = Array.from({ length: 6 }, (_, i) => createHouse(9 + (i % 3) * 3, 10 + Math.floor(i / 3) * 4, {
                art: { imageName: 'house' + i, height: 2, foundation: { width: 1, height: 2 } },
            }));
            objects.push(...houses);
            run(3);
            // Whatever is not ready by now is not cut any more.
            tools.art.typesPerSecond = 0;
            run(0.1);
            houses.forEach(kill);
            return { slabs: tools.slabs.count, solids: tools.solids.count };
        };
        const { slabs, solids } = fall(EffectsQuality.High);
        expect(slabs).toBe(0);
        expect(solids).toBeGreaterThanOrEqual(6);
        expect(fall(EffectsQuality.Low)).toEqual({ slabs: 0, solids: 0 });
    });

    test('leave the explosion to the weapon of the dying unit', () => {
        const { kill, listen, ctx, count } = createWreckScene();
        const blasts = listen<Blast>(ctx.signals.blast);
        kill(createObject('Vehicle', 12.5, 12.5, { explodes: true, rules: { strength: 300, deathWeapon: 'Demobomb' } }));
        expect(blasts).toEqual([]);
        expect(count().bodies).toBeGreaterThan(3);
    });

    test('sink a ship with splashes instead of a burning hull', () => {
        const { kill, listen, ctx, run, tools } = createWreckScene({ spec: () => ({ terrainType: TerrainType.Water }) });
        const splashes = listen(ctx.signals.splash);
        kill(createObject('Vehicle', 12, 12, { rules: { strength: 600 } }));
        run(5);
        expect(splashes.length).toBeGreaterThan(2);
        expect(tools.turrets.count + tools.wheels.count).toBe(0);
        const blasts = listen<Blast>(ctx.signals.blast);
        kill(createObject('Vehicle', 12, 12, { deathType: DeathType.Sink }));
        expect(blasts).toEqual([]);
    });

    test('show damage only while it lasts', () => {
        const { objects, run, count } = createWreckScene();
        const tank = createObject('Vehicle', 12, 12);
        const house = createHouse(14, 12);
        objects.push(tank, house);
        run(1);
        expect(count().particles).toBe(0);
        tank.healthTrait = { health: 20, level: HealthLevel.Red };
        house.healthTrait = { health: 40, level: HealthLevel.Yellow };
        run(2);
        expect(count().particles).toBeGreaterThan(4);
        tank.healthTrait = house.healthTrait = { health: 90, level: HealthLevel.Green };
        run(6);
        expect(count().particles).toBe(0);
    });

    test('tear plates off when a hit crosses a stage of damage', () => {
        const { events, count, ctx, objects, run } = createWreckScene();
        const hit = (target: MatchObject, prevHealth: number, currentHealth: number) =>
            events.dispatch({ type: EventType.InflictDamage, target, currentHealth, prevHealth } as any);
        (ctx as { amount: typeof ctx.amount }).amount = Math.ceil;
        const tank = createObject('Vehicle', 12, 12);
        const house = createHouse(12, 14);
        const submarine = createObject('Vehicle', 10, 12, { submergibleTrait: { isSubmerged: () => true } });
        objects.push(tank, house, submarine);
        run(0.5);
        hit(tank, 90, 60);
        hit(tank, 45, 30);
        hit(tank, 20, 0);
        hit(submarine, 60, 20);
        expect(count().bodies).toBe(0);
        hit(tank, 60, 45);
        expect(count().bodies).toBe(2);
        hit(tank, 30, 20);
        expect(count().bodies).toBe(5);
        hit(house, 60, 20);
        expect(count().bodies).toBe(11);
    });

    test('from other versions of the files do not end anything', () => {
        const { kill, run, events, objects } = createWreckScene();
        const bare = { art: undefined, rules: undefined, owner: undefined, healthTrait: undefined, name: undefined, direction: undefined };
        const things = (['Vehicle', 'Aircraft', 'Building', 'Terrain'] as const).map((kind) => createObject(kind, 12, 12, bare));
        objects.push(...things);
        for (const target of [...things, createBridge({ art: undefined, owner: undefined, overlayId: -1 })]) {
            events.dispatch({ type: EventType.ObjectCrashing, gameObject: target } as any);
            events.dispatch({ type: EventType.InflictDamage, target, currentHealth: 20, prevHealth: 80 } as any);
            run(0.1);
            kill(target);
            run(1);
        }
    });

    test('are heard no more after the end of the match', () => {
        const { system, kill, count, events } = createWreckScene();
        system.dispose();
        kill(createObject('Vehicle', 12, 12));
        expect(count()).toEqual({ particles: 0, bodies: 0, decals: 0 });
        expect((events as any).listeners?.size ?? 0).toBe(0);
    });
});

describe('pieces that the match throws itself', () => {
    const NAMES = ['TIRE', 'GASTANK', 'PIECE', 'DARMOUR', 'DSKIRT', 'DENGINE', 'DPLATE', 'DHATCH', 'PC_SHEET', 'PC_SHEET_RIBBED', 'PC_LADDER', 'PC_GEAR', 'PC_WINDOW'];
    const start = (name: string) => {
        const place = new Vector3(8 * TILE, 260, 8 * TILE);
        const drawn = { poseObj: new Object3D(), getPosition: () => place, isReplaced: false, setReplaced: (isReplaced: boolean) => { drawn.isReplaced = isReplaced; } };
        const debris = { name, isSpawned: true, isDestroyed: false, isDebris: () => true, position: { worldPosition: place } };
        const scene = createWreckScene({ match: { renderableManager: { getRenderableByGameObject: (object: unknown) => (object === debris ? drawn : undefined) } } });
        const source = new FakeModels(Object.fromEntries(NAMES.map((id) => [id, createModel(id, boxCorners({ half: [16, 3, 10] }))])));
        /** The match moves it like this for a while. */
        const fly = (seconds: number, speed: Vector3) => {
            for (let i = 0; i < Math.round(seconds * 60); i++) {
                place.addScaledVector(speed, 1 / 60);
                scene.run(1 / 60);
            }
        };
        const end = (isDestroyed = true) => {
            Object.assign(debris, { isSpawned: false, isDestroyed });
            scene.run(1 / 60);
        };
        return { ...scene, source, drawn, debris, place, fly, end, show: () => { scene.ctx.models.source = source; scene.run(1 / 60); } };
    };
    test('are models on the same way, and stay lying where the match takes them away', () => {
        const { ctx, source, drawn, debris, place, spawn, fly, end, show, run } = start('DBRIS4LG');
        show();
        spawn(debris);
        fly(0.1, new Vector3(120, 60, 0));
        const [figure] = source.figures, before = figure.turn.clone();
        expect(source.figures.size).toBe(1);
        expect(drawn.isReplaced).toBe(true);
        expect(figure.place.distanceTo(place)).toBeLessThan(1);
        fly(0.25, new Vector3(120, -300, 0));
        expect(figure.turn.angleTo(before)).toBeGreaterThan(0.05);
        end();
        const bodies = ctx.bodies as any;
        expect(ctx.bodies.count).toBe(1);
        expect(bodies.vx[0]).toBeCloseTo(120, -1);
        expect(bodies.vy[0]).toBeLessThan(-250);
        run(8);
        expect([...source.figures]).toEqual([figure]);
        expect(figure.place.y).toBeLessThan(12);
        expect(figure.place.x).toBeGreaterThan(place.x);
    });
    test('are what their names say', () => {
        for (const [name, model, size] of [
            ['TIRE', 'TIRE', 1], ['GASTANK', 'GASTANK', 1], ['DBRIS5LG', 'PC_GEAR', 1], ['DBRIS5SM', 'PC_GEAR', 0.55], ['DBRS10SM', 'PC_WINDOW', 0.55],
            ['DBRI-WM1', 'PC_LADDER', 1], ['SOMETHING', undefined, 1],
        ] as const) {
            const { source, debris, spawn, fly, show } = start(name);
            show();
            spawn(debris);
            fly(0.05, new Vector3());
            const [figure] = source.figures;
            expect(figure.scale).toBe(size);
            if (model) {
                expect(figure.model.name).toBe(model);
            }
        }
    });
    test('are the pictures of the game in the classic view, also after a change', () => {
        const { ctx, source, drawn, debris, spawn, fly, end, show } = start('PIECE');
        spawn(debris);
        fly(0.1, new Vector3(100, 0, 0));
        expect(drawn.isReplaced).toBe(false);
        show();
        fly(0.1, new Vector3(100, 0, 0));
        expect([source.figures.size, drawn.isReplaced]).toEqual([1, true]);
        ctx.models.source = undefined;
        fly(0.1, new Vector3(100, 0, 0));
        expect(drawn.isReplaced).toBe(false);
        end();
        expect(ctx.bodies.count).toBe(0);
    });
    test('leave nothing behind when they fly off the map', () => {
        const { ctx, source, debris, spawn, fly, end, show } = start('PIECE');
        show();
        spawn(debris);
        fly(0.1, new Vector3(100, 0, 0));
        end(false);
        expect([source.figures.size, ctx.bodies.count]).toEqual([0, 0]);
    });
});

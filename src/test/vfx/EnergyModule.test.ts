import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { NEARER_PER_DEPTH, PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { EnergyModule } from '@/engine/vfx/energy/EnergyModule';
import { screenUp } from '@/engine/vfx/energy/ScreenLine';
import { setHeight } from '@/engine/vfx/motion/Motion';
import { Coords } from '@/game/Coords';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { BuildStatus } from '@/game/gameobject/Building';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { ShroudType } from '@/game/map/MapShroud';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { WeaponType } from '@/game/WeaponType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

const SIZE = 24;
const CENTER = (SIZE / 2) * 256;
type Kind = 'Infantry' | 'Vehicle' | 'Aircraft' | 'Building' | 'Projectile';
let nextId = 1;

/** A thing of the match with everything an effect may ask for. */
function createObject(kind: Kind, extra: Record<string, any> = {}): any {
    const is = Object.fromEntries((['Infantry', 'Vehicle', 'Aircraft', 'Building', 'Projectile'] as Kind[]).map((other) => [`is${other}`, () => other === kind]));
    return {
        ...is, id: nextId++, name: kind, isSpawned: true, isTechno: () => kind !== 'Projectile', rules: { strength: 300 },
        art: { height: 4, fireUp: 28, primaryFireFlh: { forward: 50, lateral: 0, vertical: 300 }, primaryFirePixelOffset: [] },
        position: { worldPosition: new THREE.Vector3(CENTER, 0, CENTER) }, getFoundation: () => ({ width: 1, height: 1 }), ...extra,
    };
}
function createWeapon(look: object, warhead: object = {}): any {
    return { rules: look, type: WeaponType.Primary, warhead: { rules: warhead } };
}
/** One object fires at another one that stands five tiles away. */
function createShot(fromWeapon: any, fromObject: any = createObject('Vehicle'), obj: any = createObject('Vehicle')): any {
    if (obj) {
        obj.position.worldPosition.x += 5 * 256;
    }
    return createObject('Projectile', {
        fromWeapon, fromObject, fromPlayer: 'me', baseDamageMultiplier: 1, art: { imageName: 'X', useTheaterExtension: false },
        target: { obj, getWorldCoords: () => new THREE.Vector3(CENTER + 5 * 256, 0, CENTER) },
    });
}
const SHOTS: Record<string, () => any> = {
    electric: () => createShot(createWeapon({ isElectricBolt: true })),
    laser: () => createShot(createWeapon({ isLaser: true, isHouseColor: true })),
    radiation: () => createShot(createWeapon({ isRadBeam: true })),
    chrono: () => createShot(createWeapon({ isRadBeam: true }, { temporal: true })),
    sonic: () => createShot(createWeapon({ isSonic: true })),
    weld: () => createShot(createWeapon({ useSparkParticles: true })),
    'at the ground': () => createShot(createWeapon({ isElectricBolt: true }), undefined, null),
    'of a splinter': () => ({ ...createShot(createWeapon({ isElectricBolt: true })), fromObject: undefined }),
    launch: () => createShot(createWeapon({}, { nukeMaker: true }), createObject('Building')),
};

interface Options {
    objects?: any[];
    isHidden?: boolean;
    terrain?: TerrainType;
    renderableManager?: object;
}
function createMatch({ objects = [], isHidden = false, terrain = TerrainType.Clear, renderableManager }: Options = {}) {
    const { map, place } = createMap(SIZE, () => ({ terrainType: terrain }));
    const scene = createScene();
    scene.camera.position.set(CENTER, 0, CENTER);
    const speed = { value: 2 };
    const events = new GameEventBus();
    const spawned = new EventDispatcher<any, any>();
    const radiation = new EventDispatcher<any, any>();
    const levels = new Map<any, number>();
    const system = new VfxSystem({
        map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const meshes = system.get3DObject().children.length;
    const energy = new EnergyModule();
    system.add(energy);
    system.connect({
        localPlayer: { isObserver: false }, renderableManager,
        palettes: new Map([['palette.pal', { getColorAsHex: () => 0x80c0ff }]]),
        imageFinder: { tryFind: () => undefined },
        game: {
            events, map,
            rules: { general: { prism: { type: 'ATESLA' }, lightningStorm: { duration: 180 }, flightLevel: 1500, chronoDelay: 60 }, radiation: { radLevelMax: 500 } },
            getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: spawned }),
            mapRadiationTrait: { onChange: radiation, getRadLevel: (tile: any) => levels.get(tile) },
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => isHidden ? ShroudType.Unexplored : ShroudType.Explored }) },
        },
    } as unknown as MatchView);
    let time = 1000;
    /** Plays at 60 frames per second and returns the highest numbers of acts, strokes and particles. */
    const run = (seconds: number) => {
        const most = { acts: 0, strokes: 0, particles: 0 };
        for (let frame = 0; frame < seconds * 60; frame++) {
            system.update(time += 1000 / 60);
            const { stage } = energy;
            most.acts = Math.max(most.acts, stage.size);
            most.strokes = Math.max(most.strokes, stage.front.count + stage.floor.count);
            most.particles = Math.max(most.particles, system.ctx.particles.count);
        }
        return most;
    };
    run(0.1);
    return {
        system, energy, map, place, speed, events, spawned, radiation, levels, meshes, run,
        spawn: (object: any) => spawned.dispatch(undefined, object),
        send: (type: EventType, data: object) => events.dispatch({ type, ...data }),
    };
}
type Match = ReturnType<typeof createMatch>;
const tile = { rx: SIZE / 2, ry: SIZE / 2 };

/** Everything besides shots that the module shows once. */
const HAPPENINGS: Record<string, (match: Match) => void> = {
    'iron curtain': ({ send }) => send(EventType.SuperWeaponActivate, { target: SuperWeaponType.IronCurtain, atTile: tile }),
    chronosphere: ({ send }) => send(EventType.SuperWeaponActivate, { target: SuperWeaponType.ChronoSphere, atTile: tile, atTile2: { rx: 8, ry: 9 } }),
    'bolt of a storm': ({ send }) => send(EventType.WarheadDetonate, { position: new THREE.Vector3(CENTER, 0, CENTER), isLightningStrike: true }),
    'jump through time': ({ send }) => send(EventType.ObjectTeleport, { target: createObject('Vehicle'), isChronoshift: true, prevTile: { rx: 8, ry: 9 } }),
    'the end of a unit that is taken out of time': ({ send }) => send(EventType.ObjectDestroy, { target: createObject('Vehicle', { deathType: DeathType.Temporal }) }),
    cloaking: ({ send }) => send(EventType.ObjectCloakChange, { target: createObject('Vehicle', { cloakableTrait: { isCloaked: () => true } }) }),
    'mirage tank': ({ send }) => send(EventType.ObjectDisguiseChange, { target: createObject('Vehicle', { disguiseTrait: { isDisguised: () => true } }) }),
    'terror drone': ({ send }) => {
        const drone = createObject('Vehicle');
        send(EventType.InflictDamage, { target: createObject('Vehicle', { parasiteableTrait: { getParasite: () => drone } }), attacker: { obj: drone } });
    },
    parachute: ({ spawn }) => spawn(createObject('Infantry', { stance: StanceType.Paradrop })),
};
for (const [name, create] of Object.entries(SHOTS)) {
    HAPPENINGS[`shot ${name}`] = ({ spawn }) => spawn(create());
}

describe('events of a match', () => {
    for (const [name, happen] of Object.entries(HAPPENINGS)) {
        test(`${name}: shows something that ends by itself, and nothing in the shroud`, () => {
            const match = createMatch();
            happen(match);
            const most = match.run(1);
            expect(most.acts + most.strokes + most.particles).toBeGreaterThan(0);
            // A missile or wave that is gone ends what follows it.
            const hidden = createMatch({ isHidden: true });
            happen(hidden);
            expect(hidden.run(1)).toEqual({ acts: 0, strokes: 0, particles: 0 });
            expect(errors).not.toHaveBeenCalled();
            match.system.dispose();
            hidden.system.dispose();
        });
    }

    test('everything ends when the things it belongs to are gone', () => {
        const match = createMatch();
        const objects: any[] = [];
        const { spawn } = match;
        for (const create of Object.values(SHOTS)) {
            const shot = create();
            objects.push(shot);
            spawn(shot);
        }
        match.run(0.2);
        objects.forEach((object) => object.isSpawned = false);
        match.run(12);
        expect(match.energy.stage.size).toBe(0);
        expect(match.system.ctx.particles.count).toBe(0);
        expect(errors).not.toHaveBeenCalled();
    });

    test('a weather storm gathers, rages and falls apart', () => {
        const match = createMatch();
        const { superWeapons } = match.energy;
        /** Every flash lights up the dark for a moment, so one frame says nothing. */
        const isDark = () => Array.from({ length: 12 }, () => {
            match.run(1 / 60);
            return superWeapons['shade'].mesh.visible;
        }).includes(true);
        expect(isDark()).toBe(false);
        match.send(EventType.LightningStormManifest, { target: tile });
        match.run(3);
        expect(isDark()).toBe(true);
        expect(superWeapons['storms']).toHaveLength(1);
        match.run(12);
        expect(isDark()).toBe(false);
        expect(superWeapons['storms']).toHaveLength(0);
    });

    test('bolts of a storm come out of a cloud that is above their target on the screen', () => {
        const match = createMatch();
        match.send(EventType.LightningStormManifest, { target: tile });
        match.run(2);
        const [storm] = match.energy.superWeapons['storms'];
        for (const [aside, along] of [[0, 0], [5, 0], [0, -5], [-4, 4], [-3, -3]]) {
            const target = { x: CENTER + aside * 256, y: 0, z: CENTER + along * 256 };
            const { x, y, z } = storm.discharge(target)!;
            expect(screenUp(x - target.x, y - target.y, z - target.z)).toBeGreaterThan(40);
            expect(storm['clouds'].some((cloud) => cloud.x === x && cloud.z === z)).toBe(true);
        }
    });

    test('the iron curtain comes down from above', () => {
        const match = createMatch();
        const { stage } = match.energy;
        const getLowest = () => {
            const { count, ends } = stage.front as any;
            return Math.min(...Array.from({ length: count }, (_, i) => ends[i * 8 + 1])) / PIXEL_RISE;
        };
        match.send(EventType.SuperWeaponActivate, { target: SuperWeaponType.IronCurtain, atTile: tile });
        match.run(0.05);
        expect(stage.front.count).toBeGreaterThan(5);
        expect(getLowest()).toBeGreaterThan(60);
        match.run(0.65);
        expect(getLowest()).toBeLessThan(5);
    });

    test('a spy is not given away and a mirage tank shimmers once', () => {
        const match = createMatch();
        match.send(EventType.ObjectDisguiseChange, { target: createObject('Infantry', { disguiseTrait: { isDisguised: () => true } }) });
        expect(match.energy.stage.size).toBe(0);
        const target = createObject('Vehicle', { disguiseTrait: { isDisguised: () => true } });
        for (let i = 0; i < 5; i++) {
            match.send(EventType.ObjectDisguiseChange, { target });
        }
        expect(match.energy.stage.size).toBe(1);
    });

    test('usual deaths belong to somebody else', () => {
        const match = createMatch();
        for (const deathType of [DeathType.Normal, DeathType.Sink, undefined]) {
            match.send(EventType.ObjectDestroy, { target: createObject('Vehicle', { deathType }) });
        }
        expect(match.energy.stage.size).toBe(0);
    });

    test('nothing follows a unit that has just hidden itself', () => {
        const match = createMatch();
        let isRead = false;
        const target = createObject('Vehicle', { cloakableTrait: { isCloaked: () => true } });
        match.send(EventType.ObjectCloakChange, { target });
        const { position } = target;
        Object.defineProperty(target, 'position', { get: () => { isRead = true; return position; } });
        match.run(0.3);
        expect(match.energy.stage.size).toBe(1);
        expect(isRead).toBe(false);
        // Dives and surfaces belong to the water.
        match.send(EventType.ObjectCloakChange, { target: createObject('Vehicle', { submergibleTrait: {}, cloakableTrait: { isCloaked: () => true } }) });
        expect(match.energy.stage.size).toBe(1);
    });
});

describe('the ground below a bolt', () => {
    interface Ground {
        terrain?: TerrainType;
        relief?: number;
        water?: number;
        /** Height of the deck of a bridge everywhere, in levels. */
        deck?: number;
    }
    /** Lets a bolt hit the bare ground. */
    const strike = ({ terrain, relief = 0, water = 0, deck }: Ground) => {
        const match = createMatch({ terrain });
        const { ground, terrain: surface, particles } = match.system.ctx;
        /** Heights at which steam leaves the ground. */
        const steam: number[] = [];
        const spawn = particles.spawn.bind(particles);
        particles.spawn = (type, x, y, ...rest) => {
            if (type === match.energy.stage.kinds.vapor) {
                steam.push(y);
            }
            return spawn(type, x, y, ...rest);
        };
        let soot = 0;
        ground.relief = () => relief;
        ground.pool = () => water;
        surface.install({
            dig: () => { }, scorch: () => soot++, spill: () => { }, press: () => { }, wipeBlood: () => { }, reliefAt: () => relief, waterAt: () => water, iceAt: () => 0, mudAt: () => 0, snowAt: () => 0, bloodAt: () => 0,
        });
        const shot = SHOTS['at the ground']();
        if (deck) {
            const bridge = { isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true, tileElevation: deck, rules: {}, art: { height: 0 } };
            match.place(bridge, match.map.tiles.getAll().map(({ rx, ry }) => [rx, ry]), true);
            shot.target.getWorldCoords = () => new THREE.Vector3(CENTER, Coords.tileHeightToWorld(deck), CENTER);
        }
        match.spawn(shot);
        match.run(0.15);
        const { count, ends, looks } = match.energy.stage.floor as any;
        const arcs = Array.from({ length: count }, (_, i) => ({ from: ends[i * 8 + 1], to: ends[i * 8 + 5], nearer: looks[i * 8 + 6] }));
        return { match, steam, soot, arcs };
    };

    test('is burnt when it is dry, conducts when it is wet, and water keeps no soot', () => {
        expect(strike({})).toMatchObject({ steam: [], soot: 1, arcs: [] });
        const puddle = strike({ water: 3 });
        expect(puddle.soot).toBe(1);
        expect(puddle.arcs.length).toBeGreaterThan(0);
        for (const deep of [{ water: 30, relief: -60 }, { terrain: TerrainType.Water }]) {
            const { soot, arcs } = strike(deep);
            expect(soot).toBe(0);
            expect(arcs.length).toBeGreaterThan(0);
        }
    });

    test('goes on steaming for a moment, from the surface of the water', () => {
        const { match, steam } = strike({ relief: -60, water: 30 });
        const atOnce = steam.length;
        expect(atOnce).toBeGreaterThan(0);
        match.run(1);
        expect(steam.length).toBeGreaterThan(atOnce);
        expect(new Set(steam)).toEqual(new Set([-30]));
        const all = steam.length;
        match.run(1);
        expect(steam.length).toBe(all);
    });

    test('lets the arcs run on the water in a crater, in front of the picture of the flat map', () => {
        const { arcs } = strike({ relief: -60, water: 30 });
        for (const { from, to, nearer } of arcs) {
            expect([from, to]).toEqual([-30, -30]);
            expect(nearer).toBeGreaterThanOrEqual(Math.floor(4 + 30 * NEARER_PER_DEPTH));
        }
        expect(strike({ water: 3 }).arcs[0].nearer).toBe(4);
    });

    test('is the one in the crater below the target, although that is drawn nearer to the viewer instead of lower', () => {
        const poseObj = new THREE.Object3D();
        setHeight(poseObj.position, -90, 0);
        poseObj.updateMatrix();
        const renderableManager = { getRenderableByGameObject: (object: any) => ({ getPosition: () => object.position.worldPosition, poseObj }) };
        const target = createObject('Infantry', { isUnit: () => true });
        const { energy, spawn, system: { ctx } } = createMatch({ renderableManager });
        ctx.ground.relief = (x) => (x > CENTER + 600 ? -90 : 0);
        const electric = spyOn(energy.shots, 'electric');
        spawn(createShot(createWeapon({ isElectricBolt: true }), undefined, target));
        const { source, target: end, hit } = electric.mock.calls[0][0];
        const { x, z } = target.position.worldPosition;
        expect(end.x).toBeCloseTo(x, 1);
        expect(end.y).toBeWithin(-90, 0);
        expect(end.z).toBeCloseTo(z, 1);
        // The arcs run over the picture of the target, and the bolt leaves the drawn muzzle.
        expect(hit!.anchor()).toMatchObject({ x: x + poseObj.position.x, y: 0, z: z + poseObj.position.z });
        expect(source.z).toBeGreaterThan(CENTER + 100);
    });

    test('is the bottom of a crater, and a splinter comes from the bottom of the one where the beam has hit', () => {
        const locateGround = ({ x, y, z }: THREE.Vector3Like) => ({ x: x + 40, y, z: z + 40 });
        const { energy, spawn, system: { ctx } } = createMatch({ renderableManager: { locateGround } });
        ctx.ground.relief = () => -90;
        const electric = spyOn(energy.shots, 'electric');
        spawn({ ...SHOTS['at the ground'](), fromObject: undefined });
        const [{ source, target }] = electric.mock.calls[0];
        expect(target).toEqual({ x: CENTER + 5 * 256, y: -90, z: CENTER });
        expect(source).toMatchObject({ x: CENTER + 40, z: CENTER + 40 });
    });

    test('is the deck of a bridge and not the river below it', () => {
        expect(strike({ terrain: TerrainType.Water, deck: 4 })).toMatchObject({ steam: [], soot: 1, arcs: [] });
    });
});

describe('towers and units', () => {
    const createTower = (look: object, extra: object = {}) => createObject('Building', {
        primaryWeapon: createWeapon(look), attackTrait: { attackState: AttackState.FireUp }, ...extra,
    });

    test('towers gather energy before they fire', () => {
        for (const look of [{ isElectricBolt: true }, { isLaser: true }]) {
            const tower = createTower(look);
            const match = createMatch({ objects: [tower] });
            expect(match.run(0.9).strokes).toBeGreaterThan(5);
            tower.attackTrait.attackState = AttackState.JustFired;
            match.run(1.2);
            expect(match.run(0.5).strokes).toBe(0);
        }
        expect(errors).not.toHaveBeenCalled();
    });

    test('towers without energy weapons and hidden towers show nothing', () => {
        const gun = createMatch({ objects: [createTower({}), createObject('Building')] });
        const hidden = createMatch({ objects: [createTower({ isElectricBolt: true })], isHidden: true });
        expect(gun.run(1).strokes).toBe(0);
        expect(hidden.run(1).strokes).toBe(0);
    });

    test('protected and erased units are marked, but only as many as the device can bear', () => {
        const isActive = () => true;
        const count = (length: number, extra: object) => createMatch({ objects: Array.from({ length }, () => createObject('Vehicle', extra)) }).run(0.5).strokes;
        expect(count(1, { invulnerableTrait: { isActive } })).toBeGreaterThan(0);
        expect(count(1, { warpedOutTrait: { isActive }, temporalTrait: {} })).toBeGreaterThan(0);
        expect(count(300, { invulnerableTrait: { isActive } })).toBeLessThanOrEqual(3300);
    });

    test('a gap generator works only when it is finished and has power', () => {
        const countRings = (isPoweredOn: boolean, buildStatus: BuildStatus) => createMatch({
            objects: [createObject('Building', { gapGeneratorTrait: {}, poweredTrait: { isPoweredOn: () => isPoweredOn }, buildStatus })],
        }).run(3).acts;
        expect(countRings(true, BuildStatus.Ready)).toBeGreaterThan(0);
        expect(countRings(false, BuildStatus.Ready)).toBe(0);
        expect(countRings(true, BuildStatus.BuildUp)).toBe(0);
    });
});

describe('limits', () => {
    test('a big battle never exceeds the buffers', () => {
        const match = createMatch();
        for (let i = 0; i < 300; i++) {
            Object.values(HAPPENINGS).forEach((happen) => happen(match));
        }
        const most = match.run(1);
        expect(most.acts).toBeLessThanOrEqual(64);
        expect(most.strokes).toBeLessThanOrEqual(3300);
        for (let i = 0; i < 10; i++) {
            match.send(EventType.LightningStormManifest, { target: tile });
        }
        match.run(0.2);
        expect(match.energy.superWeapons['storms'].length).toBeLessThanOrEqual(3);
        expect(errors).not.toHaveBeenCalled();
    });

    test('radiation follows the levels of the match and keeps a fixed number of tiles', () => {
        const match = createMatch();
        const tiles = match.map.tiles.getAll();
        tiles.forEach((place) => match.levels.set(place, 400));
        match.radiation.dispatch(undefined, new Set(tiles));
        expect(match.energy.radiation.size).toBe(512);
        expect(match.run(2).particles).toBeGreaterThan(3);
        tiles.forEach((place) => match.levels.delete(place));
        match.radiation.dispatch(undefined, new Set(tiles));
        expect(match.energy.radiation.size).toBe(0);
        match.run(4);
        expect(match.system.ctx.particles.count).toBe(0);
    });
});

describe('a match that goes on', () => {
    test('nothing moves while it is paused', () => {
        const match = createMatch();
        match.speed.value = Number.EPSILON;
        match.spawn(SHOTS.electric());
        match.run(0.1);
        const { ticks, beat, size } = match.energy.stage;
        match.run(2);
        expect(match.energy.stage).toMatchObject({ ticks, beat, size });
        match.speed.value = 2;
        match.run(3);
        expect(match.energy.stage.size).toBe(0);
    });

    test('incomplete things from maps and mods do not switch the effects off', () => {
        const match = createMatch();
        const { spawn, send } = match;
        const place = { worldPosition: new THREE.Vector3(CENTER, 0, CENTER) };
        spawn({});
        spawn({ isProjectile: () => true, position: place, art: {} });
        spawn({ isProjectile: () => true, position: place, art: {}, fromWeapon: {}, target: undefined });
        spawn({ ...createShot(createWeapon({ isLaser: true })), fromWeapon: { rules: { isLaser: true } }, fromPlayer: undefined });
        spawn({ ...createShot(createWeapon({ isElectricBolt: true }), createObject('Building', { art: {} })), baseDamageMultiplier: undefined });
        send(EventType.SuperWeaponActivate, { target: SuperWeaponType.ChronoSphere, atTile: tile });
        send(EventType.SuperWeaponActivate, { target: SuperWeaponType.MultiMissile, atTile: undefined });
        send(EventType.WarheadDetonate, { position: place.worldPosition });
        send(EventType.ObjectTeleport, { target: undefined, isChronoshift: true, prevTile: undefined });
        send(EventType.InflictDamage, { target: createObject('Building'), attacker: undefined });
        send(EventType.InflictDamage, { target: createObject('Building'), attacker: { obj: createObject('Vehicle') } });
        match.run(1);
        expect(errors).not.toHaveBeenCalled();
        spawn(SHOTS.electric());
        expect(match.energy.stage.size).toBeGreaterThan(0);
    });

    test('only looks at the match and never changes it', () => {
        const calls = new Set<string>();
        const known = new WeakMap<object, any>();
        const watch = (thing: any): any => {
            if ((typeof thing !== 'object' && typeof thing !== 'function') || thing === null) {
                return thing;
            }
            if (!known.has(thing)) {
                known.set(thing, new Proxy(thing, {
                    get: (target, key) => {
                        const value = Reflect.get(target, key, target);
                        return typeof value !== 'function' ? watch(value) : (...args: unknown[]) => {
                            calls.add(String(key));
                            return watch(value.apply(target, args));
                        };
                    },
                    set: (_, key) => { throw new Error(`"${String(key)}" was changed`); },
                    deleteProperty: (_, key) => { throw new Error(`"${String(key)}" was deleted`); },
                }));
            }
            return known.get(thing);
        };
        const objects = [
            createObject('Building', { primaryWeapon: createWeapon({ isElectricBolt: true }), attackTrait: { attackState: AttackState.FireUp } }),
            createObject('Vehicle', { invulnerableTrait: { isActive: () => true } }),
            createObject('Infantry', { warpedOutTrait: { isActive: () => true }, healthTrait: { maxHitPoints: 100 }, temporalTrait: { eraseTicks: 30 } }),
        ].map(watch);
        const match = createMatch({ objects });
        const spawn = (object: any) => match.spawn(watch(object));
        const send = (type: EventType, data: object) => match.events.dispatch({ type, ...watch(data) });
        Object.values(HAPPENINGS).forEach((happen) => happen({ ...match, spawn, send }));
        match.run(2);
        expect(errors.mock.calls).toEqual([]);
        expect([...calls].filter((name) => !/^(is|get)[A-Z]/.test(name))).toEqual([]);
    });

    test('leaves nothing behind when it is closed', () => {
        const match = createMatch();
        Object.values(HAPPENINGS).forEach((happen) => happen(match));
        match.send(EventType.LightningStormManifest, { target: tile });
        match.run(0.5);
        const { stage } = match.energy;
        match.system.dispose();
        expect(match.system.get3DObject().children.length).toBeLessThanOrEqual(match.meshes);
        expect(match.spawned['listeners'].size).toBe(0);
        expect(match.radiation['listeners'].size).toBe(0);
        Object.values(HAPPENINGS).forEach((happen) => happen(match));
        expect(stage.size).toBe(0);
        expect(errors).not.toHaveBeenCalled();
    });
});

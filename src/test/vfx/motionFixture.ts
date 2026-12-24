import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { PIXEL_IN_WORLD, PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { MotionModule } from '@/engine/vfx/motion/MotionModule';
import { GameEventBus } from '@/game/GameEventBus';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { NotifySpawn } from '@/game/gameobject/trait/interface/NotifySpawn';
import { TilterTrait } from '@/game/gameobject/trait/TilterTrait';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { ShroudType } from '@/game/map/MapShroud';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';

const TILE = 256;
const SIZE = 24;

/** The same object, but every attempt to write to it or to a part of it throws. */
function readOnly<T extends object>(target: T): T {
    return new Proxy(target, {
        get: (object, key) => {
            const value = Reflect.get(object, key);
            return value !== null && typeof value === 'object' ? readOnly(value) : value;
        },
        set: (_, key) => { throw new Error(`wrote ${String(key)} of a match object`); },
    });
}
const createNode = () => {
    const node = new THREE.Object3D();
    node.matrixAutoUpdate = false;
    return node;
};
export type TestUnit = ReturnType<typeof createUnit>;

let lastId = 0;
/** Middle of a tile. */
export function placeAt(rx: number, ry: number, y = 0) {
    return { x: (rx + 0.5) * TILE, y, z: (ry + 0.5) * TILE };
}
function createUnit(kind: 'vehicle' | 'infantry' | 'aircraft' | 'building', { rules = {}, ...options }: Record<string, any> = {}, rx = 12, ry = 12) {
    const flashes: number[] = [];
    const raw: any = {
        id: ++lastId, name: kind, isSpawned: true, direction: 0, zone: ZoneType.Ground, onBridge: false,
        position: { worldPosition: placeAt(rx, ry) }, moveTrait: { velocity: { x: 0, y: 0, z: 0 } }, art: { isVoxel: true },
        isTechno: () => true, isBuilding: () => kind === 'building', isInfantry: () => kind === 'infantry',
        isAircraft: () => kind === 'aircraft', isVehicle: () => kind === 'vehicle', isDebris: () => false,
        rules: { strength: 400, weight: 3.5, speedType: SpeedType.Track, locomotor: LocomotorType.Vehicle, ...rules },
        ...options,
    };
    const drawn: any = {
        poseObj: createNode(), tiltObj: createNode(), flashes, flash: (amount: number) => flashes.push(amount),
        getPosition: () => raw.position.worldPosition,
        bodyVxlBuilder: { getLocalBoundingBox: () => ({ min: { x: -55, y: -100, z: 0 }, max: { x: 55, y: 100, z: 70 } }) },
        /** Pixels of its picture below the water. */
        hidden: 0,
        shpRenderable: { setWaterline: (height: number) => { drawn.hidden = height / PIXEL_IN_WORLD; } },
    };
    /** `raw` is for the test, `unit` is what the effects get to see. */
    return { raw, unit: readOnly(raw), drawn };
}
export function createTank(options: Record<string, any> = {}, rx?: number, ry?: number) {
    const tank = createUnit('vehicle', { turretTrait: { facing: 0 }, ...options }, rx, ry);
    Object.assign(tank.drawn, { turret: createNode(), barrel: createNode(), lastDirection: 0, lastTurretFacing: 0 });
    return tank;
}
export const createShip = (options: Record<string, any> = {}, rx?: number, ry?: number) =>
    createUnit('vehicle', { zone: ZoneType.Water, rules: { locomotor: LocomotorType.Ship }, ...options }, rx, ry);
export const createSoldier = (options: Record<string, any> = {}, rx?: number, ry?: number) =>
    createUnit('infantry', { stance: StanceType.None, art: { isVoxel: false }, rules: { strength: 125, weight: 0 }, ...options }, rx, ry);
export const createPlane = (options: Record<string, any> = {}, rx?: number, ry?: number) =>
    createUnit('aircraft', { zone: ZoneType.Air, yaw: 0, pitch: 0, roll: 0, ...options }, rx, ry);
export function createCannon(options: Record<string, any> = {}, rx?: number, ry?: number) {
    const cannon = createUnit('building', { turretTrait: { facing: 0 }, rules: { turretAnimIsVoxel: true }, ...options }, rx, ry);
    Object.assign(cannon.drawn, { turretRot: createNode(), turretBarrel: createNode() });
    return cannon;
}
/** Tilts the drawn unit the way the match does it on a ramp: all at once. */
export function tilt({ drawn }: TestUnit, rampType: number): void {
    const trait = new TilterTrait();
    trait[NotifySpawn.onSpawn]({ tile: { rampType } });
    const { pitch, yaw } = (trait as any).tilt;
    drawn.tiltObj.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ');
}
/** A weapon as the match has it, reduced to what an effect may ask for. */
export function createWeapon(rules: Record<string, unknown> = {}, projectileRules: Record<string, unknown> = {}, warhead: Record<string, unknown> = {}) {
    return { rules: { damage: 90, rof: 65, ...rules }, projectileRules: { iniRot: 0, ...projectileRules }, warhead: { rules: warhead } };
}

/** A running match with the module in it. The player sees everything until `shroud.isDark` is set. */
export function startMotion(units: TestUnit[], spec?: (rx: number, ry: number) => TileSpec) {
    const world = createMap(SIZE, spec);
    const scene = createScene();
    scene.camera.position.set((SIZE / 2) * TILE, 0, (SIZE / 2) * TILE);
    const events = new GameEventBus();
    const shroud = { isDark: false };
    const spawnListeners = new Set<(object: any) => void>();
    const speed = { value: 2 };
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const motion = new MotionModule();
    system.add(motion);
    system.connect({
        localPlayer: {},
        renderableManager: { getRenderableByGameObject: (object: any) => units.find(({ unit }) => unit === object)?.drawn },
        game: {
            events, map: world.map,
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (shroud.isDark ? ShroudType.Unexplored : ShroudType.Explored) }) },
            getWorld: () => ({
                getAllObjects: () => units.map(({ unit }) => unit),
                onObjectSpawned: {
                    subscribe: (listener: (object: any) => void) => void spawnListeners.add(listener),
                    unsubscribe: (listener: (object: any) => void) => void spawnListeners.delete(listener),
                },
            }),
        },
    } as unknown as MatchView);
    let now = 1000;
    /** Lets the match run, `each` is called after every frame. */
    const run = (seconds: number, fps = 60, each?: (frame: number) => void) => {
        for (let i = 0; i < Math.round(seconds * fps); i++) {
            system.update((now += 1000 / fps));
            each?.(i);
        }
    };
    const dig = (reliefAt: (x: number, z: number) => number, water = 0, mud = 0) => {
        system.ctx.ground.relief = reliefAt;
        system.ctx.terrain.install({ reliefAt, waterAt: () => water, iceAt: () => 0, mudAt: () => mud, snowAt: () => 0, bloodAt: () => 0 } as unknown as TerrainSurface);
    };
    /** What hides the parts of units that are below water or snow. */
    const waterline = system.get3DObject().getObjectByName('vfx_waterline') as THREE.InstancedMesh;
    // The first frame only starts the clock, the second one finds the units.
    system.update((now += 16));
    system.update((now += 300));
    return { system, ctx: system.ctx, motion, events, shroud, speed, spawnListeners, waterline, run, dig };
}
/** Angle of the drawn unit against the upright, in radians, and the direction it leans to. */
export function getLean({ poseObj, tiltObj }: { poseObj: THREE.Object3D; tiltObj: THREE.Object3D }) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(tiltObj.quaternion).applyQuaternion(poseObj.quaternion);
    return { angle: up.angleTo(new THREE.Vector3(0, 1, 0)), x: up.x, z: up.z };
}
/** Pixels the drawn unit is away from its place: right, down along the ground and up. */
export function getShift({ poseObj: { position } }: { poseObj: THREE.Object3D }) {
    return { right: ((position.x - position.z) * 30) / 256, down: ((position.x + position.z) * 15) / 256, up: position.y / PIXEL_RISE };
}
export function isUntouched({ poseObj }: { poseObj: THREE.Object3D }): boolean {
    return poseObj.position.lengthSq() === 0 && poseObj.quaternion.equals(new THREE.Quaternion()) &&
        poseObj.matrix.equals(new THREE.Matrix4());
}

import * as THREE from 'three';
import { SequenceType } from '@/game/art/SequenceType';
import { GameEventBus } from '@/game/GameEventBus';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { TheaterType } from '@/engine/TheaterType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { HitsModule } from '@/engine/vfx/hits/HitsModule';
import { HitSource } from '@/engine/vfx/hits/HitSource';
import { HitSurfaces } from '@/engine/vfx/hits/HitSurfaces';
import type { HitTarget } from '@/engine/vfx/hits/matchTypes';
import type { Blow } from '@/engine/vfx/hits/MatchBlows';
import { MotionModule } from '@/engine/vfx/motion/MotionModule';
import { addDustColors } from '@/engine/vfx/wreck/death/fabric';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';
import { createHouse as createWreckHouse, createObject, createSection, palette, TILE } from './wreckFixture';

const SIZE = 24;
/** The nodes with voxels are scaled to the size of the world. */
const MODEL_SCALE = 6;
const MODELS: Record<string, unknown> = {
    'tank.vxl': { sections: [createSection(30, 18, 8)] },
    'tanktur.vxl': { sections: [createSection(12, 10, 5)] },
    'tankbarl.vxl': { sections: [createSection(16, 2, 2)] },
};
/**
 * A block as the game draws it, two walls and a roof, from the back corner of its foundation down to the front one.
 * @param half Pixels from its middle to the left and right corner
 * @param foot Pixels from the back corner of the foundation down to the front corner of the block
 */
function drawBlock(half: number, rise: number, foot: number) {
    const [width, height] = [140, 160];
    const [backX, backY] = [width / 2, height / 2];
    const imageData = new Uint8Array(width * height);
    for (let column = -half; column <= half; column++) {
        for (let row = foot - half + Math.abs(column) / 2 - rise; row <= foot - Math.abs(column) / 2; row++) {
            imageData[backX + column + Math.floor(backY + row) * width] = 100;
        }
    }
    const image = { x: 0, y: 0, width, height, imageData };
    /** Numbers of the pictures that were read. */
    const read: number[] = [];
    return {
        width, height, numImages: 64, read,
        getImage: (picture: number) => {
            read.push(picture);
            return image;
        },
    };
}
/** A house that fills two by two tiles, and a piece of a wall in the middle of one tile. */
export const PICTURES = { house: drawBlock(58, 50, 60), wall: drawBlock(11, 16, 21) };

const createNode = (parent?: THREE.Object3D, scale = 1) => {
    const node = new THREE.Object3D();
    node.scale.setScalar(scale);
    parent?.add(node);
    return node;
};
type TestObject = HitTarget & Record<string, any>;

/** What the fixture for wrecks leaves out. */
const NO_SHOT = { isProjectile: () => false, isDebris: () => false };

export function createTank(rx = 12, ry = 12, more: Record<string, unknown> = {}): TestObject {
    return createObject('Vehicle', rx, ry, { turretTrait: { facing: 0 }, zone: ZoneType.Ground, moveTrait: { velocity: { x: 0, y: 0, z: 0 } }, ...NO_SHOT, ...more }) as TestObject;
}
export function createSoldier(rx = 12, ry = 12, more: Record<string, unknown> = {}): TestObject {
    return createObject('Infantry', rx, ry, {
        name: 'E1', art: { imageName: 'e1', isVoxel: false }, rules: { strength: 125, isHuman: true }, zone: ZoneType.Ground, ...NO_SHOT, ...more,
    }) as TestObject;
}
export function createHouse(rx = 12, ry = 12, more: Record<string, unknown> = {}): TestObject {
    return createWreckHouse(rx, ry, { ...NO_SHOT, ...more }) as TestObject;
}
/** Walls that a player has built are buildings. */
export function createWall(wallType: number, health: number): TestObject {
    return createHouse(12, 12, {
        art: { imageName: 'wall', isVoxel: false, foundation: { width: 1, height: 1 } }, rules: { strength: 300 }, wallTrait: { wallType },
        healthTrait: { health, level: health > 50 ? HealthLevel.Green : HealthLevel.Yellow },
    });
}

/** What the scene shows of an object. */
function draw(object: TestObject) {
    const getPosition = () => object.position.worldPosition;
    if (object.isVehicle()) {
        const root = createNode();
        const { x, y, z } = getPosition();
        root.position.set(x, y, z);
        const poseObj = createNode(root);
        const tiltObj = createNode(poseObj);
        const mainObj = createNode(tiltObj, MODEL_SCALE);
        return {
            poseObj, tiltObj, mainObj, turret: createNode(tiltObj, MODEL_SCALE), lastDirection: object.direction, lastTurretFacing: object.direction,
            flash: () => { }, getPosition,
        };
    }
    const frames: number[] = [];
    const sequence = (startFrame: number, frameCount: number, facingMult: number) => ({ startFrame, frameCount, facingMult });
    return {
        poseObj: createNode(), tiltObj: createNode(), frames, flash: () => { }, getPosition, computeFacingNumber: (direction: number) => Math.round(direction / 45) % 8,
        shpRenderable: { frameCount: 400, setFrame: (frame: number) => void frames.push(frame), setWaterline: () => { } },
        objectArt: {
            sequences: new Map([
                [SequenceType.Walk, sequence(8, 6, 6)], [SequenceType.Down, sequence(260, 2, 2)], [SequenceType.Up, sequence(276, 2, 2)],
                [SequenceType.Prone, sequence(86, 1, 6)], [SequenceType.Crawl, sequence(86, 6, 6)], [SequenceType.Die1, sequence(134, 15, 0)],
            ]),
        },
    };
}
/** The modules for hits and motion in a match of plain objects. The view shows the middle of the map. */
export function createHitScene(objects: TestObject[], { tier = EffectsQuality.High }: { tier?: QualityTier } = {}) {
    getVisualQuality().setDeviceTier(tier);
    const world = createMap(SIZE);
    const events = new GameEventBus();
    const scene = createScene();
    scene.camera.position.set((SIZE / 2) * TILE, 0, (SIZE / 2) * TILE);
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    (system.ctx.random as any).state = 4321;
    // In a match the module for wrecks comes first and brings them.
    addDustColors(system.ctx.palette);
    const motion = new MotionModule();
    const hits = new HitsModule(new HitSurfaces(), motion);
    system.add(motion);
    system.add(hits);
    const drawn = new Map(objects.map((object) => [object as object, draw(object) as any]));
    const silent = { subscribe: () => { }, unsubscribe: () => { } };
    const game = {
        currentTick: 3, events, map: world.map, getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: silent, onObjectRemoved: silent }),
        mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => 1 }) },
    };
    system.connect({
        localPlayer: {}, renderableManager: { getRenderableByGameObject: (object: object) => drawn.get(object) },
        theater: { type: TheaterType.Temperate, getPalette: () => palette, isoPalette: palette, tileSets: { getTile: () => undefined } },
        imageFinder: { tryFind: (name: string) => PICTURES[name as keyof typeof PICTURES] },
        voxels: { has: (name: string) => name in MODELS, get: (name: string) => MODELS[name] },
        game,
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            system.update((time += 1000 / 60));
        }
    };
    // The first frame starts the clock, then the units are found and their models are read.
    run(0.5);
    const blow = (target: TestObject, source: HitSource, force: number, more: Partial<Blow> = {}): Blow => {
        const { health } = target.healthTrait!;
        return { target, source, force, health, before: health, dx: 0, dz: -1, fromAbove: false, isSplash: false, isBlocked: false, delay: 0, ...more };
    };
    return {
        system, ctx: system.ctx, hits, motion, events, game, drawn, run,
        strike: (...args: Parameters<typeof blow>) => hits.strike(blow(...args)),
        getMarks: (target: object) => hits.state.find(target)?.marks ?? [],
        /** Marks that are drawn in this frame, counted in pixels for hulls. */
        countDots: () => (hits as any).layer.count as number,
    };
}

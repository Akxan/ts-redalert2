import { expect, spyOn } from 'bun:test';
import { Matrix4, Vector3 } from 'three';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { TheaterType } from '@/engine/TheaterType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import type { ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import type { VoxelSection } from '@/engine/vfx/wreck/cut/VoxelCloud';
import type { MatchObject } from '@/engine/vfx/wreck/match/matchTypes';
import { WreckModule } from '@/engine/vfx/wreck/WreckModule';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { Palette } from '@/data/Palette';
import { BoxedVar } from '@/util/BoxedVar';
import { Color } from '@/util/Color';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';

export const TILE = 256;
const errors = spyOn(console, 'error').mockImplementation(() => { });
/** An effect that fails is switched off quietly, so tests have to ask for it. */
export function expectNoErrors(): void {
    const messages = errors.mock.calls.map((call) => call.map(String).join(' '));
    errors.mockClear();
    expect(messages).toEqual([]);
}
export function restoreQuality(): void {
    getVisualQuality().setDeviceTier(EffectsQuality.High);
}
/** Grey tones with the usual place for the colours of a player. */
export const palette = new Palette({ colors: Array.from({ length: 256 }, (_, i) => new Color(i, i, i)) }).remap(new Color(200, 0, 0));

/** A box of voxels as a section of a voxel file. */
export function createSection(sizeX: number, sizeY: number, sizeZ: number, color = 100) {
    const voxels = [];
    for (let z = 0; z < sizeZ; z++) {
        for (let y = 0; y < sizeY; y++) {
            for (let x = 0; x < sizeX; x++) {
                voxels.push({ x, y, z, colorIndex: color, normalIndex: z === sizeZ - 1 ? 0 : x === 0 ? 1 : 2 });
            }
        }
    }
    const section: VoxelSection = {
        sizeX, sizeY, sizeZ, minBounds: new Vector3(-sizeX / 2, -sizeY / 2, 0), scale: new Vector3(1, 1, 1), spans: [{ voxels }],
        getNormals: () => [new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
    };
    return Object.assign(section, { transfMatrix: new Matrix4(), scaleHvaMatrix: (matrix: Matrix4) => matrix });
}
/** An image file whose frames are filled with one colour each. */
export function createImageFile(width: number, height: number, numImages = 4): ImageFile {
    return {
        width, height, numImages,
        getImage: (index) => ({ width, height, x: 0, y: 0, imageData: new Uint8Array(width * height).fill(60 + index) }),
    };
}

const MODELS: Record<string, unknown> = {
    'tank.vxl': { sections: [createSection(30, 18, 8)] },
    'tanktur.vxl': { sections: [createSection(12, 10, 5)] },
    'tankbarl.vxl': { sections: [createSection(16, 2, 2)] },
    'copter.vxl': {
        sections: [
            Object.assign(createSection(40, 10, 12), { name: 'BODY' }),
            Object.assign(createSection(28, 4, 1), { name: 'ROTOR', transfMatrix: new Matrix4().makeTranslation(3, 0, 14) }),
        ],
    },
    'airship.vxl': { sections: [createSection(80, 22, 24)] },
};
const IMAGES: Record<string, ImageFile> = {
    house: createImageFile(120, 90), tower: createImageFile(24, 100), palace: createImageFile(240, 180), wall: createImageFile(40, 30), needle: createImageFile(36, 460),
    tree01: createImageFile(30, 60, 2), bridge: createImageFile(150, 90, 18),
};

type Kind = 'Building' | 'Vehicle' | 'Aircraft' | 'Infantry' | 'Terrain' | 'Overlay';
let lastId = 0;
/** Something of the match with only what the wrecks read. */
export function createObject(kind: Kind, rx: number, ry: number, extra: Record<string, unknown> = {}): MatchObject & Record<string, any> {
    const is = (name: Kind) => () => name === kind;
    return {
        id: ++lastId, name: kind.toUpperCase(), isSpawned: true, deathType: DeathType.Normal, direction: 0, explodes: false,
        position: { worldPosition: new Vector3(rx * TILE, 0, ry * TILE) },
        art: { imageName: 'tank', isVoxel: true, remapable: true, paletteType: 0 }, rules: { strength: 300 },
        owner: { color: new Color(0, 0, 200) }, healthTrait: { health: 100, level: HealthLevel.Green },
        isBuilding: is('Building'), isVehicle: is('Vehicle'), isAircraft: is('Aircraft'), isInfantry: is('Infantry'),
        isTerrain: is('Terrain'), isOverlay: is('Overlay'), isTechno: () => kind !== 'Terrain' && kind !== 'Overlay', ...extra,
    };
}
export function createHouse(rx: number, ry: number, extra: Record<string, unknown> = {}) {
    return createObject('Building', rx, ry, {
        art: { imageName: 'house', isVoxel: false, remapable: true, height: 3, foundation: { width: 2, height: 2 } },
        rules: { strength: 750, power: 200 }, ...extra,
    });
}

interface Options {
    size?: number;
    spec?: (rx: number, ry: number) => TileSpec;
    tier?: QualityTier;
    /** Ground that changes, with craters and puddles. */
    hasTerrain?: boolean;
    /** Tiles the player has not seen yet. */
    isHidden?: (rx: number, ry: number) => boolean;
    match?: Record<string, unknown>;
    seed?: number;
}
/** The module in a match of its own. The view shows the middle of the map. */
export function createWreckScene({ size = 24, spec, tier, hasTerrain, isHidden, match = {}, seed = 1234 }: Options = {}) {
    if (tier !== undefined) {
        getVisualQuality().setDeviceTier(tier);
    }
    const world = createMap(size, spec);
    const events = new GameEventBus();
    const scene = createScene();
    scene.camera.position.set((size / 2) * TILE, 0, (size / 2) * TILE);
    const speed = { value: 2 };
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    // The same chances in every run.
    (system.ctx.random as any).state = seed;
    const objects: MatchObject[] = [];
    const module = new WreckModule();
    if (hasTerrain) {
        system.add(new TerrainModule());
    }
    system.add(module);
    const player = { isObserver: false };
    const silent = { subscribe: () => { }, unsubscribe: () => { } };
    const spawnListeners = new Set<(object: unknown) => void>();
    const onObjectSpawned = {
        subscribe: (listener: (object: unknown) => void) => spawnListeners.add(listener), unsubscribe: (listener: (object: unknown) => void) => spawnListeners.delete(listener),
    };
    system.connect({
        game: {
            events, map: world.map, getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned, onObjectRemoved: silent }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: ({ rx, ry }: { rx: number; ry: number }) => isHidden?.(rx, ry) ? 0 : 1 }) },
        },
        localPlayer: player,
        theater: { type: TheaterType.Temperate, getPalette: () => palette, isoPalette: palette, tileSets: { getTile: () => undefined } },
        imageFinder: { tryFind: (name: string) => IMAGES[name] }, lighting: undefined,
        voxels: { has: (name: string) => name in MODELS, get: (name: string) => MODELS[name] }, ...match,
    } as unknown as MatchView);
    let time = 1000;
    const { ctx } = system;
    const run = (seconds: number, framesPerSecond = 60) => {
        for (let i = 0; i < Math.round(seconds * framesPerSecond); i++) {
            system.update((time += 1000 / framesPerSecond));
        }
    };
    run(1 / 60);
    return {
        system, module, ctx, events, objects, world, speed, run,
        /** Something new enters the match. */
        spawn: (object: unknown) => spawnListeners.forEach((listener) => listener(object)),
        /** Private parts of the module. */
        tools: (module as any).tools,
        kill: (target: MatchObject, attackerInfo?: unknown) => events.dispatch({ type: EventType.ObjectDestroy, target, attackerInfo } as any),
        count: () => ({ particles: ctx.particles.count, bodies: ctx.bodies.count, decals: ctx.decals.count }),
        /** Everything that was sent out on a signal since the last call. */
        listen: <T>(signal: { on(listener: (event: T) => void): unknown }) => {
            const heard: T[] = [];
            signal.on((event) => heard.push({ ...event }));
            return heard;
        },
    };
}

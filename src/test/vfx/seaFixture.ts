import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { Slick } from '@/engine/vfx/sea/Slicks';
import type { Piece } from '@/engine/vfx/sea/Flotsam';
import type { VfxModule } from '@/engine/vfx/core/VfxContext';
import { SeaModule } from '@/engine/vfx/sea/SeaModule';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';
import { createFile } from './goreFixture';

export const TILE = 256;
/** Tiles of water in every row, land lies behind them. */
export const SEA = 30;
const SIZE = 40;
const WET = { r: 24, g: 72, b: 96 };
const DRY = { r: 174, g: 148, b: 104 };
const COLORS = {
    getColorAsHex: (index: number) => (index << 16) | (index << 8) | index, clone: () => COLORS, remap: () => COLORS,
};
interface Options {
    theater?: TheaterType;
    /** What the land behind the water is made of. */
    land?: TerrainType;
    /** Rows of tiles behind the water that the map calls land although their pictures show water. */
    flooded?: number;
    spec?: (rx: number, ry: number) => TileSpec;
    /** What else runs beside the sea module. */
    others?: VfxModule[];
    /** Width and height of the picture. The whole map can be seen if left out. */
    screen?: number;
}
/** The sea module in a match with open water on the left and land on the right. */
export function createSea({ theater = TheaterType.Temperate, land = TerrainType.Shore, flooded = 0, spec, others = [], screen = 20000 }: Options = {}) {
    const world = createMap(SIZE, spec ?? ((rx) => ({ terrainType: rx < SEA ? TerrainType.Water : land })));
    world.map.tiles.getAll().forEach((tile) => Object.assign(tile, { tileNum: tile.rx < SEA + flooded ? 1 : 0, subTile: 0 }));
    const events = new GameEventBus();
    const objects: any[] = [];
    const shroud = { isHidden: false };
    const settings = {
        weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const system = new VfxSystem({
        map: world.map, theater, lighting: createLighting().source, scene: createScene(screen, screen), speed: { value: 2 }, settings,
    });
    const { ctx } = system;
    // The same chances in every run.
    Object.assign(ctx.random, { state: 1234 });
    const module = new SeaModule();
    system.add(module);
    others.forEach((other) => system.add(other));
    const file = createFile(true);
    system.connect({
        game: {
            events, map: world.map, getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: { subscribe: () => { }, unsubscribe: () => { } } }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (shroud.isHidden ? 0 : 2) }) },
        },
        localPlayer: {},
        theater: {
            type: theater, getPalette: () => COLORS, isoPalette: { getColor: (index: number) => (index ? WET : DRY) },
            tileSets: { getTileImage: (tileNum: number) => ({ tileData: new Uint8Array(900).fill(tileNum) }) },
        },
        imageFinder: { findByObjectArt: () => ({ ...file, numImages: 8, getImage: () => file.getImage(0) }) },
        renderableManager: { getRenderableByGameObject: (object: any) => object.drawn },
        voxels: { has: () => false, get: () => undefined }, renderer: { getWebGLRenderer: () => undefined },
    } as unknown as MatchView);
    let now = 1000;
    const run = (seconds: number, each?: () => void, fps = 30) => {
        for (let i = Math.round(seconds * fps); i > 0; i--) {
            system.update((now += 1000 / fps));
            each?.();
        }
    };
    const parts = module as any;
    run(0.05);
    return {
        ...world, ctx, events, module, objects, run, settings, shroud, system,
        pieces: parts.flotsam.list as Piece[], slicks: parts.slicks.list as Slick[], coast: parts.coast, animals: parts.animals,
        kill: (target: object, attackerInfo?: object) => events.dispatch({ type: EventType.ObjectDestroy, target, attackerInfo } as any),
        hurt: (target: object, damageHitPoints: number, currentHealth: number) =>
            events.dispatch({ type: EventType.InflictDamage, target, damageHitPoints, currentHealth } as any),
        hasFailed: () => (system as any).slots.some((slot: any) => slot.failed) as boolean,
        /** Lets the same piece swim several times from one place. */
        drop: (name: string, count: number, rx = 12, ry = 20, push = 0) => {
            const sprite = ctx.sprites.get(`sea.${name}`);
            for (let i = 0; i < count; i++) {
                ctx.water.float({ sprite, image: 0, palette: 0, x: rx * TILE, y: 0, z: ry * TILE, vx: push, vz: 0, weight: 0.5 });
            }
        },
    };
}
let lastId = 0;
/** A dolphin or a squid, or anything else with other `rules`. */
export function createSwimmer(name: string, rx: number, ry: number, changes: object = {}): any {
    return {
        id: ++lastId, name, isSpawned: true, direction: 90, deathType: DeathType.Normal, healthTrait: { health: 100 },
        position: { worldPosition: { x: rx * TILE, y: 0, z: ry * TILE } }, owner: { color: { asHex: () => 0x2f6fd8 } },
        art: { imageName: name, isVoxel: false, useTheaterExtension: false, paletteType: 2, facings: 8, walkFrames: 1, startWalkFrame: 0 },
        rules: { organic: true, naval: true, strength: 200 },
        isVehicle: () => true, isTechno: () => true, isBuilding: () => false, isInfantry: () => false, isAircraft: () => false, ...changes,
    };
}
/** A ship with the model that the match draws for it: a box with a tower on it. */
export function createShip(rx: number, ry: number, { length = 460, rules = {}, ...changes }: any = {}): any {
    const material = () => Object.assign(new THREE.MeshBasicMaterial(), {
        palette: new THREE.Texture(), paletteCount: 1, paletteOffset: 0, extraLight: new THREE.Vector3(),
    });
    const box = (x: number, y: number, z: number, height: number) =>
        new THREE.Mesh(new THREE.BoxGeometry(x, y, z, 12, 3, 4).translate(0, height, 0), material());
    const mainObj = new THREE.Object3D();
    const turret = box(60, 40, 40, 80);
    // Models look against the z axis of the map at direction 0.
    mainObj.add(box(100, 60, length, 28), turret);
    mainObj.position.set(rx * TILE, 0, ry * TILE);
    mainObj.rotation.y = Math.PI;
    new THREE.Object3D().add(mainObj);
    const ship = createSwimmer('DEST', rx, ry, {
        direction: 180, armedTrait: {}, rules: { naval: true, strength: 600, ...rules }, isTerrain: () => false, isOverlay: () => false, ...changes,
    });
    ship.drawn = { mainObj, turret, handOver: () => { ship.isHandedOver = true; } };
    return ship;
}
/** How far things are apart, in world units. */
export function getSpread(things: readonly { x: number; z: number }[]): number {
    const middle = (axis: 'x' | 'z') => things.reduce((sum, thing) => sum + thing[axis], 0) / things.length;
    const [x, z] = [middle('x'), middle('z')];
    return Math.sqrt(things.reduce((sum, thing) => sum + (thing.x - x) ** 2 + (thing.z - z) ** 2, 0) / things.length);
}

import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { getLandType } from '@/game/type/LandType';
import { GroundModel, type GroundMap, type GroundObject, type GroundTile, type OccupationChange } from '@/engine/vfx/core/GroundModel';
import { LightGrid } from '@/engine/vfx/core/LightGrid';
import { BatchMode, SpriteBatch } from '@/engine/vfx/core/SpriteBatch';
import { BodyPool } from '@/engine/vfx/core/BodyPool';
import { DecalPool } from '@/engine/vfx/core/DecalPool';
import type { ModelPlaces } from '@/engine/vfx/core/ModelPlaces';
import { OpenWater, type WaterSurface } from '@/engine/vfx/core/OpenWater';
import { ParticlePool } from '@/engine/vfx/core/ParticlePool';
import { PieceMaker } from '@/engine/vfx/core/pieces/PieceMaker';
import { SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { Terrain, type TerrainSurface } from '@/engine/vfx/core/Terrain';
import { VfxPalette } from '@/engine/vfx/core/VfxPalette';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { WeatherState } from '@/engine/vfx/core/VfxSignals';
import { ViewWindow } from '@/engine/vfx/core/ViewWindow';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';

export interface TileSpec {
    z?: number;
    rampType?: number;
    terrainType?: TerrainType;
}

/** Flat square map, single tiles can be changed by `spec`. */
export function createMap(size: number, spec: (rx: number, ry: number) => TileSpec = () => ({})) {
    const tiles: GroundTile[] = [];
    for (let ry = 0; ry < size; ry++) {
        for (let rx = 0; rx < size; rx++) {
            const { z = 0, rampType = 0, terrainType = TerrainType.Clear } = spec(rx, ry);
            tiles.push({ rx, ry, z, rampType, terrainType, landType: getLandType(terrainType) });
        }
    }
    const occupants = new Map<GroundTile, Set<GroundObject>>();
    const listeners = new Set<(change: OccupationChange) => void>();
    const getTile = (rx: number, ry: number) =>
        rx >= 0 && ry >= 0 && rx < size && ry < size ? tiles[rx + ry * size] : undefined;
    const map: GroundMap & { getObjectsOnTile(tile: GroundTile): GroundObject[] } = {
        getObjectsOnTile: (tile) => map.tileOccupation.getObjectsOnTile(tile),
        tiles: { getAll: () => tiles, getByMapCoords: getTile },
        tileOccupation: {
            getObjectsOnTile: (tile) => [...(occupants.get(tile) ?? [])],
            calculateTilesForGameObject: (_tile, object) => tiles.filter((tile) => occupants.get(tile)?.has(object)),
            onChange: {
                subscribe: (listener) => void listeners.add(listener),
                unsubscribe: (listener) => void listeners.delete(listener),
            },
        },
    };
    const place = (object: GroundObject, coords: [number, number][], add: boolean) => {
        const covered = coords.map(([rx, ry]) => getTile(rx, ry)!);
        for (const tile of covered) {
            const set = occupants.get(tile) ?? new Set();
            occupants.set(tile, set);
            add ? set.add(object) : set.delete(object);
        }
        listeners.forEach((listener) => listener({ type: add ? 'added' : 'removed', tiles: covered, object }));
    };
    return { map, listeners, getTile, place };
}
export function createBuilding(height: number): GroundObject {
    return { isBuilding: () => true, isOverlay: () => false, rules: {}, art: { height } };
}
export function createLighting() {
    const listeners = new Set<() => void>();
    const color = { x: 1, y: 1, z: 1 };
    return {
        color, listeners,
        source: {
            compute: () => ({ ...color }),
            onChange: {
                subscribe: (listener: () => void) => void listeners.add(listener),
                unsubscribe: (listener: () => void) => void listeners.delete(listener),
            },
        },
    };
}
/** Ground that nobody has touched, but for what the test says of it. */
export const createSurface = (changes: Partial<TerrainSurface> = {}): TerrainSurface => Object.assign(new Terrain(), changes);
/** The same for rivers, lakes and the sea. */
export const createWater = (changes: Partial<WaterSurface> = {}): WaterSurface => Object.assign(new OpenWater(), changes);
/** A clear sky without wind, but for what the test says of it. */
export const createWeather = (changes: Partial<WeatherState> = {}): WeatherState => ({
    kind: WeatherKind.Clear, intensity: 0, rain: 0, snowfall: 0, wetness: 0, snow: 0, hail: 0, ice: 0, heat: 0, parched: 0, gale: 0, ...changes,
});
export function createScene(width = 800, height = 600) {
    return { camera: new THREE.OrthographicCamera(), viewport: { x: 0, y: 0, width, height } };
}
/**
 * All pools on top of a map, without a renderer.
 * @param models Gives loose things their models. Without it everything is as in the classic view
 */
export function createPools(size: number, spec?: (rx: number, ry: number) => TileSpec, capacity = 64, models?: ModelPlaces) {
    const world = createMap(size, spec);
    const lighting = createLighting();
    const random = new VfxRandom(1234);
    const bank = new SpriteBank();
    const palette = new VfxPalette();
    const ground = new GroundModel(world.map, TheaterType.Temperate);
    const light = new LightGrid(size, size, world.map.tiles, lighting.source);
    const view = new ViewWindow(createScene());
    const batch = new SpriteBatch(capacity * 4, bank, palette, BatchMode.Solid, 0);
    const particles = new ParticlePool(capacity, ground, light, view, { x: 0, z: 0 }, random);
    const maker = models && new PieceMaker(models, palette, random);
    const decals = new DecalPool(new SpriteBatch(capacity, bank, palette, BatchMode.Solid, 0), light, ground, maker);
    const sprite = bank.define('test', { width: 6, height: 4, frames: 3, variants: 2 }, (canvas) => canvas.rect(0, 0, 6, 4, 1));
    const bodies = new BodyPool(capacity, ground, light, view, particles, decals, random, sprite, 0, maker);
    return { ...world, lighting, random, bank, palette, ground, light, view, batch, particles, decals, bodies, sprite };
}

import { PictureMapPainter } from '@/engine/gfx/weathering/PictureMap';
import { readPalette } from '@/engine/gfx/weathering/SurfaceKind';
import { weathering } from '@/engine/gfx/weathering/weathering';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import type { Clatter } from '@/engine/vfx/core/VfxSignals';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { AirModule } from '@/engine/vfx/air/AirModule';
import { OutdoorsModule } from '@/engine/vfx/outdoors/OutdoorsModule';
import { GameEventBus } from '@/game/GameEventBus';
import { ShroudType } from '@/game/map/MapShroud';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createPalette, drawBox, INK } from '../gfx/weatheringFixture';
import { createLighting, createMap, createScene } from './fixture';
import { createFile, createHouse, createImage } from './lifeFixture';

const TILE = 256;
const SIZE = 24;
/** Middle of the map in tiles. */
export const MIDDLE = SIZE / 2;
/** Pixels of the box that stands for a house on two by two tiles. */
const WIDTH = 120;
const RISE = 60;

/** A box with rows of dark and lit windows, above so many bare rows. */
export function drawHouse(bareRows = 6) {
    const box = drawBox(WIDTH, RISE, (side, u, v) => {
        if (side === 'roof') {
            return INK.light;
        }
        const isPane = v % 18 > 7 && v % 18 < 15 && u % 14 > 5 && u % 14 < 11 && v < RISE - bareRows;
        return isPane ? (Math.floor(u / 14) % 2 ? INK.lamp : INK.dark) : side === 'left' ? INK.stone : INK.shade;
    });
    // The canvas is 240 pixels wide and its middle is the back corner of the foundation.
    return { ...box, x: 120 - WIDTH / 2, y: 120 - RISE };
}
export function mapOf(image: ReturnType<typeof drawHouse>) {
    weathering.atlas.place(image, image.width, image.height, (target, targetWidth, left, top) =>
        new PictureMapPainter().paint(image, readPalette(createPalette()), target, targetWidth, left, top, 0, 0));
    weathering.atlas.work(5000);
    return weathering.atlas.find(image)!;
}
/** Something small on the map, drawn as `PICTURES` has it. */
export const createThing = (name: string, rx: number, ry: number) => ({
    isSpawned: true, isTechno: () => false, isTerrain: () => true, isOverlay: () => false, isBuilding: () => false, rules: { name }, tile: { rx, ry },
    art: { imageName: name, useTheaterExtension: true, paletteType: 0 },
});
const createFence = (rx: number, ry: number) => ({
    ...createThing('CAFNCW', rx, ry), isTerrain: () => false, isOverlay: () => true, rules: { name: 'CAFNCW', wall: true },
});
const row = (letters: string) => letters.padEnd(16, '.');
/** Colours as in `INK`: a light, c dark, e wood, g lamp. The canvas is 240 pixels wide and its middle lies on the ground. */
export const PICTURES = {
    TREE01: { ...drawBox(40, 30, () => INK.wood), x: 100, y: 70 },
    POLE01: createImage([...Array(3).fill('e'.repeat(16)), ...Array(50).fill(row('.......ee'))], 112, 67),
    LT_GEN01: createImage([row('......cccc'), ...Array(5).fill(row('......gggg')), ...Array(40).fill(row('.......cc'))], 112, 74),
    CRATE: { ...drawBox(24, 10, () => INK.wood), x: 108, y: 98 },
};
function createEvent<T>() {
    const listeners = new Set<(value: T) => void>();
    return {
        subscribe: (listener: (value: T) => void) => void listeners.add(listener), unsubscribe: (listener: (value: T) => void) => void listeners.delete(listener),
        emit: (value: T) => listeners.forEach((listener) => listener(value)),
    };
}
/** A house in the middle of the map, two trees and a fence next to it, and the weather in the hands of the test. */
export function startOutdoors({ terrainType = TerrainType.Clear, health = 100, rules = { canBeOccupied: true } as object, things = [] as ReturnType<typeof createThing>[] } = {}) {
    const world = createMap(SIZE, () => ({ terrainType }));
    const scene = createScene();
    scene.camera.position.set(MIDDLE * TILE, 0, MIDDLE * TILE);
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const outdoors = new OutdoorsModule();
    // Explosions reach the lamps and wires through the air.
    system.add(new AirModule());
    system.add(outdoors);
    // Most windows of the damaged house are gone.
    const pictures = [drawHouse(), drawHouse(40)];
    pictures.forEach(mapOf);
    const files: Record<string, unknown> = { HOUSE: createFile(pictures) };
    for (const [name, picture] of Object.entries(PICTURES)) {
        files[name] = createFile([picture]);
    }
    const house = createHouse({}, { rules, healthTrait: { health, level: 0 } }, MIDDLE, MIDDLE);
    house.art.paletteType = 0;
    const objects: any[] = [house, createThing('TREE01', MIDDLE + 3, MIDDLE), createThing('TREE01', MIDDLE, MIDDLE + 3), createFence(MIDDLE + 2, MIDDLE + 3), ...things];
    const onObjectSpawned = createEvent<any>(), onObjectRemoved = createEvent<any>();
    const renderables = new Map<unknown, unknown>(), events = new GameEventBus(), localPlayer = {};
    system.connect({
        localPlayer,
        game: {
            events, currentTick: 0, map: world.map, rules: { general: {} }, getAllPlayers: () => [],
            art: { getObject: (name: string) => createThing(name, 0, 0).art }, alliances: { haveSharedIntel: () => false },
            getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned, onObjectRemoved }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => ShroudType.Explored }) },
        },
        imageFinder: { tryFind: (name: string) => files[name] }, theater: { getPalette: () => createPalette() },
        renderableManager: { getRenderableByGameObject: (object: unknown) => renderables.get(object) },
    } as unknown as MatchView);
    let now = 1000;
    const run = (seconds: number, fps = 25) => {
        for (let i = 0; i < seconds * fps; i++) {
            system.update((now += 1000 / fps));
        }
    };
    const noises: Clatter[] = [];
    system.ctx.signals.clatter.on((noise) => noises.push(noise));
    // World scans come four times a second.
    run(1);
    const remove = (object: any) => {
        objects.splice(objects.indexOf(object), 1);
        onObjectRemoved.emit(object);
    };
    return { ...world, system, ctx: system.ctx, weather: system.ctx.weather, wind: system.ctx.wind, outdoors, house, run, noises, objects, remove, renderables, localPlayer, events };
}

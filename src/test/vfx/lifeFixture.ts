import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { GameImage } from '@/engine/vfx/life/ImageOutline';
import { LifeModule } from '@/engine/vfx/life/LifeModule';
import { GLYPHS } from '@/engine/vfx/life/lifeSprites';
import type { PictureFile } from '@/engine/vfx/life/Pictures';
import type { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { BuildStatus } from '@/game/gameobject/Building';
import { ShroudType } from '@/game/map/MapShroud';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';

const TILE = 256;
const SIZE = 16;

/** A picture from text: letters are colour numbers (a = 1), everything else is empty. */
export function createImage(rows: string[], x = 0, y = 0): GameImage {
    const imageData = Uint8Array.from(rows.join(''), (letter) => (letter >= 'a' && letter <= 'z' ? letter.charCodeAt(0) - 96 : 0) as any);
    return { x, y, width: rows[0]?.length ?? 0, height: rows.length, imageData };
}
export function createFile(images: GameImage[], width = 240, height = 240): PictureFile {
    return { width, height, numImages: images.length * 2, getImage: (index) => images[index % images.length] };
}
export function createPlayer(options: Record<string, unknown> = {}) {
    const player = {
        credits: 1000, isObserver: false, isLow: false, blackout: 0, color: { asHex: () => 0xff0000 },
        powerTrait: { isLowPower: () => player.isLow, getBlackoutDuration: () => player.blackout },
        ...options,
    };
    return player;
}
export type TestPlayer = ReturnType<typeof createPlayer>;

const object = {
    isSpawned: true, isTechno: () => true, isBuilding: () => false, isInfantry: () => false, isVehicle: () => false,
    isAircraft: () => false, isOverlay: () => false, isTerrain: () => false, rules: {},
};
const at = (rx: number, ry: number) => ({ worldPosition: { x: rx * TILE, y: 0, z: ry * TILE } });
export function createHouse(owner: unknown, options: Record<string, unknown> = {}, rx = 8, ry = 8): any {
    return {
        ...object, isBuilding: () => true, owner, position: at(rx, ry), buildStatus: BuildStatus.Ready, traits: { find: () => undefined },
        art: { imageName: 'HOUSE', useTheaterExtension: false, foundation: { width: 2, height: 2 }, height: 3 }, ...options,
    };
}
export function createTank(owner: unknown, options: Record<string, unknown> = {}, rx = 8, ry = 8): any {
    return { ...object, isVehicle: () => true, owner, position: at(rx, ry), veteranLevel: 1, ...options };
}

/** The module on a small map, as on the test page: there is no match yet. */
export function createLife(theater = TheaterType.Temperate, terrainType = TerrainType.Clear) {
    const world = createMap(SIZE, () => ({ terrainType }));
    const scene = createScene();
    scene.camera.position.set((SIZE / 2) * TILE, 0, (SIZE / 2) * TILE);
    const system = new VfxSystem({
        map: world.map, theater, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const life = new LifeModule();
    system.add(life);
    let now = 1000;
    const run = (seconds: number, fps = 30) => {
        for (let i = 0; i < seconds * fps; i++) {
            system.update((now += 1000 / fps));
        }
    };
    return { ...world, system, life, ctx: system.ctx, run };
}
/** A match with the module in it. The player sees the whole map until `shroud.isDark` is set. */
export function startLife({ localPlayer, players = [], allies = [], theater, terrainType, files = {} }: {
    localPlayer?: TestPlayer; players?: TestPlayer[]; allies?: TestPlayer[]; theater?: TheaterType; terrainType?: TerrainType; files?: Record<string, PictureFile>;
} = {}) {
    const stage = createLife(theater, terrainType);
    const { system, life, run, map } = stage;
    const events = new GameEventBus();
    const shroud = { isDark: false };
    const objects: any[] = [];
    const game = {
        events, currentTick: 0, map, rules: { general: { buildupTime: 0.06 } },
        getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: { subscribe() { }, unsubscribe() { } } }), getAllPlayers: () => players,
        mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (shroud.isDark ? ShroudType.Unexplored : ShroudType.Explored) }) },
        alliances: { haveSharedIntel: (a: any, b: any) => a === b || (allies.includes(a) && allies.includes(b)) },
    };
    system.connect({
        game, localPlayer, imageFinder: { tryFind: (name: string) => files[name] }, theater: { getPalette: () => undefined },
    } as unknown as MatchView);
    run(0.1);
    const parts = life as any;
    return {
        ...stage, game, objects, shroud,
        send: (type: EventType, data: object) => events.dispatch({ type, ...data } as any),
        /** How much of everything there is right now. */
        count: () => ({ signs: parts.emblems.count, waves: parts.waves.count, jobs: parts.schedule.count, works: life.works.count, running: life.running.count }),
        /** The sum that is shown, if there is one. */
        readMoney: () => parts.emblems.emblems.filter((sign: any) => sign.sprite.name === 'lifeDigit').map((sign: any) => GLYPHS[sign.image]).join(''),
        getSigns: (): string[] => parts.emblems.emblems.map((sign: any) => sign.sprite.name),
    };
}

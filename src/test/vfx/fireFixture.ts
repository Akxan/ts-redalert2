import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { TheaterType } from '@/engine/TheaterType';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import type { VfxModule } from '@/engine/vfx/core/VfxContext';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { FireModule } from '@/engine/vfx/fire/FireModule';
import type { MatchFire } from '@/engine/vfx/fire/match/matchFires';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import type { ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import type { Attacker, MatchObject } from '@/engine/vfx/wreck/match/matchTypes';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';
import { createObject, palette, TILE } from './wreckFixture';

type Shape = (x: number, y: number) => boolean;
export function draw(width: number, height: number, shape: Shape): IndexedCanvas {
    const canvas = new IndexedCanvas(width, height);
    canvas.map((x, y) => (shape(x, y) ? 50 : 0));
    return canvas;
}
/** A round crown of 40 pixels on a trunk of 4 pixels. */
export const leafyTree = () => draw(40, 60, (x, y) => Math.hypot((x - 19.5) / 20, (y - 20) / 20.5) < 1 || (y > 38 && x > 17 && x < 22));
/** Widest just above a short trunk. */
export const conifer = () => draw(30, 60, (x, y) => (y < 52 ? Math.abs(x - 14.5) <= 1 + y * 0.26 : x > 12 && x < 17));
export const bush = () => draw(28, 18, (x, y) => Math.hypot((x - 13.5) / 14, (y - 12) / 12) < 1);

const PICTURES: Record<string, IndexedCanvas> = { tree01: leafyTree(), tree02: conifer(), pole01: bush() };
/** The foot of the trunk stands in the middle of the frame, as in the files of the game. */
function createTreeFile(picture: IndexedCanvas): ImageFile {
    const { width, height } = picture;
    const imageData = new Uint8Array(width * height).map((_, i) => picture.get(i % width, Math.floor(i / width)));
    return { width: width * 2, height: height * 2, numImages: 2, getImage: () => ({ x: width / 2, y: 0, width, height, imageData }) };
}
export function createTree(rx: number, ry: number, name = 'TREE01', extra: Record<string, unknown> = {}) {
    return createObject('Terrain', rx, ry, { name, art: { imageName: name.toLowerCase(), paletteType: 0 }, ...extra });
}

interface Options {
    size?: number;
    spec?: (rx: number, ry: number) => TileSpec;
    tier?: QualityTier;
    theater?: TheaterType;
    /** Others that share the match with the fire, before it as in the game. */
    others?: VfxModule[];
    isHidden?: (rx: number, ry: number) => boolean;
    /** False for matches in which trees cannot burn. */
    hasTreeFires?: boolean;
    /** Ground that changes, with craters and puddles. */
    hasTerrain?: boolean;
    match?: Record<string, unknown>;
}
/** The module in a match of its own, in dry and calm weather. The view shows the middle of the map. */
export function createFireScene({ size = 24, spec, tier, theater = TheaterType.Temperate, others = [], isHidden, hasTreeFires = true, hasTerrain, match = {} }: Options = {}) {
    if (tier !== undefined) {
        getVisualQuality().setDeviceTier(tier);
    }
    const world = createMap(size, spec);
    const events = new GameEventBus();
    const scene = createScene();
    scene.camera.position.set((size / 2) * TILE, 0, (size / 2) * TILE);
    const speed = { value: 2 };
    const system = new VfxSystem({
        map: world.map, theater, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    // The same chances in every run.
    (system.ctx.random as any).state = 1234;
    const module = new FireModule();
    for (const one of [...(hasTerrain ? [new TerrainModule()] : []), ...others, module]) {
        system.add(one);
    }
    const objects: MatchObject[] = [];
    const fires: MatchFire[] = [];
    /** Pictures of the game that were taken away. */
    const hidden = new Set<string>();
    const silent = { subscribe: () => { }, unsubscribe: () => { } };
    system.connect({
        game: {
            events, map: world.map, getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: silent, onObjectRemoved: silent }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: ({ rx, ry }: { rx: number; ry: number }) => (isHidden?.(rx, ry) ? 0 : 1) }) },
            treeFireTrait: hasTreeFires ? { fires } : undefined,
        },
        localPlayer: { isObserver: false },
        theater: { type: theater, getPalette: () => palette, isoPalette: palette, tileSets: { getTile: () => undefined } },
        imageFinder: { tryFind: (name: string) => PICTURES[name] && createTreeFile(PICTURES[name]) },
        mapRenderable: {
            terrainLayer: {
                setPartVisible: ({ name }: MatchObject, part: string, visible: boolean) =>
                    void (visible ? hidden.delete(`${name} ${part}`) : hidden.add(`${name} ${part}`)),
            },
        },
        ...match,
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            system.update((time += 1000 / 60));
        }
    };
    run(1 / 60);
    const parts = module as any;
    const kill = (tree: MatchObject, attackerInfo?: Attacker) => {
        events.dispatch({ type: EventType.ObjectDestroy, target: tree, attackerInfo } as any);
        fires.splice(0, fires.length, ...fires.filter((fire) => fire.tree !== tree));
    };
    return {
        system, module, ctx: system.ctx, events, objects, fires, hidden, world, speed, run, kill,
        /** Private parts of the module. */
        parts,
        /** Burns a tree in the match from the first step to its end. */
        burnDown: (tree: MatchObject, seconds = 10) => {
            const fire = { tree, steps: 20, stepsLeft: 20 };
            fires.push(fire);
            for (; fire.stepsLeft > 0; fire.stepsLeft--) {
                run(seconds / fire.steps);
            }
            kill(tree);
        },
        count: () => ({ particles: system.ctx.particles.count, decals: system.ctx.decals.count, flames: parts.stage.flames.count, trees: parts.stage.trees.count }),
        listen: <T>(signal: { on(listener: (event: T) => void): unknown }) => {
            const heard: T[] = [];
            signal.on((event) => heard.push({ ...event }));
            return heard;
        },
    };
}

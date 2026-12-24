import { TheaterType } from '@/engine/TheaterType';
import { GameEventBus } from '@/game/GameEventBus';
import { ShroudType } from '@/game/map/MapShroud';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import type { ParticleType } from '@/engine/vfx/core/ParticlePool';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { TrafficKit } from '@/engine/vfx/traffic/TrafficKit';
import { TrafficModule } from '@/engine/vfx/traffic/TrafficModule';
import type { TrafficUnit } from '@/engine/vfx/traffic/TrafficUnit';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { createLighting, createMap, createScene, createSurface, type TileSpec } from './fixture';

/** Direction in which x grows. */
export const EAST = 270;
type Field = (x: number, z: number) => number;
export interface Press {
    x: number;
    z: number;
    halfWidth: number;
    strength: number;
}
/** Weight on an edge, or water that is pushed aside. */
export interface Push {
    x: number;
    z: number;
    force: number;
}
export function createProfile(drive: Drive, changes: Partial<UnitProfile> = {}): UnitProfile {
    return { drive, front: 100, rear: 100, side: 60, top: 80, middle: 40, heft: 1, ...changes };
}
export class TestUnit implements TrafficUnit {
    position = { x: 1000, y: 0, z: 1000 };
    direction = EAST;
    silent = false;
    constructor(readonly id: number, readonly profile: UnitProfile) { }
}
/** The traffic module on a flat map. Writes down what it presses into the ground and which particles it asks for. */
export function createTraffic(size = 24, spec?: (rx: number, ry: number) => TileSpec, theater = TheaterType.Temperate) {
    const world = createMap(size, spec);
    const events = new GameEventBus();
    const objects: any[] = [];
    const speed = { value: 2 };
    const settings = {
        weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true),
        screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const system = new VfxSystem({
        map: world.map, theater, lighting: createLighting().source, scene: createScene(20000, 20000), speed, settings,
    });
    const { ctx } = system;
    Object.assign(ctx.random, { state: 1234 });
    const presses: Press[] = [];
    const burdens: Push[] = [];
    const waves: Push[] = [];
    const none: Field = () => 0;
    const ground = { water: none, ice: none, snow: none, mud: none, blood: none, relief: none };
    ctx.terrain.install(createSurface({
        reliefAt: (x, z) => ground.relief(x, z),
        waterAt: (x, z) => ground.water(x, z), iceAt: (x, z) => ground.ice(x, z), mudAt: (x, z) => ground.mud(x, z), snowAt: (x, z) => ground.snow(x, z), bloodAt: (x, z) => ground.blood(x, z),
        press: (x, z, _dirX, _dirZ, _halfLength, halfWidth, strength) => void presses.push({ x, z, halfWidth, strength }),
        burden: (x, z, _radius, force) => void burdens.push({ x, z, force }),
        wade: (x, z, _radius, force) => void waves.push({ x, z, force }),
    }));
    const traffic = new TrafficModule();
    system.add(traffic);
    const spawned: ParticleType[] = [];
    const spawn = ctx.particles.spawn.bind(ctx.particles);
    ctx.particles.spawn = (...args) => {
        spawned.push(args[0]);
        return spawn(...args);
    };
    let time = 0;
    system.update(time);
    return {
        ...world, system, ctx, traffic, events, objects, settings, speed, ground, presses, burdens, waves, spawned,
        kit: (traffic as unknown as { kit: TrafficKit }).kit,
        /** The picture of an object is its `drawn`. @param shroud What the player sees of the map */
        connect: (shroud = ShroudType.Explored) => system.connect({
            game: {
                events, map: world.map, getWorld: () => ({ getAllObjects: () => objects }),
                mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => shroud }) },
            },
            renderableManager: { getRenderableByGameObject: (object: any) => object.drawn },
            localPlayer: {},
        } as unknown as MatchView),
        /** Number of particles with one of these pictures: `drop` of the traffic sprites, or a full name as `splash:veil`. */
        count: (...sprites: string[]) => spawned.filter(({ sprite }) =>
            sprites.some((name) => ctx.sprites.get(name.includes(':') ? name : 'traffic:' + name) === sprite)).length,
        /** Lets time pass. `move` runs before every frame. */
        run(seconds: number, move: (dt: number) => void = () => { }, fps = 60) {
            for (let i = 0; i < Math.round(seconds * fps); i++) {
                move(1 / fps);
                system.update((time += 1000 / fps));
            }
        },
    };
}

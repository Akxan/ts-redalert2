import { spyOn } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { AirModule } from '@/engine/vfx/air/AirModule';
import type { VfxContext, VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { MATCH_BOOK } from '@/engine/vfx/sound/levels';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { VfxSoundModule } from '@/engine/vfx/sound/VfxSoundModule';
import { describeAir } from '@/engine/vfx/weather/climate';
import { GustFront } from '@/engine/vfx/weather/GustFront';
import { WindModel } from '@/engine/vfx/weather/WindModel';
import { createNoiseTexture } from '@/engine/vfx/weather/weatherNoise';
import type { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene, type TileSpec } from './fixture';

/** One sound that was started, as the browser would hear it. */
export interface Heard {
    name: string;
    /** Which recording of its kind. */
    take: number;
    /** Seconds since the beginning at which it can be heard. */
    at: number;
    volume: () => number;
    pan: () => number;
    rate: () => number;
    tone?: number;
    isLoop: boolean;
    isOver: boolean;
}
class Param {
    constructor(public value = 0) { }
    setTargetAtTime(value: number): void { this.value = value; }
    setValueAtTime(value: number): void { this.value = value; }
    linearRampToValueAtTime(): void { }
    exponentialRampToValueAtTime(): void { }
    cancelScheduledValues(): void { }
}
/** Stands in for the audio of the browser: nothing is heard, everything is noted down. */
class SilentContext {
    readonly state = 'running';
    readonly sampleRate = 48000;
    currentTime = 0;
    readonly heard: Heard[] = [];
    private readonly ends: { at: number; end: () => void }[] = [];
    createGain = () => this.node({ gain: new Param(1) });
    createStereoPanner = () => this.node({ pan: new Param() });
    createBiquadFilter = () => this.node({ frequency: new Param(350) });
    createAnalyser = () => this.node({ fftSize: 0, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0) });
    createBufferSource = () => {
        const ended: (() => void)[] = [], source: any = this.node({
            buffer: undefined, loop: false, loopStart: 0, loopEnd: 0, playbackRate: new Param(1), addEventListener: (_: string, handler: () => void) => ended.push(handler),
            start: (when: number, offset: number, seconds?: number) => {
                // The way to the loudspeaker: the source, perhaps a filter, a gain and the side.
                const next = source.target, filter = next.frequency ? next : undefined, gain = filter ? filter.target : next, panner = gain.target;
                const sound: Heard = {
                    ...findSound(source.buffer.file, source.loop ? source.loopStart : offset, source.loop), at: Math.max(when, this.currentTime), tone: filter?.frequency.value,
                    volume: () => gain.gain.value, pan: () => panner.pan.value, rate: () => source.playbackRate.value, isLoop: source.loop, isOver: false,
                };
                source.end = () => { sound.isOver = true; ended.forEach((handler) => handler()); };
                this.heard.push(sound);
                if (seconds) {
                    this.ends.push({ at: when + seconds / source.playbackRate.value, end: source.end });
                }
            },
            stop: (when: number) => this.ends.push({ at: when, end: source.end }),
        });
        return source;
    };
    decodeAudioData = async (data: ArrayBuffer & { file?: string }) => ({ file: data.file, duration: 60, length: 60 * 48000, numberOfChannels: 2 });
    advance(seconds: number): void {
        this.currentTime += seconds;
        for (let i = this.ends.length - 1; i >= 0; i--) {
            if (this.ends[i].at <= this.currentTime) {
                this.ends.splice(i, 1)[0].end();
            }
        }
    }
    private node<T extends object>(parts: T) {
        const node: any = { context: this, connect: (target: any) => (node.target = target), disconnect: () => { }, ...parts };
        return node;
    }
}
function findSound(file: string, start: number, isLoop: boolean): { name: string; take: number } {
    const { singles, loops } = MATCH_BOOK;
    for (const [name, takes] of isLoop ? Object.entries(loops).map(([name, loop]) => [name, [loop]] as const) : Object.entries(singles)) {
        const take = takes.findIndex(([own, from]) => own === file && (isLoop || Math.abs(from - start) < 1e-6));
        if (take >= 0) {
            return { name, take };
        }
    }
    return { name: `${file}?`, take: -1 };
}
let clock = 1000;
export interface Scenery {
    size?: number;
    spec?: (rx: number, ry: number) => TileSpec;
    theater?: TheaterType;
    /** What the scan of the view finds. */
    buildings?: any[];
    vehicles?: any[];
    aircraft?: any[];
    /** All objects of the map: masts are found among them. */
    objects?: any[];
}
let noise: Uint8Array | undefined;
/** Wind and gusts of a kind of weather, as `WeatherModule` makes them. Its result is to be called in every frame. */
export function createWind({ ctx, middle }: { ctx: VfxContext; middle: number }, kind: WeatherKind, strength: number) {
    noise ??= createNoiseTexture().image.data as Uint8Array;
    const air = describeAir(kind, strength, ctx.source.theater), wind = new WindModel(ctx.random, air.wind), front = new GustFront(ctx.ground, noise, wind.direction);
    const blow = (seconds: number): void => {
        wind.update(seconds, air.wind, air.gusts);
        front.update(seconds, wind.gust, Math.hypot(wind.steadyX, wind.steadyZ));
        wind.blow(front.at(middle, middle));
        ctx.wind.x = wind.x;
        ctx.wind.z = wind.z;
    };
    for (let i = 0; i < 400; i++) {
        blow(0.1);
    }
    Object.assign(ctx.weather, { kind, intensity: strength, gustAt: (x: number, z: number) => front.at(x, z) });
    return Object.assign(() => blow(1 / 60), { wind, front });
}
/**
 * The whole sound module with the real air on a flat map, seen in the 3D view from above its middle. One second of `run` is a
 * second of the match. Call `close` at the end.
 */
export function createSounds({ size = 64, spec, theater = TheaterType.Temperate, buildings = [], vehicles = [], aircraft = [], objects = [] }: Scenery = {}) {
    const wallClock = spyOn(performance, 'now').mockImplementation(() => clock);
    const context = new SilentContext(), channels = new Map<unknown, any>();
    (globalThis as any).BiquadFilterNode ??= class { constructor(audio: SilentContext) { return audio.createBiquadFilter(); } };
    const audio = { getInput: (channel: unknown) => channels.get(channel) ?? channels.set(channel, context.createGain()).get(channel) };
    const speed = { value: 2 }, scene = createScene(1280, 720), land = createMap(size, spec), middle = (size / 2) * 256;
    scene.camera.position.set(middle, 0, middle);
    const settings = {
        weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const system = new VfxSystem({ map: land.map, theater, lighting: createLighting().source, scene, speed, settings });
    const bank = new SoundBank(async (file) => Object.assign(new ArrayBuffer(8), { file })), module = new VfxSoundModule(audio as any, bank);
    const airModule = new AirModule();
    system.add(airModule);
    system.add(module);
    const closing: (() => void)[] = [], worldSound: any = {}, scan = { buildings, vehicles, aircraft, infantry: [] };
    const world = {
        sound: undefined, worldSound, isRevealed: () => true, scan, on: () => { }, onDispose: (handler: () => void) => closing.push(handler),
        game: { getWorld: () => ({ getAllObjects: () => objects }) },
    } as unknown as VfxWorld;
    airModule.connect(world);
    module.connect(world);
    viewFrame.isSolid = true;
    const { ctx } = system;
    // The same in every run.
    Object.assign(ctx.random, new VfxRandom(1234));
    /** Files arrive between two frames, as in the browser. @param tell Whoever makes wind speaks in every frame */
    const run = async (seconds: number, tell?: (time: number) => void, fps = 60): Promise<void> => {
        for (let i = 0; i < Math.round(seconds * fps); i++) {
            tell?.(i / fps);
            clock += 1000 / fps;
            system.update(clock);
            context.advance(1 / fps);
            for (let j = 0; j < 4; j++) {
                await Promise.resolve();
            }
        }
    };
    return {
        ...land, context, system, module, ctx, speed, settings, scene, middle, worldSound, run,
        heard: context.heard,
        /** What was started since the last question. */
        news: (() => {
            let seen = 0;
            return () => context.heard.slice(seen, (seen = context.heard.length));
        })(),
        /** Names of the loops that play now with their loudness, the loudest first. */
        loops: () => context.heard.filter((sound) => sound.isLoop && !sound.isOver && sound.volume() > 0.0005).sort((a, b) => b.volume() - a.volume()).map(({ name }) => name),
        close: () => {
            closing.forEach((handler) => handler());
            system.dispose();
            viewFrame.isSolid = false;
            wallClock.mockRestore();
        },
    };
}

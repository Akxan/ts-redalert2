import { spyOn } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { SINGLES, type Take } from '@/engine/vfx/sound/library';
import { VfxSoundModule } from '@/engine/vfx/sound/VfxSoundModule';
import { TerrainType } from '@/engine/type/TerrainType';
import { Coords } from '@/game/Coords';
import { ConductionEvent, Liquid, type ConductionStep, type ConductionVictim } from '@/game/event/ConductionEvent';
import { EventType } from '@/game/event/EventType';
import { ShroudType } from '@/game/map/MapShroud';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, getQualityProfile, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';

/** A sound that was started: which recording, when and how. */
export interface Started {
    name: string;
    take: number;
    file: string;
    offset: number;
    seconds: number;
    /** Seconds of the audio clock. */
    at: number;
    rate: number;
    volume: number;
    pan: number;
    panTo?: number;
    panAt?: number;
    stoppedAt?: number;
}
class FakeParam {
    ramp?: [value: number, at: number];
    constructor(public value: number) { }
    setValueAtTime(value: number): void {
        this.value = value;
    }
    linearRampToValueAtTime(value: number, at: number): void {
        this.ramp = [value, at];
    }
    setTargetAtTime(value: number): void {
        this.value = value;
    }
}
/** Stands in for the audio of a browser and notes down every sound that is started. */
export class FakeAudio {
    currentTime = 0;
    state = 'running';
    /** False while the files are on their way. */
    isLoaded = true;
    readonly started: Started[] = [];
    readonly loaded = new Set<string>();
    private ending: { at: number; end: () => void }[] = [];
    readonly node: any = this.createNode({ gain: new FakeParam(1) });
    getInput = () => this.node;
    read = async (file: string): Promise<ArrayBuffer> => {
        this.loaded.add(file);
        return new TextEncoder().encode(file).buffer as ArrayBuffer;
    };
    decodeAudioData = async (data: ArrayBuffer) =>
        ({ file: new TextDecoder().decode(data), duration: 60, length: 1000, numberOfChannels: 1, sampleRate: 44100, getChannelData: () => new Float32Array(1000) });
    createGain = () => this.createNode({ gain: new FakeParam(1) });
    createStereoPanner = () => this.createNode({ pan: new FakeParam(0) });
    createBiquadFilter = () => this.createNode({ frequency: new FakeParam(350) });
    createAnalyser = () => this.createNode({ fftSize: 2048, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0) });
    createBufferSource = () => {
        let sound: Started | undefined, end = () => { };
        const node = this.createNode({
            playbackRate: new FakeParam(1),
            addEventListener: (_: string, handler: () => void) => end = handler,
            start: (at: number, offset: number, seconds = Infinity) => {
                const { file } = node.buffer;
                // What comes from beside the view goes through a filter first.
                const find = (from: any, part: 'gain' | 'pan'): any => !from || from[part] ? from : find(from.target, part);
                const gain = find(node.target, 'gain'), panner = find(gain, 'pan');
                for (const [name, takes] of Object.entries<readonly Take[]>(SINGLES)) {
                    const take = takes.findIndex(([from, start]) => from === file && start === offset);
                    if (take >= 0) {
                        const [, , length] = takes[take];
                        sound = { name, take, file, offset, seconds: length, at, rate: node.playbackRate.value, volume: gain.gain.value, pan: panner.pan.value };
                        this.started.push(sound);
                        // The way to the other side is set right after the start.
                        queueMicrotask(() => panner.pan.ramp && ([sound!.panTo, sound!.panAt] = panner.pan.ramp));
                        break;
                    }
                }
                this.ending.push({ at: at + seconds / node.playbackRate.value, end: () => end() });
            },
            stop: (at: number) => {
                if (sound) {
                    sound.stoppedAt = at;
                }
            },
        });
        return node;
    };
    advance(seconds: number): void {
        this.currentTime += seconds;
        const over = this.ending.filter(({ at }) => at <= this.currentTime);
        this.ending = this.ending.filter(({ at }) => at > this.currentTime);
        over.forEach(({ end }) => end());
    }
    private createNode(parts: object): any {
        const node: any = {
            context: this, disconnect: () => { }, connect: (target: any) => {
                node.target ??= target;
                return target;
            }, ...parts,
        };
        return node;
    }
}
/** The way of the current as the rule of the match lays it: neighbour by neighbour, weaker with every step. */
export function createPath(size: number, liquid: (rx: number, ry: number) => Liquid | undefined, hit: [number, number]): ConductionStep[] {
    const shares = { [Liquid.Water]: [0.6, 0.45, 0.25, 0.12, 0.06], [Liquid.Wet]: [0.4, 0.22, 0.1] };
    const path: ConductionStep[] = [], known = new Set<string>();
    const visit = (rx: number, ry: number, from: number) => {
        const steps = from < 0 ? 0 : path[from].steps + 1, kind = rx < 0 || ry < 0 || rx >= size || ry >= size ? undefined : liquid(rx, ry);
        const share = kind === undefined ? undefined : shares[kind][steps];
        if (kind !== undefined && share && !known.has(`${rx} ${ry}`)) {
            known.add(`${rx} ${ry}`);
            path.push({ tile: { rx, ry, z: 0 } as any, from, steps, share, liquid: kind });
        }
    };
    visit(hit[0], hit[1], -1);
    for (let from = 0; from < path.length; from++) {
        const { tile: { rx, ry } } = path[from];
        for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]) {
            visit(rx + x, ry + y, from);
        }
    }
    return path;
}
export interface SceneOptions {
    size?: number;
    /** What carries the current on a cell. */
    liquid?: (rx: number, ry: number) => Liquid | undefined;
    tier?: QualityTier;
    isRevealed?: (rx: number, ry: number) => boolean;
    fps?: number;
}
export const LAKE = () => Liquid.Water;
/** The sound module in a match, on a map of the given liquid. The camera looks at the middle of it. */
export function createSoundScene({ size = 24, liquid = LAKE, tier = EffectsQuality.High, isRevealed = () => true, fps = 60 }: SceneOptions = {}) {
    let now = 1000;
    const wallClock = spyOn(performance, 'now').mockImplementation(() => now);
    const quality = getVisualQuality().profile, before = quality.value;
    quality.value = getQualityProfile(tier);
    const audio = new FakeAudio(), player = { name: 'me' }, enemy = { name: 'enemy' }, objects: any[] = [];
    const handlers = new Map<EventType, ((event: any) => void)[]>();
    const events = {
        subscribe: (type: EventType, handler: (event: any) => void) => {
            handlers.set(type, [...(handlers.get(type) ?? []), handler]);
            return () => handlers.set(type, handlers.get(type)!.filter((other) => other !== handler));
        },
    };
    const speed = { value: 2 }, scene = createScene(), middle = (size / 2) * Coords.LEPTONS_PER_TILE;
    scene.camera.position.set(middle, 0, middle);
    const settings = { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    const { map } = createMap(size, (rx, ry) => ({ terrainType: liquid(rx, ry) === Liquid.Water ? TerrainType.Water : TerrainType.Clear }));
    const system = new VfxSystem({ map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed, settings } as any);
    const module = new VfxSoundModule(audio as any, new SoundBank(audio.read));
    system.add(module);
    const shroud = { getShroudType: ({ rx, ry }: { rx: number; ry: number }) => isRevealed(rx, ry) ? ShroudType.Explored : ShroudType.Unexplored };
    system.connect({ game: { events, getWorld: () => ({ getAllObjects: () => objects }), map, conductionTrait: {}, mapShroudTrait: { getPlayerShroud: () => shroud } }, localPlayer: player } as unknown as MatchView);
    const send = (type: EventType, event: object) => handlers.get(type)?.forEach((handler) => handler(event));
    const frame = async (seconds = 1 / fps) => {
        now += seconds * 1000;
        audio.advance(seconds);
        system.update(now);
        // Files arrive between two frames.
        for (let i = 0; i < 8; i++) {
            await Promise.resolve();
        }
    };
    const run = async (seconds: number, rate = fps) => {
        for (let i = Math.round(seconds * rate); i > 0; i--) {
            await frame(1 / rate);
        }
    };
    /** A shot goes into the cell. `hurt`: who stands where, by the cell. */
    const shoot = ([rx, ry]: [number, number], { power = 200, isLightning = false, owner = enemy, hurt = [] }: { power?: number; isLightning?: boolean; owner?: object; hurt?: { cell: [number, number]; obj: any }[] } = {}) => {
        const path = createPath(size, liquid, [rx, ry]);
        const victims: ConductionVictim[] = hurt.map(({ cell, obj }) => ({ obj, damage: 20, step: path.findIndex(({ tile }) => tile.rx === cell[0] && tile.ry === cell[1]) }));
        send(EventType.Conduction, new ConductionEvent(isLightning ? undefined : { owner } as any, Coords.tile3dToWorld(rx + 0.5, ry + 0.5, 0), power, path, victims));
        return path;
    };
    const stand = ([rx, ry]: [number, number], change: object = {}) => ({
        isInfantry: () => false, isVehicle: () => true, isBuilding: () => false, isAircraft: () => false, isTechno: () => true, isSpawned: true, rules: {}, owner: enemy,
        position: { worldPosition: Coords.tile3dToWorld(rx + 0.5, ry + 0.5, 0) }, ...change,
    });
    const dispose = () => {
        system.dispose();
        quality.value = before;
        wallClock.mockRestore();
    };
    const heard = (from = 0) => audio.started.slice(from).filter(({ name }) => name.startsWith('volt'));
    /** How many are playing right now, those that already have to fade out not counted. */
    const count = () => heard().filter(({ at, seconds, rate, stoppedAt }) => at <= audio.currentTime && audio.currentTime < at + seconds / rate && stoppedAt === undefined).length;
    return { count, audio, system, module, ctx: system.ctx, speed, objects, player, enemy, send, frame, run, shoot, stand, heard, dispose, skip: (seconds: number) => now += seconds * 1000 };
}

import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { ChannelType } from '@/engine/sound/ChannelType';
import { TheaterType } from '@/engine/TheaterType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import type { Clatter } from '@/engine/vfx/core/VfxSignals';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { AudioOutput, Playback, WavFile } from '@/engine/vfx/sound/AudioGate';
import { SoundBank, SynthFile } from '@/engine/vfx/sound/SoundBank';
import { UiBlips } from '@/engine/vfx/sound/UiBlips';
import { VfxSoundModule } from '@/engine/vfx/sound/VfxSoundModule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EffectsQuality, getQualityProfile, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';

interface Sound extends Playback {
    name: string;
    channel: ChannelType;
    volume: number;
    pan: number;
    delay: number;
    rate: number;
    loop: boolean;
}
/** Stands in for the audio system: notes down what is played and lets it end in time. */
class FakeAudio implements AudioOutput {
    readonly sounds: Sound[] = [];
    /** Seconds */
    now = 0;
    isMissing = false;
    /** Accepts sounds but never plays them, as a browser before the first click. */
    isBlocked = false;
    get last(): Sound {
        return this.sounds[this.sounds.length - 1];
    }
    get live(): string[] {
        return this.sounds.filter((sound) => sound.isPlaying()).map(({ name }) => name).sort();
    }
    get loops(): string[] {
        return this.sounds.filter((sound) => sound.loop && sound.isPlaying()).map(({ name }) => name).sort();
    }
    playWavFile(file: WavFile, channel: ChannelType, volume: number, pan: number, delayMs: number, rate: number, loop: boolean): Playback {
        if (this.isMissing) {
            throw new Error('not initialized');
        }
        const end = this.now + delayMs / 1000 + (file as SynthFile).seconds / rate;
        const name = (file as any).seed.split(':')[0];
        let stopped = false;
        const sound: Sound = {
            name, channel, volume, pan, delay: delayMs / 1000, rate, loop,
            isPlaying: () => !stopped && (loop || this.isBlocked || this.now < end),
            stop: () => stopped = true,
            setVolume: (value) => sound.volume = value,
            setPan: (value) => sound.pan = value,
        };
        this.sounds.push(sound);
        return sound;
    }
}
const bank = new SoundBank();
const systems: VfxSystem[] = [];
let clock = 1000;
const wallClock = spyOn(performance, 'now').mockImplementation(() => clock);
const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    systems.splice(0).forEach((system) => system.dispose());
    expect(errors).toHaveBeenCalledTimes(0);
});
afterAll(() => {
    wallClock.mockRestore();
    errors.mockRestore();
});

function createModule({ connected = false, isRevealed = () => true }: { connected?: boolean; isRevealed?: (x: number, z: number) => boolean } = {}) {
    const audio = new FakeAudio();
    const speed = { value: 2 };
    const settings = {
        weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const system = new VfxSystem({
        map: createMap(4).map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: createScene(), speed, settings,
    });
    systems.push(system);
    const module = new VfxSoundModule(connected ? undefined : audio, bank);
    system.add(module);
    if (connected) {
        module.connect({ sound: { audioSystem: audio }, isRevealed } as unknown as VfxWorld);
    }
    const { ctx } = system;
    const run = (seconds: number, fps = 60) => {
        for (let i = Math.round(seconds * fps); i > 0; i--) {
            clock += 1000 / fps;
            audio.now += 1 / fps;
            system.update(clock);
        }
    };
    const clatter = (change: Partial<Clatter> = {}) =>
        ctx.signals.clatter.emit({ x: 0, y: 0, z: 0, speed: 600, material: 'metal', surface: Surface.Hard, ...change });
    run(1 / 60);
    return { audio, module, system, ctx, speed, settings, run, clatter, played: () => audio.sounds.map(({ name }) => name) };
}

describe('single sounds', () => {
    test('fit the material and the ground', () => {
        const { ctx, audio, run, clatter } = createModule();
        const hear = (change: Partial<Clatter>) => {
            const before = audio.sounds.length;
            clatter(change);
            run(0.6);
            return audio.sounds.slice(before).map(({ name }) => name);
        };
        expect(hear({})).toEqual(['metalOnStone']);
        expect(hear({ surface: Surface.Grass })).toEqual(['metalOnSoil']);
        expect(hear({ material: 'brass', surface: Surface.Rock })).toEqual(['brassOnStone']);
        expect(hear({ material: 'brass', surface: Surface.Soil })).toEqual(['brassOnSoil']);
        expect(hear({ material: 'glass' })).toEqual(['glass']);
        expect(hear({ material: 'flesh', surface: Surface.Sand })).toEqual(['flesh']);
        expect(hear({ surface: Surface.Sand })).toEqual(['sandPuff']);
        expect(hear({ surface: Surface.Water })).toEqual(['splashSmall']);
        expect(hear({ speed: 60 })).toEqual([]);
        const surface = { dig: () => { }, scorch: () => { }, spill: () => { }, press: () => { }, reliefAt: () => 0, bloodAt: () => 0 };
        ctx.terrain.install({ ...surface, waterAt: () => 5, snowAt: () => 0 });
        expect(hear({ material: 'stone' })).toEqual(['splashSmall']);
        ctx.terrain.install({ ...surface, waterAt: () => 0, snowAt: () => 0.9 });
        expect(hear({ material: 'stone' })).toEqual(['snowPuff']);
    });

    test('come for splashes, reloading and very big explosions', () => {
        const { ctx, run, played } = createModule();
        const place = { x: 0, y: 0, z: 0 };
        ctx.signals.splash.emit({ ...place, size: 0.7 });
        ctx.signals.splash.emit({ ...place, size: 2.5 });
        ctx.signals.reload.emit({ ...place, heavy: false });
        ctx.signals.reload.emit({ ...place, heavy: true });
        ctx.signals.blast.emit({ ...place, power: 1, kind: 'electric' });
        run(1);
        expect(played().sort()).toEqual(['breechClack', 'magazineClick', 'splashBig', 'splashSmall']);
        ctx.signals.blast.emit({ ...place, power: 3, kind: 'electric' });
        run(1);
        expect(played().slice(4)).toEqual(['rumble']);
        ctx.signals.blast.emit({ ...place, power: 12, kind: 'nuke' });
        run(1);
        expect(played().slice(5)).toEqual(['rumbleHuge', 'fire']);
    });

    test('are deeper and louder for a bigger splash', () => {
        const { audio, ctx, run } = createModule();
        for (const size of [1.7, 6, 1.7, 6, 1.7, 6]) {
            ctx.signals.splash.emit({ x: 0, y: 0, z: 0, size });
            run(1);
        }
        const mean = (kind: number, key: 'rate' | 'volume') =>
            audio.sounds.filter((_, i) => i % 2 === kind).reduce((sum, sound) => sum + sound[key], 0) / 3;
        expect(new Set(audio.sounds.map(({ name }) => name))).toEqual(new Set(['splashBig']));
        expect(mean(1, 'rate')).toBeLessThan(mean(0, 'rate'));
        expect(mean(1, 'volume')).toBeGreaterThan(mean(0, 'volume'));
    });

    test('come from their side and fade out behind the edge of the view', () => {
        const { audio, run, clatter } = createModule();
        // One tile to the right on the screen, half a view to the left, just outside and far away.
        clatter({ x: 256, z: -256 });
        run(0.5);
        clatter({ x: -900, z: 900 });
        run(0.5);
        clatter({ x: 2200, z: -2200 });
        run(0.5);
        clatter({ x: 4000, z: -4000 });
        run(0.5);
        const [near, left, outside, ...others] = audio.sounds;
        expect(others).toHaveLength(0);
        expect(near.pan).toBeGreaterThan(0.05);
        expect(near.pan).toBeLessThan(0.2);
        expect(left.pan).toBeLessThan(-0.35);
        expect(outside.pan).toBe(0.8);
        expect(outside.volume).toBeLessThan(near.volume * 0.5);
    });

    test('never come from the shroud', () => {
        const { audio, module, ctx, run, clatter } = createModule({ connected: true, isRevealed: (x) => x < 100 });
        const place = { x: 200, y: 0, z: 0 };
        clatter({ x: 200 });
        ctx.signals.splash.emit({ ...place, size: 1 });
        ctx.signals.reload.emit({ ...place, heavy: true });
        ctx.signals.blast.emit({ ...place, power: 12, kind: 'nuke' });
        ctx.signals.lightning.emit({ ...place, strength: 1 });
        module.burn(200, 0, 0, 10);
        run(2);
        expect(audio.sounds).toHaveLength(0);
        clatter({ x: 50 });
        run(0.2);
        expect(audio.sounds).toHaveLength(1);
    });

    test('are few at a time, and no kind is repeated too fast', () => {
        const { audio, run, clatter } = createModule();
        const materials = ['metal', 'brass', 'stone', 'wood', 'glass', 'flesh'] as const;
        let most = 0;
        for (let i = 0; i < 300; i++) {
            for (const material of materials) {
                clatter({ material, surface: i % 2 ? Surface.Hard : Surface.Soil, speed: 100 + (i % 7) * 150 });
            }
            run(1 / 60);
            most = Math.max(most, audio.live.length);
        }
        expect(most).toBeLessThanOrEqual(6);
        expect(most).toBeGreaterThan(3);
        const count = (name: string) => audio.sounds.filter((sound) => sound.name === name).length;
        expect(count('brassOnStone')).toBeGreaterThan(5);
        expect(count('brassOnStone')).toBeLessThan(5 / 0.07);
        expect(count('metalOnStone')).toBeLessThan(5 / 0.13);
        expect(audio.sounds.every(({ volume, channel }) => volume > 0 && volume < 0.7 && channel === ChannelType.Effect)).toBe(true);
    });

    test('are fewer on a weak device, but thunder still gets a voice', () => {
        const { audio, module, ctx, run, clatter } = createModule();
        module.onQualityChange(getQualityProfile(EffectsQuality.Minimal));
        const most = { small: 0, all: 0 };
        for (let i = 0; i < 120; i++) {
            for (const material of ['metal', 'glass', 'wood', 'flesh'] as const) {
                clatter({ material });
            }
            if (i === 60) {
                ctx.signals.lightning.emit({ x: 0, z: 0, strength: 1 });
            }
            run(1 / 60);
            most.all = Math.max(most.all, audio.live.length);
            most.small = Math.max(most.small, audio.live.filter((name) => name !== 'thunderNear').length);
        }
        expect(most.small).toBe(2);
        expect(most.all).toBeLessThanOrEqual(3);
        expect(audio.live).toContain('thunderNear');
    });

    test('are forgotten while the tab is in the background', () => {
        const { audio, run, clatter } = createModule();
        for (let i = 0; i < 5000; i++) {
            clatter({ speed: 100 + i });
        }
        clock += 60000;
        run(1);
        expect(audio.sounds).toHaveLength(0);
        clatter();
        run(0.1);
        expect(audio.sounds).toHaveLength(1);
    });
});

describe('thunder', () => {
    test('cracks for a bolt in view and rolls late for one behind the horizon', () => {
        const { audio, ctx, run } = createModule();
        ctx.signals.lightning.emit({ x: 0, z: 0, strength: 1 });
        run(1);
        ctx.signals.lightning.emit({ x: 12000, z: -12000, strength: 1 });
        run(1);
        const [near, far] = audio.sounds;
        expect([near.name, far.name]).toEqual(['thunderNear', 'thunderFar']);
        expect(near.delay).toBeLessThan(0.2);
        expect(far.delay).toBeGreaterThan(0.5);
        expect(far.volume).toBeLessThan(near.volume * 0.7);
        expect(far.pan).toBeGreaterThan(0.5);
        expect(near.channel).toBe(ChannelType.Ambient);
    });

    test('rolls in the distance during a storm, and never with the weather switched off', () => {
        const { audio, ctx, settings, run, played } = createModule();
        Object.assign(ctx.weather, { kind: WeatherKind.Storm, intensity: 1 });
        run(60, 20);
        expect(played().length).toBeGreaterThanOrEqual(2);
        expect(played().length).toBeLessThanOrEqual(5);
        expect(new Set(played())).toEqual(new Set(['thunderFar']));
        settings.weather.value = WeatherMode.Off;
        // The last thunder may still have been on its way.
        run(5, 20);
        audio.sounds.length = 0;
        ctx.signals.lightning.emit({ x: 0, z: 0, strength: 1 });
        run(60, 20);
        expect(played()).toEqual([]);
    });
});

describe('loops', () => {
    test('follow the weather, one of each kind at most', () => {
        const { audio, ctx, run } = createModule();
        const { weather, wind } = ctx;
        run(1);
        expect(audio.loops).toEqual([]);
        Object.assign(weather, { kind: WeatherKind.Rain, intensity: 0.5, rain: 0.3 });
        run(3);
        expect(audio.loops).toEqual(['rainLight']);
        const [rain] = audio.sounds;
        expect(rain.channel).toBe(ChannelType.Ambient);
        expect(rain.volume).toBeGreaterThan(0.3);
        Object.assign(weather, { kind: WeatherKind.Storm, intensity: 1, rain: 1 });
        wind.x = 600;
        run(4);
        expect(audio.loops).toEqual(['rainHeavy', 'wind']);
        Object.assign(weather, { kind: WeatherKind.Sand, rain: 0 });
        run(4);
        expect(audio.loops).toEqual(['sandHiss', 'wind']);
        Object.assign(weather, { kind: WeatherKind.Snow, snowfall: 0.8 });
        wind.x = 0;
        run(4);
        expect(audio.loops).toEqual(['snowHiss']);
        Object.assign(weather, { kind: WeatherKind.Clear, intensity: 0, snowfall: 0 });
        run(4);
        expect(audio.loops).toEqual([]);
        expect(audio.sounds.filter(({ loop }) => loop)).toHaveLength(5);
    });

    test('fade in and out in small steps', () => {
        const { audio, ctx, run } = createModule();
        const steps: number[] = [];
        let last = 0;
        const watch = (frames: number) => {
            for (let i = 0; i < frames; i++) {
                run(1 / 60);
                const volume = audio.sounds.find((sound) => sound.isPlaying())?.volume ?? 0;
                steps.push(Math.abs(volume - last));
                last = volume;
            }
        };
        ctx.weather.rain = 0.4;
        watch(180);
        expect(last).toBeGreaterThan(0.5);
        ctx.weather.rain = 0;
        watch(180);
        expect(last).toBe(0);
        expect(Math.max(...steps)).toBeLessThan(0.02);
    });

    test('stop while the match is paused and when the weather is switched off', () => {
        const { audio, ctx, speed, settings, run } = createModule();
        ctx.weather.rain = 1;
        ctx.wind.x = 600;
        run(3);
        expect(audio.loops).toEqual(['rainHeavy', 'wind']);
        speed.value = Number.EPSILON;
        run(0.4);
        expect(audio.loops).toEqual([]);
        run(5);
        expect(audio.loops).toEqual([]);
        speed.value = 2;
        run(1.5);
        expect(audio.loops).toEqual(['rainHeavy', 'wind']);
        settings.weather.value = WeatherMode.Off;
        run(0.4);
        expect(audio.live).toEqual([]);
    });

    test('and all other sounds stop at once at the end of the match', () => {
        const { audio, ctx, system, run, clatter } = createModule();
        ctx.weather.rain = 1;
        run(3);
        ctx.signals.lightning.emit({ x: 0, z: 0, strength: 1 });
        clatter();
        run(0.2);
        expect(audio.live).toEqual(['metalOnStone', 'rainHeavy', 'thunderNear']);
        system.dispose();
        expect(audio.live).toEqual([]);
    });

    test('start again when the browser ended them', () => {
        const { audio, ctx, run } = createModule();
        ctx.weather.rain = 1;
        run(2);
        for (let i = 0; i < 100; i++) {
            audio.last.stop();
            run(1 / 60);
        }
        expect(audio.sounds.length).toBeLessThan(6);
        run(3);
        expect(audio.loops).toEqual(['rainHeavy']);
        expect(audio.last.volume).toBeGreaterThan(0.5);
    });

    test('crackle where something burns, shorter in the rain', () => {
        const { audio, module, ctx, run } = createModule();
        ctx.signals.blast.emit({ x: 1200, y: 0, z: -1200, power: 1, kind: 'fire' });
        run(3);
        expect(audio.loops).toEqual(['fire']);
        expect(audio.sounds[0].pan).toBeGreaterThan(0.3);
        run(6);
        expect(audio.loops).toEqual([]);
        for (let i = 0; i < 500; i++) {
            module.burn(0, 0, 0, 6, 1);
        }
        run(2);
        expect(audio.loops).toEqual(['fire']);
        ctx.weather.rain = 1;
        run(2.5);
        expect(audio.loops).not.toContain('fire');
    });

    test('crackle on at a wreck between many small flames, but not after a usual shell', () => {
        const { audio, ctx, run } = createModule();
        const place = { x: 0, y: 0, z: 0 };
        ctx.signals.blast.emit({ ...place, power: 0.4, kind: 'shell' });
        run(1);
        expect(audio.loops).toEqual([]);
        ctx.signals.blast.emit({ ...place, power: 1, kind: 'shell' });
        for (let i = 0; i < 200; i++) {
            ctx.signals.blast.emit({ ...place, power: 0.2, kind: 'fire' });
        }
        run(9);
        expect(audio.loops).toEqual(['fire']);
        run(5);
        expect(audio.loops).toEqual([]);
    });
});

describe('audio that does not work', () => {
    test('is left alone and used as soon as it is there', () => {
        const { audio, ctx, run, clatter } = createModule();
        const attempts = spyOn(audio, 'playWavFile');
        audio.isMissing = true;
        ctx.weather.rain = 1;
        for (let i = 0; i < 600; i++) {
            clatter();
            run(1 / 60);
        }
        expect(attempts.mock.calls.length).toBeLessThan(5);
        audio.isMissing = false;
        run(5);
        expect(audio.loops).toEqual(['rainHeavy']);
        clatter();
        run(0.2);
        expect(audio.live).toContain('metalOnStone');
    });

    test('does not fill up while the browser blocks it', () => {
        const { audio, run, clatter } = createModule();
        audio.isBlocked = true;
        for (let i = 0; i < 60 * 30; i++) {
            clatter();
            clatter({ material: 'glass' });
            run(1 / 60);
        }
        expect(audio.live.length).toBeLessThanOrEqual(6);
        expect(audio.sounds.length).toBeLessThan(40);
        audio.isBlocked = false;
        run(5);
        clatter();
        run(0.2);
        expect(audio.live).toEqual(['metalOnStone']);
    });

    test('that says it is suspended gets nothing', () => {
        const { audio, ctx, run, clatter } = createModule();
        let isSuspended = true;
        Object.assign(audio, { isSuspended: () => isSuspended });
        ctx.weather.rain = 1;
        clatter();
        run(3);
        expect(audio.sounds).toHaveLength(0);
        isSuspended = false;
        run(1);
        expect(audio.loops).toEqual(['rainHeavy']);
    });

    test('may be missing completely', () => {
        const { system, ctx, run, clatter } = createModule();
        const module = new VfxSoundModule(undefined, new SoundBank());
        system.add(module);
        module.connect({ sound: undefined, isRevealed: () => true } as unknown as VfxWorld);
        ctx.weather.rain = 1;
        clatter();
        ctx.signals.lightning.emit({ x: 0, z: 0, strength: 1 });
        run(1);
        expect(() => system.connect({ game: { getWorld: () => ({ getAllObjects: () => [] }) } } as unknown as MatchView)).not.toThrow();
    });
});

describe('UiBlips', () => {
    test('play short sounds on the interface channel, hovering not too often', () => {
        const audio = new FakeAudio();
        const blips = new UiBlips(audio);
        blips.hover();
        blips.hover();
        clock += 100;
        blips.hover();
        blips.press();
        blips.back();
        blips.error();
        expect(audio.sounds.map(({ name }) => name)).toEqual(['hover', 'hover', 'press', 'back', 'error']);
        expect(audio.sounds.every(({ channel, loop, volume }) => channel === ChannelType.Ui && !loop && volume < 0.5)).toBe(true);
    });

    test('do nothing without audio', () => {
        const audio = new FakeAudio();
        const blips = new UiBlips(audio);
        audio.isMissing = true;
        clock += 100;
        expect(() => [blips.hover(), blips.press(), blips.back(), blips.error()]).not.toThrow();
        audio.isMissing = false;
        Object.assign(audio, { isSuspended: () => true });
        clock += 100;
        blips.hover();
        expect(audio.sounds).toHaveLength(0);
        blips.press();
        expect(audio.sounds).toHaveLength(1);
    });
});

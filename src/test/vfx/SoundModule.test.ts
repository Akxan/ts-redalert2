import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { HitMaterial } from "@/engine/vfx/combat/ImpactFx";
import { ChannelType } from '@/engine/sound/ChannelType';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { Jolt, Rolling } from '@/engine/vfx/core/Underfoot';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import type { Clatter, Strike } from '@/engine/vfx/core/VfxSignals';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { LOOP_SPECS, SINGLE_SPECS } from '@/engine/vfx/sound/levels';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { VfxSoundModule } from '@/engine/vfx/sound/VfxSoundModule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EventType } from '@/game/event/EventType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { FakeAudio, type Heard } from './fakeAudio';
import { createBuilding, createLighting, createMap, createScene, createSurface, type TileSpec } from './fixture';

const systems: VfxSystem[] = [];
let clock = 1000;
const wallClock = spyOn(performance, 'now').mockImplementation(() => clock);
const errors = spyOn(console, 'error').mockImplementation(() => { });
beforeEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));
afterEach(() => {
    systems.splice(0).forEach((system) => system.dispose());
    expect(errors).toHaveBeenCalledTimes(0);
});
afterAll(() => {
    wallClock.mockRestore();
    errors.mockRestore();
});

interface StageOptions {
    spec?: (rx: number, ry: number) => TileSpec;
    theater?: TheaterType;
    isRevealed?: (x: number, z: number) => boolean;
    /** Whether the game plays its own recordings of the surroundings. */
    hasAmbience?: boolean;
    /** Recordings of the surroundings that the player has among the files of the game. */
    recordings?: string[];
}
const SIZE = 24;
/** The middle of the view, so that all of it lies on the map. */
const MIDDLE = (SIZE / 2) * 256;
const TREE = { ...createBuilding(0), isBuilding: () => false, isTerrain: () => true, name: 'TREE01' } as GroundObject;

function createStage({ spec, theater = TheaterType.Temperate, isRevealed = () => true, hasAmbience = false, recordings = [] }: StageOptions = {}) {
    const audio = new FakeAudio();
    const speed = { value: 2 };
    const settings = {
        weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off),
    };
    const world = createMap(SIZE, spec);
    const lighting = createLighting();
    const scene = createScene();
    scene.camera.position.set(MIDDLE, 0, MIDDLE);
    // The same chances every time.
    const random = spyOn(Math, 'random').mockReturnValue(0.37);
    const system = new VfxSystem({ map: world.map, theater, lighting: lighting.source, scene, speed, settings });
    random.mockRestore();
    systems.push(system);
    let files = Promise.resolve();
    /** Nothing arrives any more until the returned function is called. */
    const holdFiles = () => {
        let release = () => { };
        files = new Promise((resolve) => release = resolve);
        return release;
    };
    const module = new VfxSoundModule(undefined, new SoundBank(async (file) => {
        await files;
        return new TextEncoder().encode(file).buffer as ArrayBuffer;
    }));
    system.add(module);
    let destroy: (event: any) => void = () => { };
    const worldSound = { hasAmbience };
    /** What the game itself plays for the effects. */
    const originals: { name: string; channel: ChannelType; volume: number; pan: number; isPlaying: boolean }[] = [];
    const sound = {
        audioSystem: audio,
        getSoundSpec: (name: string) => ({ name, volume: 30 }),
        playWithOptions: ({ name }: { name: string }, channel: ChannelType, volume: number, pan: number) => {
            if (!recordings.includes(name)) {
                return undefined;
            }
            const original = { name, channel, volume, pan, isPlaying: true };
            originals.push(original);
            return { isPlaying: () => original.isPlaying, setVolume: (value: number) => original.volume = value, stop: () => original.isPlaying = false };
        },
    };
    module.connect({
        sound, worldSound, isRevealed, onDispose: () => { },
        on: (type: EventType, handler: (event: any) => void) => type === EventType.ObjectDestroy && (destroy = handler),
        scan: { vehicles: [], infantry: [], aircraft: [], buildings: [] },
    } as unknown as VfxWorld);
    const { ctx } = system;
    /** @param watch Is called after each frame */
    const run = async (seconds: number, watch?: (time: number) => void, fps = 30) => {
        for (let i = Math.round(seconds * fps); i > 0; i--) {
            clock += 1000 / fps;
            audio.context.advance(1 / fps);
            system.update(clock);
            watch?.(audio.context.currentTime);
            await new Promise((resolve) => setImmediate(resolve));
        }
    };
    const place = { x: MIDDLE, y: 0, z: MIDDLE };
    const clatter = (change: Partial<Clatter> = {}) =>
        ctx.signals.clatter.emit({ ...place, speed: 600, material: 'metal', surface: Surface.Hard, ...change });
    /** Everything that starts while this runs. */
    const hear = async (action: () => void, seconds = 0.6): Promise<Heard[]> => {
        const before = audio.sounds.length;
        action();
        await run(seconds);
        return audio.sounds.slice(before);
    };
    /** Every sound gets a chance to be loaded. */
    const load = async () => {
        const names = Object.keys(SINGLE_SPECS) as (keyof typeof SINGLE_SPECS)[];
        for (let i = 0; i < 3; i++) {
            names.forEach((name) => (module as any).tools.voices.prepare(name));
            await run(1.5);
        }
    };
    return {
        audio, originals, module, system, ctx, speed, settings, lighting, world, scene, worldSound, place, run, clatter, hear, load, holdFiles,
        cover: (change: Partial<TerrainSurface>) => ctx.terrain.install(createSurface(change)),
        destroy: (target: object) => destroy({ target }),
        played: () => audio.sounds.map(({ name }) => name),
    };
}
const names = (sounds: Heard[]) => sounds.map(({ name }) => name);
const power = (level: number) => Math.pow(10, level / 10);
/** Sounds that are heard, without those that are just fading out to make room. */
const count = ({ live, context }: FakeAudio) => live.filter(({ source }) => source.endTime - context.currentTime > 0.09).length;

describe('pieces', () => {
    test('sound like their material and the ground they fall on', async () => {
        const { hear, clatter, cover, load } = createStage();
        await load();
        const fall = async (change: Partial<Clatter>) => names(await hear(() => clatter(change)));
        expect(['metalPlate', 'metalPipe']).toContain((await fall({}))[0]);
        expect(await fall({ surface: Surface.Grass })).toEqual(['metalSoft']);
        expect(await fall({ material: 'brass', surface: Surface.Rock })).toEqual(['brassOnStone']);
        expect(await fall({ material: 'brass', surface: Surface.Soil })).toEqual(['brassOnSoil']);
        expect(await fall({ material: 'glass' })).toEqual(['glassShards']);
        expect(await fall({ material: 'wood' })).toEqual(['woodPlank']);
        expect(await fall({ material: 'stone' })).toEqual(['stoneSmall']);
        expect(await fall({ material: 'stone', speed: 150 })).toEqual(['kickStone']);
        expect(await fall({ material: 'flesh' })).toEqual(['flesh']);
        expect(await fall({ surface: Surface.Sand })).toEqual(['sandPuff']);
        expect(await fall({ surface: Surface.Water })).toEqual(['splashSmall']);
        expect(await fall({ surface: Surface.Water, material: 'brass' })).toEqual(['drip']);
        expect(await fall({ speed: 60 })).toEqual([]);
        cover({ waterAt: () => 5 });
        expect(await fall({ material: 'stone', speed: 300 })).toEqual(['plop']);
        cover({ snowAt: () => 0.9 });
        expect(await fall({ material: 'stone' })).toEqual(['snowPuff']);
        cover({ mudAt: () => 1 });
        expect(await fall({ surface: Surface.Grass })).toEqual(['squelch']);
        expect(await fall({ material: 'stone' })).toEqual(['stoneSmall']);
    });

    test('are duller on soft ground', async () => {
        const { hear, clatter, load } = createStage();
        await load();
        const [hard] = await hear(() => clatter({ material: 'stone' }));
        const [soft] = await hear(() => clatter({ material: 'stone', surface: Surface.Grass }));
        expect(hard.tone).toBeUndefined();
        expect(soft.tone).toBeLessThan(3000);
        expect(soft.level).toBeLessThan(hard.level);
    });

    test('are heavy where something big blew up, and only there', async () => {
        const { ctx, hear, clatter, place, load, run } = createStage();
        await load();
        const rain = async (x: number) => {
            const heard: string[] = [];
            for (let i = 0; i < 40; i++) {
                heard.push(...names(await hear(() => clatter({ x, material: i % 2 ? 'stone' : 'metal' }), 0.08)));
            }
            return heard;
        };
        ctx.signals.blast.emit({ ...place, power: 3, kind: 'electric' });
        const near = await rain(MIDDLE + 200);
        expect(near).toContain('stoneBig');
        expect(near).toContain('metalHeavy');
        await run(1);
        expect(await rain(MIDDLE + 200)).not.toContain('stoneBig');
        ctx.signals.blast.emit({ ...place, power: 3, kind: 'electric' });
        const far = await rain(MIDDLE - 2200);
        expect(far).not.toContain('stoneBig');
        expect(far).not.toContain('metalHeavy');
    });

    test('that are heavy slide on over a hard ground', async () => {
        const { ctx, hear, clatter, place, load } = createStage();
        await load();
        const rain = async (material: Clatter['material'], surface: Surface) => {
            ctx.signals.blast.emit({ ...place, power: 3, kind: 'electric' });
            const heard: string[] = [];
            for (let i = 0; i < 40; i++) {
                heard.push(...names(await hear(() => clatter({ material, surface }), 0.08)));
            }
            return heard;
        };
        expect(await rain('metal', Surface.Hard)).toContain('scrapeMetal');
        expect(await rain('stone', Surface.Rock)).toContain('scrapeStone');
        expect(await rain('metal', Surface.Grass)).not.toContain('scrapeMetal');
        expect(await rain('stone', Surface.Grass)).not.toContain('scrapeStone');
    });

    test('splash by their size, and big ones take air along', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const splash = async (size: number) => (await hear(() => ctx.signals.splash.emit({ ...place, size }), 2.5))[0].name;
        expect([await splash(0.3), await splash(1), await splash(2.5), await splash(6)]).toEqual(['plop', 'splashSmall', 'splashBig', 'splashHuge']);
        const big = await hear(() => {
            for (let i = 0; i < 20; i++) {
                ctx.signals.splash.emit({ ...place, size: 3 });
            }
        }, 1.5);
        const bubbles = big.find(({ name }) => name === 'bubbles')!;
        expect(bubbles.startTime - big[0].startTime).toBeGreaterThan(0.3);
    });

    test('come from a weapon that is loaded, the ground after a big explosion and a house that falls down', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        expect(names(await hear(() => ctx.signals.reload.emit({ ...place, heavy: false })))).toEqual(['magazineClick']);
        expect(names(await hear(() => ctx.signals.reload.emit({ ...place, heavy: true })))).toEqual(['breechClack']);
        expect(names(await hear(() => ctx.signals.blast.emit({ ...place, power: 1, kind: 'electric' })))).toEqual([]);
        expect(names(await hear(() => ctx.signals.blast.emit({ ...place, power: 3, kind: 'electric' })))).toEqual(['rumble']);
        expect(names(await hear(() => ctx.signals.blast.emit({ ...place, power: 12, kind: 'nuke' })))).toContain('rumbleHuge');
        // Its walls are heard when they come down, not with the blow.
        const house = names(await hear(() => ctx.signals.blast.emit({ ...place, power: 0.9, kind: 'building' })));
        expect(house).not.toContain('gravelSpill');
        expect(names(await hear(() => ctx.signals.downfall.emit({ ...place, what: 'house', fabric: 'concrete', size: 1, seconds: 1 }), 3)).length).toBeGreaterThan(0);
    });
});

describe('weapons', () => {
    test('sound by what they hit and how hard', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const strike = async (material: Strike['material'], force: number, isBlocked = false) =>
            (await hear(() => ctx.signals.strike.emit({ ...place, material, force, isBlocked })))[0];
        const degrees = async (material: Strike['material']) => names([await strike(material, 0.1), await strike(material, 0.45), await strike(material, 0.9)]);
        expect(await degrees('metal')).toEqual(['kickMetal', 'metalPlate', 'metalHeavy']);
        expect(await degrees('stone')).toEqual(['kickStone', 'stoneSmall', 'stoneBig']);
        expect(await degrees('wood')).toEqual(['kickWood', 'woodPlank', 'woodBreak']);
        expect(await degrees('flesh')).toEqual(['flesh', 'flesh', 'flesh']);
        const [weak, hard] = [await strike('flesh', 0.05), await strike('flesh', 1)];
        expect(hard.level).toBeGreaterThan(weak.level + 3);
        expect(hard.rate).toBeLessThan(weak.rate);
        expect((await strike('metal', 0.9, true)).rate).toBeGreaterThan(1.3);
    });

    test('make hulls and walls groan, the bigger the deeper', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const creak = async (size: number) => (await hear(() => ctx.signals.creak.emit({ ...place, size }), 3))[0];
        const [tank, house] = [await creak(1), await creak(3)];
        expect(tank.name).toMatch(/groans/);
        expect(house.rate).toBeLessThan(tank.rate);
        expect(house.level).toBeGreaterThan(tank.level);
    });

    test('leave craters in which a hull knocks and earth breaks away', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const jolt = async (what: Jolt['what'], on: Jolt['on']) =>
            names(await hear(() => ctx.signals.jolt.emit({ ...place, id: 1, what, on, heft: 1, force: 1 })))[0];
        expect(await jolt('bottom', 'paved')).toBe('metalHeavy');
        expect(await jolt('bottom', 'mud')).toBe('metalSoft');
        expect(await jolt('edge', 'earth')).toBe('gravelSpill');
        expect(await jolt('grip', 'mud')).toBe('squelch');
        expect(await jolt('grip', 'rock')).toBe('scrapeStone');
    });

    test('rumble late and dull from behind the horizon, few of a barrage', async () => {
        const { audio, ctx, hear, place, load } = createStage();
        await load();
        const fire = () => ctx.signals.farAction.emit({ kind: 'gun', x: place.x - 40 * 256, z: place.z, strength: 1 });
        const { currentTime } = audio.context;
        const [gun] = await hear(fire, 4);
        expect(gun.name).toBe('rumble');
        expect(gun.startTime - currentTime).toBeGreaterThan(2);
        expect(gun.tone).toBeLessThan(400);
        const barrage: string[] = [];
        for (let i = 0; i < 9; i++) {
            barrage.push(...names(await hear(fire, 0.4)));
        }
        expect(barrage).toEqual(['rumble', 'rumble']);
    });
});
describe('single sounds', () => {
    test('come from their side and get quiet behind the edge of the view', async () => {
        const { hear, clatter, load } = createStage();
        await load();
        const at = async (offset: number) => (await hear(() => clatter({ material: 'flesh', x: MIDDLE + offset, z: MIDDLE - offset })))[0];
        const near = await at(150);
        const left = await at(-1100);
        const outside = await at(2100);
        expect(near.pan).toBeGreaterThan(0.02);
        expect(near.pan).toBeLessThan(0.2);
        expect(left.pan).toBeLessThan(-0.35);
        expect(outside.pan).toBe(0.75);
        expect(outside.level).toBeLessThan(near.level - 6);
        expect(await at(4000)).toBeUndefined();
    });

    test('are quieter when the player zooms out, but not louder close by', async () => {
        const { hear, clatter, scene, load } = createStage();
        await load();
        const mean = async () => {
            let sum = 0;
            for (let i = 0; i < 6; i++) {
                sum += (await hear(() => clatter({ material: 'flesh' }), 1))[0].level / 6;
            }
            return sum;
        };
        const usual = await mean();
        scene.camera.zoom = 0.5;
        const far = await mean();
        scene.camera.zoom = 2;
        const close = await mean();
        expect(far).toBeLessThan(usual - 4);
        expect(Math.abs(close - usual)).toBeLessThan(2.5);
    });

    test('never tell what happens under the shroud', async () => {
        const { audio, ctx, run, clatter, place, destroy, load, world } = createStage({ isRevealed: (x) => x < MIDDLE });
        await load();
        const hidden = { ...place, x: MIDDLE + 100 };
        world.place(TREE, [[SIZE / 2, SIZE / 2]], true);
        for (let i = 0; i < 20; i++) {
            clatter({ x: hidden.x });
            ctx.signals.splash.emit({ ...hidden, size: 1 });
            ctx.signals.reload.emit({ ...hidden, heavy: true });
            ctx.signals.downfall.emit({ ...hidden, what: 'house', fabric: 'concrete', size: 1, seconds: 0.2 });
            ctx.signals.shot.emit({ ...hidden, material: HitMaterial.Stone });
            ctx.signals.blast.emit({ ...hidden, power: 12, kind: 'nuke' });
            ctx.signals.fire.emit({ ...hidden, seconds: 10, size: 1 });
            ctx.signals.step.emit({ ...hidden, on: 'paved', weight: 1, speed: 300 });
            ctx.signals.roll.emit({ ...hidden, id: 1, on: 'paved', way: 'tracks', heft: 1, speed: 700, depth: 0, effort: 0.3, slip: 0 });
            destroy({ ...TREE, position: { worldPosition: hidden } });
            await run(0.1);
        }
        expect(audio.sounds).toEqual([]);
        // Everybody sees the flash in the sky, but its thunder has no side.
        ctx.signals.lightning.emit({ x: MIDDLE + 900, z: MIDDLE - 900, strength: 1 });
        await run(0.5);
        expect(audio.sounds.map(({ name, pan }) => [name, pan])).toEqual([['thunderFar', 0]]);
    });

    test('are few at a time, no kind is repeated too fast and no recording twice in a row', async () => {
        const { audio, run, clatter, load } = createStage();
        await load();
        const start = audio.sounds.length;
        const materials = ['metal', 'brass', 'stone', 'wood', 'glass', 'flesh'] as const;
        let most = 0;
        for (let i = 0; i < 240; i++) {
            for (const material of materials) {
                clatter({ material, surface: i % 2 ? Surface.Hard : Surface.Soil, speed: 100 + (i % 7) * 150 });
            }
            await run(1 / 30, () => most = Math.max(most, count(audio)));
        }
        expect(most).toBe(18);
        const sounds = audio.sounds.slice(start);
        const kinds = new Set(names(sounds));
        expect(kinds.size).toBeGreaterThan(8);
        for (const name of kinds) {
            const all = sounds.filter((sound) => sound.name === name);
            expect(all.length).toBeLessThan((8 / SINGLE_SPECS[name as keyof typeof SINGLE_SPECS].gap) * 1.4);
            all.forEach((sound, i) => expect(sound.take).not.toBe(all[i - 1]?.take));
        }
        expect(sounds.every(({ channel }) => channel === ChannelType.Effect)).toBe(true);
    });

    test('are fewer on a weak device, but thunder still gets a voice', async () => {
        const { audio, ctx, run, clatter, place, load } = createStage();
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        await load();
        let most = 0;
        for (let i = 0; i < 60; i++) {
            for (const material of ['metal', 'glass', 'wood', 'flesh', 'stone'] as const) {
                clatter({ material });
            }
            if (i === 30) {
                ctx.signals.lightning.emit({ ...place, strength: 1 });
            }
            await run(1 / 30, () => most = Math.max(most, count(audio)));
        }
        expect(most).toBeLessThanOrEqual(5);
        expect(names(audio.live)).toContain('thunderNear');
    });

    test('come in time or not at all, only thunder is worth waiting for', async () => {
        const { played, ctx, clatter, run, place, holdFiles } = createStage();
        const release = holdFiles();
        await run(0.1);
        clatter({ material: 'glass' });
        ctx.signals.lightning.emit({ ...place, strength: 1 });
        await run(0.5);
        expect(played()).toEqual([]);
        release();
        await run(1);
        expect(played()).toEqual(['thunderNear']);
    });

    test('are forgotten while the tab is in the background', async () => {
        const { audio, run, clatter, load } = createStage();
        await load();
        for (let i = 0; i < 500; i++) {
            clatter({ speed: 100 + i });
        }
        clock += 60000;
        await run(1);
        expect(audio.sounds).toHaveLength(0);
        clatter();
        await run(0.2);
        expect(audio.sounds).toHaveLength(1);
    });
});

describe('steps', () => {
    test('sound like the ground, the sole and the weight', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const step = async (on: Parameters<typeof ctx.signals.step.emit>[0]['on'], weight: number) =>
            names(await hear(() => ctx.signals.step.emit({ ...place, on, weight, speed: 300 })));
        expect(await step('sand', 1)).toEqual(['stepSand']);
        expect(await step('water', 1)).toEqual(['stepWater']);
        expect(await step('snow', 0.5)).toEqual(['stepSnow']);
        expect(await step('grass', 0.2)).toEqual(['pawSoft']);
        expect(await step('puddle', 0.2)).toEqual(['pawWater']);
        expect(await step('paved', 8)).toEqual(['mechHard']);
        expect(await step('slush', 8)).toEqual(['mechSnow']);
        expect(await step('mud', 8)).toEqual(['mechSoft', 'squelch']);
    });

    test('of a squad are an uneven patter that is not much louder than a few of them', async () => {
        const { audio, ctx, place, run, load } = createStage();
        await load();
        /** Soldiers who all put their feet down in the same frame, twice a second. */
        const march = async (count: number) => {
            const start = audio.sounds.length;
            for (let i = 0; i < 20; i++) {
                for (let n = 0; n < count; n++) {
                    ctx.signals.step.emit({ ...place, x: MIDDLE + n * 60, on: 'earth', weight: 1, speed: 300 });
                }
                await run(0.5);
            }
            // The first steps come before the crowd is noticed.
            const steps = audio.sounds.slice(start).filter(({ startTime }) => startTime > audio.context.currentTime - 8);
            return { steps, loudness: 10 * Math.log10(steps.reduce((sum, step) => sum + power(step.ownLevel), 0) / 8) };
        };
        const one = await march(1);
        const twelve = await march(12);
        expect(one.steps).toHaveLength(16);
        expect(twelve.steps.length).toBeGreaterThan(24);
        expect(twelve.steps.length).toBeLessThan(70);
        expect(twelve.loudness - one.loudness).toBeGreaterThan(0.5);
        expect(twelve.loudness - one.loudness).toBeLessThan(7);
        const pauses = twelve.steps.slice(1).map((step, i) => step.startTime - twelve.steps[i].startTime);
        const mean = pauses.reduce((sum, pause) => sum + pause, 0) / pauses.length;
        const variance = pauses.reduce((sum, pause) => sum + (pause - mean) ** 2, 0) / pauses.length;
        expect(Math.sqrt(variance) / mean).toBeGreaterThan(0.35);
    });

    test('near the middle of the view come first', async () => {
        const { ctx, hear, place, load } = createStage();
        await load();
        const heard: Heard[] = [];
        for (let i = 0; i < 50; i++) {
            const steps = await hear(() => {
                for (const offset of [0, 700, 1100]) {
                    ctx.signals.step.emit({ ...place, x: MIDDLE + offset, z: MIDDLE - offset, on: 'rock', weight: 1, speed: 300 });
                }
            }, 0.1);
            // At first nobody knows yet that a crowd is coming.
            heard.push(...i < 10 ? [] : steps);
        }
        expect(heard.length).toBeGreaterThan(15);
        expect(heard.filter(({ pan }) => pan < 0.1).length).toBeGreaterThan(heard.length * 0.75);
    });
});

describe('what rolls', () => {
    /** Units that report five times a second. */
    function createUnits(stage: ReturnType<typeof createStage>) {
        return async (seconds: number, ...units: Partial<Rolling>[]) => {
            for (let i = Math.round(seconds * 5); i > 0; i--) {
                units.forEach((unit, id) => stage.ctx.signals.roll.emit({
                    ...stage.place, id, on: 'earth', way: 'tracks', heft: 1, speed: 700, depth: 0, effort: 0.3, slip: 0, ...unit,
                }));
                await stage.run(0.2);
            }
        };
    }
    test('has one voice for all that sound alike, and stops with the last of them', async () => {
        const stage = createStage();
        const { audio, run } = stage;
        const drive = createUnits(stage);
        await drive(2, {});
        const alone = audio.find('tracksEarth')!.level;
        await drive(2, {}, {}, {}, {});
        const together = audio.find('tracksEarth')!.level;
        expect(audio.loops).toEqual(['tracksEarth']);
        expect(alone).toBeCloseTo(LOOP_SPECS.tracksEarth.level, 0);
        expect(together - alone).toBeGreaterThan(2);
        expect(together - alone).toBeLessThan(6);
        await drive(1, { on: 'grass' }, { way: 'wheels', on: 'paved' });
        expect(audio.loops).toEqual(['tracksEarth', 'wheelsPaved']);
        await run(2);
        expect(audio.loops).toEqual([]);
        expect(audio.sounds.filter(({ source }) => source.loop)).toHaveLength(2);
    });

    test('only gets quieter while a tank stops for a moment to turn', async () => {
        const stage = createStage();
        const { audio, run } = stage;
        const drive = createUnits(stage);
        await drive(2, {});
        const { level } = audio.find('tracksEarth')!;
        await run(0.5);
        expect(audio.find('tracksEarth')!.level).toBeLessThan(level - 2);
        expect(audio.find('tracksEarth')!.level).toBeGreaterThan(level - 10);
        await drive(1, {});
        expect(audio.find('tracksEarth')!.level).toBeCloseTo(level, 0);
        expect(audio.sounds.filter(({ source }) => source.loop)).toHaveLength(1);
    });

    test('changes with the ground and splashes when it drives into water', async () => {
        const stage = createStage();
        const { audio, ctx, load } = stage;
        await load();
        const drive = createUnits(stage);
        await drive(1, {});
        await drive(1.2, { on: 'puddle' });
        expect(audio.loops).toEqual(['tracksWater']);
        expect(stage.played().filter((name) => name === 'splashTrack')).toHaveLength(1);
        await drive(1.2, { on: 'snow', way: 'wheels' });
        await drive(1.2, { on: 'water', way: 'wheels' });
        expect(stage.played()).toContain('splashWheel');
        ctx.weather.wetness = 0.8;
        const wet = async (change: Partial<Rolling>) => {
            await drive(1.2, change);
            return audio.loops.filter((name) => name !== 'dripping');
        };
        expect(await wet({ on: 'paved', way: 'wheels' })).toEqual(['wheelsWet']);
        expect(await wet({ on: 'water', way: 'hover' })).toEqual(['hoverWater']);
        expect(await wet({ on: 'water', way: 'hull' })).toEqual(['hullWater']);
    });

    test('squelches when it gets going in mud, and now and then on the way', async () => {
        const stage = createStage();
        await stage.load();
        const drive = createUnits(stage);
        const squelches = () => stage.played().filter((name) => name === 'squelch').length;
        for (let i = 1; i <= 5; i++) {
            await drive(0.2, { on: 'mud' });
            // Longer than the longest pause between two of a kind.
            await stage.run(2);
            expect(squelches()).toBe(i);
        }
        await drive(10, { on: 'mud' });
        expect(squelches()).toBeGreaterThan(8);
        expect(squelches()).toBeLessThan(25);
    });

    test('is faster and louder with more speed, and has no more grounds at once than the device can take', async () => {
        const stage = createStage();
        const { audio } = stage;
        const drive = createUnits(stage);
        await drive(2, { speed: 200 });
        const slow = audio.find('tracksEarth')!;
        const [level, rate] = [slow.level, slow.rate];
        await drive(2, { speed: 900 });
        expect(audio.find('tracksEarth')!.level).toBeGreaterThan(level + 5);
        expect(audio.find('tracksEarth')!.rate).toBeGreaterThan(rate + 0.15);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        await drive(2, { speed: 900 }, { way: 'wheels', heft: 0.3 }, { way: 'hover' });
        expect(audio.loops).toEqual(['tracksEarth']);
    });

    test('drags its tracks when it turns on a hard road', async () => {
        const stage = createStage();
        await stage.load();
        const turn = async (on: Rolling['on']) => {
            const drive = createUnits(stage);
            for (let i = 0; i < 20; i++) {
                const angle = Math.floor(i / 5) * (Math.PI / 2);
                await drive(0.2, { on, x: MIDDLE + Math.cos(angle) * i * 20, z: MIDDLE + Math.sin(angle) * i * 20 });
            }
        };
        await turn('earth');
        expect(stage.played()).not.toContain('trackSqueal');
        await turn('paved');
        expect(stage.played()).toContain('trackSqueal');
    });
});

describe('weather', () => {
    test('goes over from one rain to the next without getting louder or quieter in between', async () => {
        const { audio, ctx, run } = createStage();
        const rains = ['rainSoft', 'rainSteady', 'rainStorm'] as const;
        await run(1);
        expect(audio.loops).toEqual([]);
        ctx.weather.rain = 0.2;
        await run(6);
        expect(audio.loops).toEqual(['rainSoft']);
        expect(audio.find('rainSoft')!.channel).toBe(ChannelType.Ambient);
        const steps: number[] = [];
        const sums: number[] = [];
        const loud = (name: typeof rains[number]) => Math.sqrt(power((audio.find(name)?.level ?? -90) - LOOP_SPECS[name].level));
        let last = rains.map(loud);
        for (let rain = 0.2; rain <= 1; rain += 0.002) {
            ctx.weather.rain = rain;
            await run(1 / 15, () => {
                // Each of them compared to how loud it is on its own.
                const now = rains.map(loud);
                steps.push(...now.map((level, i) => Math.abs(level - last[i])));
                sums.push(now.reduce((sum, level) => sum + level * level, 0));
                last = now;
            });
        }
        expect(audio.loops).toContain('rainStorm');
        expect(audio.loops).not.toContain('rainSoft');
        expect(Math.min(...sums)).toBeGreaterThan(0.75);
        expect(Math.max(...sums)).toBeLessThan(1.3);
        expect(Math.max(...steps)).toBeLessThan(0.03);
        ctx.weather.rain = 0;
        await run(5);
        expect(audio.loops).toEqual([]);
    });

    test('drums on roofs and in puddles in the view, and everything drips afterwards until it is dry', async () => {
        const stage = createStage({ spec: (rx) => ({ terrainType: rx < 12 ? TerrainType.Pavement : TerrainType.Clear }) });
        const { audio, ctx, run, world, cover } = stage;
        ctx.weather.rain = 0.38;
        await run(6);
        expect(audio.loops).toEqual(['rainSoft', 'rainSteady']);
        cover({ waterAt: (x) => (x < MIDDLE ? 5 : 0) });
        world.place(createBuilding(3), Array.from({ length: 36 }, (_, i) => [10 + (i % 6), 10 + Math.floor(i / 6)]), true);
        await run(8);
        expect(audio.loops).toEqual(['rainPuddles', 'rainRoof', 'rainSoft', 'rainSteady']);
        ctx.weather.rain = 0;
        ctx.weather.wetness = 1;
        await run(6);
        expect(audio.loops).toEqual(['dripping']);
        ctx.weather.wetness = 0.1;
        await run(5);
        expect(audio.loops).toEqual([]);
    });

    test('blows as strong as the wind, howls around houses in a storm and rustles in trees', async () => {
        const { audio, ctx, run, world } = createStage();
        ctx.wind.x = 180;
        await run(4);
        expect(audio.loops).toEqual(['windSoft']);
        ctx.wind.x = 600;
        await run(4);
        expect(audio.loops).toEqual(['windStrong']);
        for (let i = 6; i < 18; i++) {
            world.place(i % 2 ? TREE : createBuilding(3), Array.from({ length: 12 }, (_, n) => [i, n + 6]), true);
        }
        await run(8);
        expect(audio.loops).toEqual(['windHowl', 'windStrong', 'windTrees']);
        ctx.wind.x = 30;
        await run(4);
        expect(audio.loops).toEqual(['birdsDay']);
    });

    test('blows over snow and with sand', async () => {
        const snowy = createStage({ theater: TheaterType.Snow });
        snowy.ctx.wind.x = 300;
        await snowy.run(6);
        expect(snowy.audio.loops).toContain('windSnow');
        const { audio, ctx, run } = createStage({ theater: TheaterType.Desert });
        Object.assign(ctx.weather, { kind: WeatherKind.Sand, intensity: 1 });
        await run(4);
        expect(audio.loops).toEqual(['sandStorm']);
    });

    test('has fewer loops on a weak device', async () => {
        const { audio, ctx, run, cover } = createStage();
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        cover({ waterAt: () => 5 });
        ctx.weather.rain = 0.5;
        ctx.wind.x = 180;
        await run(6);
        expect(audio.loops).toEqual(['rainSteady']);
    });

    test('is silent when it is switched off', async () => {
        const { audio, ctx, settings, run, place } = createStage();
        Object.assign(ctx.weather, { kind: WeatherKind.Storm, intensity: 1, rain: 1 });
        ctx.wind.x = 600;
        await run(5);
        expect(audio.loops).toEqual(['rainStorm', 'windStrong']);
        settings.weather.value = WeatherMode.Off;
        await run(5);
        expect(audio.loops).toEqual([]);
        const before = audio.sounds.length;
        ctx.signals.lightning.emit({ ...place, strength: 1 });
        await run(40, undefined, 20);
        expect(audio.sounds).toHaveLength(before);
    });

    test('sends a gust that goes by with the wind once for each gust one can see', async () => {
        const { audio, ctx, run, load } = createStage();
        await load();
        const blow = async (speed: number, seconds: number) => {
            for (let i = 0; i < seconds * 30; i++) {
                ctx.wind.x += (speed - ctx.wind.x) * 0.1;
                await run(1 / 30);
            }
        };
        await blow(200, 12);
        const before = audio.sounds.filter(({ name }) => name.startsWith('gust')).length;
        await blow(330, 2);
        await blow(500, 15);
        const later = audio.sounds.length;
        await blow(800, 2);
        expect(names(audio.sounds.slice(later).filter(({ name }) => name.startsWith('gust')))).toEqual(['gustStrong']);
        const gusts = audio.sounds.filter(({ name }) => name.startsWith('gust')).slice(before);
        expect(gusts[0].name).toBe('gustSoft');
        const [{ startTime }] = gusts;
        expect(gusts[0].panAt(startTime)).toBeLessThan(-0.4);
        expect(gusts[0].panAt(startTime + 6)).toBeGreaterThan(0.4);
    });
});

describe('thunder', () => {
    test('cracks close by and comes later and lower the farther away the flash was', async () => {
        const { audio, ctx, hear, place, load } = createStage();
        await load();
        const strike = async (tiles: number) => {
            const now = audio.context.currentTime;
            const [sound] = await hear(() => ctx.signals.lightning.emit({ x: place.x + tiles * 180, z: place.z - tiles * 180, strength: 1 }), 3);
            return { ...sound, name: sound.name, level: sound.level, pan: sound.pan, channel: sound.channel, delay: sound.startTime - now };
        };
        const near = await strike(0);
        const mid = await strike(30);
        const far = await strike(60);
        expect([near.name, mid.name, far.name]).toEqual(['thunderNear', 'thunderMid', 'thunderFar']);
        expect(near.delay).toBeLessThan(0.25);
        expect(mid.delay).toBeGreaterThan(1.5);
        expect(far.delay).toBeGreaterThan(mid.delay + 0.8);
        expect(mid.level).toBeLessThan(near.level - 1.5);
        expect(far.level).toBeLessThan(mid.level - 1.5);
        expect(far.pan).toBeGreaterThan(0.4);
        expect(near.channel).toBe(ChannelType.Ambient);
    });

    test('rolls in the distance during a storm and is never the same twice in a row', async () => {
        const { audio, ctx, run } = createStage();
        Object.assign(ctx.weather, { kind: WeatherKind.Storm, intensity: 1 });
        await run(240, undefined, 20);
        const all = audio.sounds.filter(({ name }) => name === 'thunderFar');
        expect(all.length).toBeGreaterThanOrEqual(7);
        expect(all.length).toBeLessThanOrEqual(18);
        all.forEach((sound, i) => expect(sound.take).not.toBe(all[i - 1]?.take));
    });
});

describe('fires', () => {
    test('crackle by their size, from their side, until they have burnt down', async () => {
        const { audio, ctx, run, place, load } = createStage();
        await load();
        ctx.signals.fire.emit({ ...place, x: MIDDLE + 900, z: MIDDLE - 900, seconds: 8, size: 1 });
        ctx.signals.fire.emit({ ...place, x: MIDDLE - 900, z: MIDDLE + 900, seconds: 8, size: 0.3 });
        await run(3);
        expect(audio.loops).toEqual(['fireBig', 'fireSmall']);
        expect(audio.find('fireBig')!.pan).toBeGreaterThan(0.3);
        expect(audio.find('fireSmall')!.pan).toBeLessThan(-0.3);
        expect(names(audio.sounds)).toContain('ignite');
        await run(7);
        expect(audio.loops).toEqual([]);
    });

    test('burn shorter in the rain and hiss', async () => {
        const { audio, ctx, run, place, load } = createStage();
        await load();
        ctx.weather.rain = 0.9;
        for (const offset of [-900, -450, 0, 450]) {
            ctx.signals.fire.emit({ ...place, x: MIDDLE + offset, z: MIDDLE - offset, seconds: 14, size: 1.2 });
        }
        await run(4);
        expect(audio.loops).toContain('fireBig');
        expect(names(audio.sounds)).toContain('hiss');
        await run(3);
        expect(audio.loops).not.toContain('fireBig');
    });

    test('go on at a wreck between many small flames, but not after a usual shell', async () => {
        const { audio, ctx, run, place } = createStage();
        ctx.signals.blast.emit({ ...place, power: 0.4, kind: 'shell' });
        await run(1);
        expect(audio.loops).toEqual([]);
        ctx.signals.blast.emit({ ...place, power: 1, kind: 'shell' });
        for (let i = 0; i < 200; i++) {
            ctx.signals.blast.emit({ ...place, power: 0.2, kind: 'fire' });
        }
        await run(9);
        expect(audio.loops).toEqual(['fireBig']);
        await run(5);
        expect(audio.loops).toEqual([]);
    });

    test('that burn side by side are one fire', async () => {
        const { audio, ctx, run, place } = createStage();
        ctx.signals.blast.emit({ ...place, power: 1.2, kind: 'building' });
        await run(3);
        const { level } = audio.find('fireBig')!;
        for (const offset of [-200, -100, 100, 200]) {
            ctx.signals.blast.emit({ ...place, x: MIDDLE + offset, power: 0.8, kind: 'building' });
        }
        await run(3);
        expect(audio.find('fireBig')!.level).toBeCloseTo(level, 0);
        ctx.signals.fire.emit({ ...place, x: MIDDLE + 900, z: MIDDLE - 900, seconds: 20, size: 1.2 });
        await run(3);
        expect(audio.find('fireBig')!.level).toBeGreaterThan(level + 1);
    });

    test('of trees sound like wood', async () => {
        const { audio, ctx, run, place, world } = createStage();
        world.place(TREE, [[SIZE / 2, SIZE / 2]], true);
        ctx.signals.fire.emit({ ...place, seconds: 8, size: 0.8 });
        await run(2);
        expect(audio.loops).toContain('fireTrees');
        expect(audio.loops).not.toContain('fireBig');
    });
});

describe('trees', () => {
    test('crack and fall when the match fells one, nothing else does', async () => {
        const { hear, place, destroy, load } = createStage();
        await load();
        expect(names(await hear(() => destroy({ ...TREE, position: { worldPosition: place } })))).toEqual(['treeCrack', 'treeFall']);
        expect(await hear(() => destroy({ ...createBuilding(3), position: { worldPosition: place } }))).toEqual([]);
        expect(await hear(() => destroy({ ...TREE, name: 'POLE01', position: { worldPosition: place } }))).toEqual([]);
    });

    test('lose their snow or leaves when something blows up beside them', async () => {
        for (const theater of [TheaterType.Snow, TheaterType.Temperate]) {
            const { ctx, hear, place, load, world } = createStage({ theater });
            world.place(TREE, Array.from({ length: 16 }, (_, i) => [10 + (i % 4), 10 + Math.floor(i / 4)]), true);
            await load();
            const heard = names(await hear(() => ctx.signals.blast.emit({ ...place, power: 1, kind: 'electric' })));
            expect(heard).toContain(theater === TheaterType.Snow ? 'snowSlide' : 'leaves');
        }
    });
});

describe('nature', () => {
    const forest = (stage: ReturnType<typeof createStage>) => {
        for (let i = 4; i < 20; i += 2) {
            stage.world.place(TREE, Array.from({ length: 8 }, (_, n) => [i, n * 2 + 4]), true);
        }
        return stage;
    };
    const darken = ({ lighting }: ReturnType<typeof createStage>, light: number) => {
        Object.assign(lighting.color, { x: light, y: light, z: light });
        lighting.listeners.forEach((listener) => listener());
    };
    test('sings by day, is silent after an explosion and in the rain', async () => {
        const { audio, ctx, run, place } = forest(createStage());
        await run(8);
        expect(audio.loops).toEqual(['birdsDay']);
        expect(audio.find('birdsDay')!.channel).toBe(ChannelType.Ambient);
        ctx.signals.blast.emit({ ...place, power: 1, kind: 'electric' });
        await run(3);
        expect(audio.loops).toEqual([]);
        await run(14);
        expect(audio.loops).toEqual(['birdsDay']);
        ctx.weather.rain = 0.4;
        await run(8);
        expect(audio.loops).not.toContain('birdsDay');
    });

    test('chirps at night, and frogs croak after rain where there is water', async () => {
        const stage = forest(createStage({ spec: (rx) => ({ terrainType: rx < 10 ? TerrainType.Water : TerrainType.Clear }) }));
        const { audio, ctx, run } = stage;
        darken(stage, 0.4);
        await run(9);
        expect(audio.loops).toContain('crickets');
        expect(audio.loops).not.toContain('birdsDay');
        expect(audio.loops).not.toContain('frogs');
        ctx.weather.wetness = 0.9;
        await run(9);
        expect(audio.loops).toContain('frogs');
    });

    test('has the water that is in the view', async () => {
        const wet = (from: number, terrainType: TerrainType) => createStage({
            spec: (rx) => ({ terrainType: rx < from ? TerrainType.Water : rx === from ? terrainType : TerrainType.Clear }),
        });
        const sea = createStage({ spec: () => ({ terrainType: TerrainType.Water }) });
        await sea.run(9);
        expect(sea.audio.loops).toEqual(['openSea']);
        const beach = wet(12, TerrainType.Shore);
        await beach.run(9);
        expect(beach.audio.loops).toEqual(['shore']);
        const river = wet(12, TerrainType.Clear);
        await river.run(9);
        expect(river.audio.loops).toEqual(['river']);
    });

    test('leaves it to the recordings of the game where these can be heard', async () => {
        const { audio, run, worldSound } = createStage({ spec: () => ({ terrainType: TerrainType.Water }), hasAmbience: true });
        await run(9);
        expect(audio.loops).toEqual([]);
        worldSound.hasAmbience = false;
        await run(5);
        expect(audio.loops).toEqual(['openSea']);
    });

    test('takes the recordings among the files of the player first, and its own only for those that are missing', async () => {
        const stage = createStage({
            spec: (rx) => ({ terrainType: rx < 10 ? TerrainType.Water : TerrainType.Clear }), recordings: ['_Amb_River', '_Amb_BirdsTemperate1', '_Amb_BirdsTemperate2'],
        });
        const { audio, originals, ctx, run, place, speed, worldSound } = forest(stage);
        const heard = () => [...new Set(originals.filter(({ isPlaying, volume }) => isPlaying && volume > 0).map(({ name }) => name))];
        await run(0.5);
        expect(Math.max(...originals.map(({ volume }) => volume))).toBeLessThan(0.06);
        await run(9);
        expect(heard()).toEqual(['_Amb_BirdsTemperate1', '_Amb_BirdsTemperate2', '_Amb_River']);
        expect(originals.every(({ channel, volume }) => channel === ChannelType.Ambient && volume <= 0.3 * 1.2)).toBe(true);
        expect(originals.map(({ name, pan }) => [name, pan])).toEqual([['_Amb_BirdsTemperate1', -0.6], ['_Amb_BirdsTemperate2', 0.6], ['_Amb_River', -0.6], ['_Amb_River', 0.6]]);
        expect(audio.loops).toEqual([]);
        ctx.signals.blast.emit({ ...place, power: 1, kind: 'electric' });
        await run(2);
        expect(heard()).toEqual(['_Amb_River']);
        speed.value = 0.0001;
        await run(0.2);
        expect(heard()).toEqual([]);
        speed.value = 2;
        await run(0.2);
        expect(heard()).toEqual(['_Amb_River']);
        worldSound.hasAmbience = true;
        await run(9);
        expect(originals.some(({ isPlaying }) => isPlaying)).toBe(false);
        // No recordings of insects: the own ones stand in.
        worldSound.hasAmbience = false;
        darken(stage, 0.3);
        await run(9);
        expect(audio.loops).toContain('crickets');
        expect(heard()).toEqual(['_Amb_River']);
        stage.module.dispose();
        expect(heard()).toEqual([]);
    });

    test('fills the silence between two recorded waves with its own water, but only softly', async () => {
        const spec = () => ({ terrainType: TerrainType.Water });
        const [alone, below] = [createStage({ spec }), createStage({ spec, recordings: ['_Amb_OceanHeavy'] })];
        for (const { audio, run } of [alone, below]) {
            await run(12);
            expect(audio.loops).toEqual(['openSea']);
        }
        expect(below.originals.map(({ name, pan }) => [name, pan])).toEqual([-0.6, 0, 0.6].map((pan) => ['_Amb_OceanHeavy', pan]));
        const [loud, soft] = [alone, below].map(({ module }) => (module as any).nature.loops.openSea.level);
        expect(soft / loud).toBeCloseTo(0.35);
    });

    test('stands in for a recording that nobody can read, and knows the birds of a town', async () => {
        const { audio, originals, run } = forest(createStage({ theater: TheaterType.Urban, recordings: ['_Amb_BirdsPark', '_Amb_BirdsTemperate1'] }));
        await run(4);
        expect(originals.map(({ name }) => name)).toEqual(['_Amb_BirdsPark', '_Amb_BirdsPark']);
        originals[0].isPlaying = false;
        await run(8);
        expect(originals.map(({ isPlaying }) => isPlaying)).toEqual([false, false]);
        expect(audio.loops).toEqual(['birdsDay']);
    });
});

describe('messages without a place or a size', () => {
    test('take nothing away from those that follow', async () => {
        const { ctx: { signals }, hear, clatter, place, load, run } = createStage();
        await load();
        const step = { ...place, on: 'paved', weight: 1, speed: 300 } as const;
        signals.step.emit({ ...step, y: NaN });
        signals.splash.emit({ ...place, size: NaN });
        signals.blast.emit({ ...place, x: NaN, power: 1, kind: 'shell' });
        signals.roll.emit({ ...place, x: NaN, id: 1, on: 'paved', way: 'tracks', heft: 1, speed: 700, depth: 0, effort: 0.3, slip: 0 });
        signals.fire.emit({ ...place, z: NaN, seconds: 5, size: 1 });
        clatter({ speed: NaN });
        await run(0.5);
        // A piece is as heavy as the last explosions near by say.
        expect(names(await hear(() => clatter({ material: 'stone' })))).toEqual(['stoneSmall']);
        expect(names(await hear(() => signals.step.emit(step)))).toEqual(['stepPaved']);
        expect(names(await hear(() => signals.splash.emit({ ...place, size: 1 })))).toEqual(['splashSmall']);
    });

    test('and those after the end leave nothing behind', async () => {
        const { ctx: { signals }, module, place, run, audio } = createStage();
        await run(1);
        module.dispose();
        const before = audio.sounds.length;
        for (let id = 0; id < 50; id++) {
            signals.roll.emit({ ...place, id, on: 'paved', way: 'tracks', heft: 1, speed: 700, depth: 0, effort: 0.3, slip: 0 });
            signals.fire.emit({ ...place, x: place.x + 600 * id, seconds: 5, size: 1 });
        }
        expect((module as any).rolling.units.size).toBe(0);
        expect((module as any).fires.fires).toHaveLength(0);
        expect(audio.sounds).toHaveLength(before);
    });
});

describe('the whole mixture', () => {
    test('fades out while the match is paused and comes back', async () => {
        const { audio, ctx, speed, run } = createStage();
        ctx.weather.rain = 0.85;
        await run(5);
        const { level } = audio.find('rainStorm')!;
        speed.value = Number.EPSILON;
        await run(0.5);
        expect(audio.find('rainStorm')!.level).toBeLessThan(level - 40);
        await run(5);
        speed.value = 2;
        await run(5);
        expect(audio.find('rainStorm')!.level).toBeCloseTo(level, 0);
        expect(audio.sounds.filter(({ name }) => name === 'rainStorm')).toHaveLength(1);
    });

    test('makes room for the sounds of the game', async () => {
        const { audio, ctx, run } = createStage();
        ctx.weather.rain = 0.85;
        await run(6);
        const { level } = audio.find('rainStorm')!;
        audio.context.gameLevel = 0.4;
        await run(0.4);
        const ducked = audio.find('rainStorm')!.level;
        expect(ducked).toBeLessThan(level - 3);
        expect(ducked).toBeGreaterThan(level - 7);
        audio.context.gameLevel = 0;
        await run(4);
        expect(audio.find('rainStorm')!.level).toBeCloseTo(level, 0);
    });

    test('ends softly with the match', async () => {
        const { audio, ctx, system, run, clatter, place, load } = createStage();
        await load();
        ctx.weather.rain = 0.85;
        ctx.signals.fire.emit({ ...place, seconds: 20, size: 1 });
        await run(4);
        ctx.signals.lightning.emit({ ...place, strength: 1 });
        clatter();
        await run(0.3);
        expect(audio.live.length).toBeGreaterThan(3);
        const [loud] = audio.live;
        const before = loud.level;
        system.dispose();
        audio.context.advance(0.001);
        expect(loud.level).toBeGreaterThan(before - 6);
        audio.context.advance(0.2);
        expect(audio.live).toEqual([]);
    });

    test('starts by itself when the browser allows sound, without what was missed', async () => {
        const { audio, ctx, run, clatter, place } = createStage();
        audio.isMissing = true;
        ctx.weather.rain = 0.85;
        for (let i = 0; i < 30; i++) {
            clatter();
            ctx.signals.step.emit({ ...place, on: 'earth', weight: 1, speed: 300 });
            ctx.signals.fire.emit({ ...place, seconds: 20, size: 1 });
            await run(0.1);
        }
        audio.isMissing = false;
        audio.context.state = 'suspended';
        await run(1);
        expect(audio.sounds).toEqual([]);
        audio.context.state = 'running';
        await run(2);
        expect(names(audio.sounds)).toEqual(['rainStorm']);
    });

    test('starts a loop again that the browser has ended', async () => {
        const { audio, ctx, run } = createStage();
        ctx.weather.rain = 0.85;
        await run(4);
        audio.find('rainStorm')!.source.end();
        await run(4);
        expect(audio.sounds.filter(({ name }) => name === 'rainStorm')).toHaveLength(2);
        expect(audio.find('rainStorm')!.level).toBeCloseTo(LOOP_SPECS.rainStorm.level, 0);
    });
});

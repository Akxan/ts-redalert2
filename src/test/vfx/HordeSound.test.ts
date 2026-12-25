import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { statSync, existsSync } from 'node:fs';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundKey } from '@/engine/sound/SoundKey';
import { TheaterType } from '@/engine/TheaterType';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { LOOPS, SINGLES } from '@/engine/vfx/sound/horde/hordeRecordings';
import { HordeSound } from '@/engine/vfx/sound/horde/HordeSound';
import { NEEDED, getThroat } from '@/engine/vfx/sound/horde/throats';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { VfxSoundModule } from '@/engine/vfx/sound/VfxSoundModule';
import { EventType } from '@/game/event/EventType';
import { HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { HordeSignal, HordeSignalEvent, type HordeSignalData } from '@/game/horde/hordeSignals';
import { ALL_KINDS, BOSS, BRUTE, BURSTER, DOG, KIND_NAMES, RUNNER, SPITTER } from '@/game/horde/kinds';
import { ZombieLevel } from '@/game/horde/zombieOpts';
import { getHordeSound } from '@/gui/screen/game/sound/hordeSounds';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { hasGameFiles, startMatch } from '../sim/headlessMatch';
import { FakeAudio, type Heard } from './fakeAudio';
import { createLighting, createMap, createScene } from './fixture';

const systems: VfxSystem[] = [];
let clock = 1000;
const wallClock = spyOn(performance, 'now').mockImplementation(() => clock);
const errors = spyOn(console, 'error').mockImplementation(() => { }), warnings = spyOn(console, 'warn').mockImplementation(() => { });
beforeEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));
afterEach(() => {
    systems.splice(0).forEach((system) => system.dispose());
    expect(errors).toHaveBeenCalledTimes(0);
});
afterAll(() => [wallClock, errors, warnings].forEach((spy) => spy.mockRestore()));

const SIZE = 24, HALF = SIZE / 2, MIDDLE = HALF * 256;
interface Options {
    isRevealed?: (x: number, z: number) => boolean;
    /** Files that never arrive. */
    isMissing?: (file: string) => boolean;
    isHorde?: boolean;
}
/** A match against the dead in which nothing happens by itself. */
function createStage({ isRevealed = () => true, isMissing = () => false, isHorde = true }: Options = {}) {
    const audio = new FakeAudio(), speed = { value: 2 }, scene = createScene(), dead: any[] = [], listeners: [EventType, (event: any) => void][] = [], ends: (() => void)[] = [];
    scene.camera.position.set(MIDDLE, 0, MIDDLE);
    const settings = { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    const random = spyOn(Math, 'random').mockReturnValue(0.37);
    const system = new VfxSystem({ map: createMap(SIZE).map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed, settings });
    random.mockRestore();
    systems.push(system);
    const module = new VfxSoundModule(undefined, new SoundBank(async (file) => {
        if (isMissing(file)) {
            throw new Error('HTTP 404');
        }
        return new TextEncoder().encode(file).buffer as ArrayBuffer;
    }));
    system.add(module);
    const worldSound: any = {}, list = { count: 0 };
    const owner = { getOwnedObjectsByType: () => (list.count++, dead.filter(({ isSpawned }) => isSpawned)) };
    module.connect({
        sound: { audioSystem: audio, getSoundSpec: () => undefined }, worldSound, isRevealed, onDispose: (end: () => void) => ends.push(end),
        game: { hordeTrait: isHorde ? { owner } : undefined }, on: (type: EventType, handler: (event: any) => void) => listeners.push([type, handler]),
        scan: { vehicles: [], infantry: [], aircraft: [], buildings: [] },
    } as unknown as VfxWorld);
    const run = async (seconds: number, watch?: () => void, fps = 30) => {
        for (let i = Math.round(seconds * fps); i > 0; i--) {
            clock += 1000 / fps;
            audio.context.advance(1 / fps);
            system.update(clock);
            watch?.();
            await new Promise((resolve) => setImmediate(resolve));
        }
    };
    const send = (event: any) => listeners.forEach(([type, handler]) => type === event.type && handler(event));
    let id = 0;
    const enter = (name: string, rx = HALF, ry = HALF, change: object = {}) => {
        const unit = { id: ++id, name, isSpawned: true, isDestroyed: false, isMoving: false, isInfantry: () => true, position: { worldPosition: { x: rx * 256, y: 0, z: ry * 256 } }, ...change };
        dead.push(unit);
        return unit;
    };
    const tell = (signal: HordeSignal, unit?: any, more: HordeSignalData = {}, rx = HALF, ry = HALF) => send(new HordeSignalEvent(signal, unit, { rx, ry, z: 0 } as any, more));
    /** Names of what starts because of this, without those who only groan. */
    const hear = async (action: () => void, seconds = 1): Promise<Heard[]> => {
        const before = audio.sounds.length;
        action();
        await run(seconds);
        return audio.sounds.slice(before).filter(({ name }) => name.startsWith('horde/') && !/crowd|groan|growl/.test(name));
    };
    /** Everything is loaded, as after the announcement of a wave with all kinds in it. */
    const load = async () => {
        await run(0.2);
        send(new HordeEvent(HordeNews.Coming, 1, [], undefined, false, KIND_NAMES));
        await run(3);
    };
    const bite = (attacker: any, target: any, weapon = 'ZBite') => send({ type: EventType.InflictDamage, target, attacker: { obj: attacker, weapon: { rules: { name: weapon } } } });
    return { audio, module, system, dead, list, listeners, worldSound, speed, run, send, enter, tell, hear, load, bite, end: () => ends.forEach((end) => end()) };
}
const names = (sounds: Heard[]) => sounds.map(({ name }) => name.replace('horde/', '')).sort();
const groans = ({ sounds }: FakeAudio) => sounds.filter(({ name }) => /groan|growl/.test(name));

describe('the dead', () => {
    test('are not heard in other matches, and cost nothing there', async () => {
        const { listeners, audio, run, list, worldSound } = createStage({ isHorde: false });
        await run(3);
        expect(listeners.some(([type]) => [EventType.Horde, EventType.HordeSignal, EventType.InflictDamage].includes(type))).toBe(false);
        expect([list.count, worldSound.hasOwnHordeSound, audio.sounds.filter(({ name }) => name.startsWith('horde/')).length]).toEqual([0, undefined, 0]);
    });

    test('groan by chance, everyone with the voice of his kind', async () => {
        const { audio, enter, run, load } = createStage();
        await load();
        enter('ZCIVA');
        await run(40);
        const alone = groans(audio);
        expect(alone.length).toBeGreaterThan(2);
        expect(alone.length).toBeLessThan(14);
        expect(new Set(names(alone))).toEqual(new Set(['groanMan']));
        // One and the same throat, whatever he says. The mixture lets it vary by a hair.
        expect(Math.max(...alone.map(({ rate }) => rate)) / Math.min(...alone.map(({ rate }) => rate))).toBeLessThan(1.05);
        // No two of his groans follow each other with the same recording.
        expect(alone.every(({ take }, i) => !i || take !== alone[i - 1].take)).toBe(true);
    });

    test('are never a wall of noise, however many there are', async () => {
        const { audio, enter, run, load, list } = createStage();
        await load();
        for (let i = 0; i < 260; i++) {
            enter(ALL_KINDS[i % ALL_KINDS.length], HALF - 4 + (i % 17) / 2, HALF - 4 + Math.floor(i / 17) / 2);
        }
        let most = 0;
        const before = list.count;
        await run(20, () => most = Math.max(most, audio.live.filter(({ name, source }) => /groan|growl/.test(name) && !source.loop).length));
        expect(groans(audio).length).toBeGreaterThan(12);
        expect(groans(audio).length).toBeLessThan(40);
        expect(most).toBeLessThanOrEqual(5);
        // The list of all of them is only asked for when a round is over: 260 of them take six looks of a quarter of a second.
        expect(list.count - before).toBeLessThan(20);
        expect(audio.loops).toContain('horde/crowdMany');
    });

    test('murmur the louder the more of them are near, and are silent again when they are gone', async () => {
        const { audio, dead, enter, run, load } = createStage();
        const level = (name: string) => audio.find(name)?.level ?? -99;
        await load();
        for (let i = 0; i < 9; i++) {
            enter('ZCIVA', HALF + 14 + (i % 3), HALF - 14);
        }
        await run(12);
        const few = level('horde/crowdFew');
        expect(audio.loops).toContain('horde/crowdFew');
        expect(audio.loops).not.toContain('horde/crowdMany');
        expect(audio.find('horde/crowdFew')!.channel).toBe(ChannelType.Ambient);
        for (let i = 0; i < 120; i++) {
            enter('ZCIVB', HALF + 12 + (i % 5) / 2, HALF - 12);
        }
        await run(14);
        expect(level('horde/crowdMany')).toBeGreaterThan(few);
        expect(audio.find('horde/crowdMany')!.pan).toBeGreaterThan(0.1);
        dead.forEach((unit) => unit.isSpawned = false);
        await run(14);
        expect(audio.loops.filter((name) => /crowd/.test(name))).toEqual([]);
    });

    test('are not betrayed by a sound below the shroud', async () => {
        const { audio, enter, run, load, tell, send, bite } = createStage({ isRevealed: (x) => x > MIDDLE });
        await load();
        const units = Array.from({ length: 60 }, (_, i) => enter(ALL_KINDS[i % ALL_KINDS.length], HALF - 3, HALF - 3, { isMoving: true }));
        for (let i = 0; i < 17; i++) {
            tell(i, units[i], { target: units[i + 1], to: { rx: HALF - 2, ry: HALF } as any, tiles: [{ rx: HALF - 2, ry: HALF } as any], ticks: 30, radius: 2 }, HALF - 3, HALF - 3);
        }
        send(new HordeEvent(HordeNews.Risen, 1, [], units[0]));
        bite(units[0], units[3]);
        await run(8);
        expect(audio.sounds.filter(({ name }) => name.startsWith('horde/'))).toEqual([]);
    });

    test('are quieter from high above and beside the view', async () => {
        const { enter, load, tell, hear } = createStage();
        await load();
        const boss = enter('ZBOSS'), away = enter('ZBOSS', HALF + 9, HALF - 9);
        const [near] = await hear(() => tell(HordeSignal.Roar, boss), 5), [far] = await hear(() => tell(HordeSignal.Roar, away), 5);
        expect(names([near, far])).toEqual(['roarBoss', 'roarBoss']);
        expect(far.level).toBeLessThan(near.level - 3);
        expect(far.pan).toBeGreaterThan(near.pan);
        expect(near.channel).toBe(ChannelType.Effect);
    });
});

describe('what the dead do', () => {
    test('is heard with every signal', async () => {
        const { enter, load, tell, hear, run } = createStage();
        await load();
        const unit = enter('ZCIVA'), target = enter('ZSOLA', HALF + 1, HALF), to = { rx: HALF + 2, ry: HALF } as any;
        const heard = async (signal: HordeSignal, more: HordeSignalData = {}, seconds = 2) => {
            const sounds = names(await hear(() => tell(signal, unit, more), seconds));
            await run(2);
            return sounds;
        };
        expect(await heard(HordeSignal.VestHit, { target, strength: 0.5 })).toEqual(['vestClank']);
        expect(await heard(HordeSignal.VestBroken, { target })).toEqual(['snarlMan', 'vestBreak']);
        expect(await heard(HordeSignal.Leap, { to, ticks: 13 })).toEqual(['landRunner', 'leapRunner']);
        expect(await heard(HordeSignal.Scent, { target })).toEqual(['barkHound']);
        expect(await heard(HordeSignal.Spit, { target, ticks: 6 })).toEqual(['acidHit', 'spitFly', 'spitOut']);
        expect(await heard(HordeSignal.Corrode, { target, ticks: 60 })).toEqual(['acidMetal']);
        expect(await heard(HordeSignal.Burst, { radius: 2.5 })).toEqual(['burstBody']);
        expect(await heard(HordeSignal.Charge, { target, ticks: 30 })).toEqual(['bellowBrute']);
        expect(await heard(HordeSignal.Smash, { target, strength: 1 })).toEqual(['smashGround']);
        expect(await heard(HordeSignal.Throw, { target, to, ticks: 15 })).toEqual(['heaveThrow']);
        expect(await heard(HordeSignal.Land, { target })).toEqual(['heaveLand']);
        expect(await heard(HordeSignal.Roar, { radius: 9, ticks: 75 })).toEqual(['roarBoss']);
        expect(await heard(HordeSignal.Call, { tiles: [to] })).toEqual(['callBoss', 'graveOpen']);
        expect(await heard(HordeSignal.Slump, { ticks: 60 })).toEqual(['sighSlump']);
        expect(await heard(HordeSignal.Infected, { target, ticks: 60 })).toEqual(['chokeInfected']);
        // Whoever did it may be gone, and nobody may be hit.
        for (const signal of Object.values(HordeSignal).filter((value) => typeof value === 'number') as HordeSignal[]) {
            tell(signal);
        }
        await run(4);
    });

    test('goes on as long as acid and gas lie there', async () => {
        const { audio, enter, load, tell, run } = createStage();
        await load();
        tell(HordeSignal.Puddle, enter('ZSPIT'), { radius: 1.3, ticks: 90 });
        tell(HordeSignal.Gas, undefined, { radius: 2.3, ticks: 90 });
        await run(2);
        expect(audio.loops).toEqual(expect.arrayContaining(['horde/acidPool', 'horde/gasHiss']));
        await run(9);
        expect(audio.loops.filter((name) => /acid|gas/.test(name))).toEqual([]);
    });

    test('begins with teeth and claws', async () => {
        const { enter, load, bite, hear, run } = createStage();
        await load();
        const walker = enter('ZCIVA'), soldier = enter('E1', HALF + 1), tank = enter('MTNK', HALF + 1, HALF, { isInfantry: () => false });
        const many = async (target: any, attacker = walker, weapon?: string) => {
            const sounds: Heard[] = [];
            for (let i = 0; i < 12; i++) {
                sounds.push(...await hear(() => bite(attacker, target, weapon), 0.6));
            }
            return names(sounds);
        };
        const flesh = await many(soldier);
        expect(flesh.filter((name) => name === 'biteFlesh').length).toBeGreaterThan(8);
        expect(flesh.filter((name) => name === 'snarlMan').length).toBeGreaterThan(1);
        expect(flesh.filter((name) => name === 'snarlMan').length).toBeLessThan(12);
        expect(new Set(await many(tank))).toEqual(new Set(['clawMetal', 'snarlMan']));
        // The game has a sound for the bite of a dog, acid is no bite, and other people do not bite.
        expect(new Set(await many(soldier, enter('ZDOG'), 'ZFang'))).toEqual(new Set(['biteFlesh']));
        expect(await many(soldier, enter('ZSPIT'), 'ZSpit')).toEqual([]);
        expect(await many(soldier, soldier, 'M60')).toEqual([]);
        await run(1);
    });

    test('shakes the land under every step of a giant', async () => {
        const { audio, enter, load, tell, run, hear } = createStage();
        await load();
        const brute = enter('ZBRUTE', HALF, HALF, { isMoving: true });
        const walking = (await hear(() => { }, 5)).filter(({ name }) => /stepBrute/.test(name));
        expect(walking.length).toBeGreaterThan(4);
        expect(walking.length).toBeLessThan(9);
        const running = (await hear(() => tell(HordeSignal.Charge, brute, { ticks: 60 }), 3.9)).filter(({ name }) => /stepBrute/.test(name));
        expect(running.length).toBeGreaterThan(9);
        expect(Math.max(...running.map(({ level }) => level))).toBeGreaterThan(Math.max(...walking.map(({ level }) => level)));
        brute.isMoving = false;
        const before = audio.sounds.length;
        await run(3);
        expect(audio.sounds.slice(before).filter(({ name }) => /stepBrute/.test(name))).toEqual([]);
    });

    test('begins in the earth, or where somebody has fallen', async () => {
        const { enter, load, send, tell, hear } = createStage();
        await load();
        const rise = (unit: any, isBitten = false) => send(new HordeEvent(HordeNews.Risen, 1, [], unit, isBitten));
        const dug = names(await hear(() => rise(enter('ZCIVA')), 5));
        expect(dug.filter((name) => name === 'graveOpen')).toHaveLength(2);
        expect(names(await hear(() => rise(enter('ZSOLA', HALF + 4), true), 5))).toEqual(['gaspRise']);
        const fallen = enter('ZCIVB', HALF - 4);
        await hear(() => tell(HordeSignal.Slump, fallen, { ticks: 60 }), 4);
        expect(names(await hear(() => rise(enter('ZCIVB', HALF - 4)), 5))).toEqual(['gaspRise']);
    });

    test('stands still with the match', async () => {
        const { audio, enter, load, tell, run, speed } = createStage();
        await load();
        tell(HordeSignal.Leap, enter('ZRUN'), { to: { rx: HALF, ry: HALF } as any, ticks: 15 });
        await run(0.3);
        speed.value = 0;
        await run(3);
        expect(names(audio.sounds.filter(({ name }) => /Runner/.test(name) && !/groan/.test(name)))).toEqual(['leapRunner']);
        speed.value = 2;
        await run(1.5);
        expect(names(audio.sounds.filter(({ name }) => /landRunner/.test(name)))).toEqual(['landRunner']);
    });
});

describe('the recordings of the dead', () => {
    test('take the place of a sound of the game only while they can be heard', async () => {
        const event = (signal: HordeSignal) => new HordeSignalEvent(signal, undefined, { rx: 1, ry: 1, z: 0 } as any);
        const { audio, worldSound, load, end } = createStage();
        // The browser waits for a click.
        audio.context.state = 'suspended';
        expect(getHordeSound(event(HordeSignal.Roar), worldSound)).toBeDefined();
        audio.context.state = 'running';
        await load();
        for (const signal of [HordeSignal.Scent, HordeSignal.Spit, HordeSignal.Burst, HordeSignal.Charge, HordeSignal.Roar, HordeSignal.Call]) {
            expect(getHordeSound(event(signal))).toBeDefined();
            expect(getHordeSound(event(signal), worldSound)).toBeUndefined();
        }
        // What the game has for something heavy that comes down stays.
        expect(getHordeSound(event(HordeSignal.Land), worldSound)).toBe(SoundKey.ImpactLandSound);
        end();
        expect(getHordeSound(event(HordeSignal.Roar), worldSound)).toBeDefined();
    });

    test('may be missing without any harm', async () => {
        const { audio, enter, load, tell, run, worldSound, bite, send } = createStage({ isMissing: (file) => file.startsWith('horde/') });
        await load();
        const units = ALL_KINDS.map((name, i) => enter(name, HALF - 3 + i / 2, HALF, { isMoving: true }));
        for (let i = 0; i < 17; i++) {
            tell(i, units[i % units.length], { target: units[0], ticks: 30, radius: 2, to: { rx: HALF, ry: HALF } as any, tiles: [{ rx: HALF, ry: HALF } as any] });
        }
        send(new HordeEvent(HordeNews.Risen, 1, [], units[0]));
        bite(units[0], units[1]);
        await run(6);
        expect(audio.sounds.filter(({ name }) => name.startsWith('horde/'))).toEqual([]);
        // Then the recording of the game is heard.
        expect(getHordeSound(new HordeSignalEvent(HordeSignal.Roar, undefined, {} as any), worldSound)).toBe('BearSelect');
    });

    test('are all there, and small enough', () => {
        const files = new Set([...Object.values(LOOPS).map(([file]) => file), ...Object.values(SINGLES).flat().map(([file]) => file)]);
        const paths = [...files].map((file) => new URL(`../../../public/res/sound/${file}.mp3`, import.meta.url).pathname);
        expect(paths.filter((path) => !existsSync(path))).toEqual([]);
        expect(paths.reduce((sum, path) => sum + statSync(path).size, 0)).toBeLessThan(4.1e6);
        // Every kind has a throat, and what a wave needs is known.
        expect(ALL_KINDS.filter((name) => !getThroat(name))).toEqual([]);
        expect(KIND_NAMES.flatMap((name) => NEEDED[name]).filter((name) => !(name in SINGLES))).toEqual([]);
    });
});

describe.skipIf(!hasGameFiles)('a real match against the dead', () => {
    test('is heard with all its events', async () => {
        const { game, step, spawn } = await startMatch('mp03t4.map', { zombies: { level: ZombieLevel.Hard, waves: 5, infection: true, start: 20 }, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: -2 }] } as any, {}, { starts: [{ x: 90, y: 90 }] } as any);
        const played = new Map<string, number>(), prepared = new Set<string>(), horde = game.hordeTrait;
        const sound = new HordeSound({
            ctx: { random: new VfxRandom(), ground: { mapY: () => 0 }, quality: { tier: EffectsQuality.High } }, desk: { context: {} }, bank: { get: () => undefined, isLost: () => false },
            voices: { play: (name: string, { x, y, z }: any) => { expect(Number.isFinite(x + y + z)).toBe(true); played.set(name, (played.get(name) ?? 0) + 1); }, prepare: (name: string) => prepared.add(name) },
            listener: { getNearness: () => 1, getOutside: () => 0, getPan: () => 0, isRevealed: () => true, height: 0 }, masking: { isHeard: () => true },
        } as any);
        sound.connect({ game, worldSound: {}, onDispose: () => { }, on: (type: EventType, handler: (event: any) => void) => game.events.subscribe((event: any) => event.type === type && handler(event)) } as unknown as VfxWorld);
        for (let i = 0; i < 8; i++) {
            spawn('E1', 0, 50 + i % 4, 50 + Math.floor(i / 4));
        }
        spawn('MTNK', 0, 54, 54);
        [...ALL_KINDS, RUNNER, DOG, SPITTER, SPITTER, BURSTER, BRUTE, BOSS].forEach((name, i) => (horde as any).raise(name, game.map.tiles.getByMapCoords(56 + i % 5, 44 + i % 7), game, false));
        const wanted = ['graveOpen', 'groanMan', 'biteFlesh', 'spitOut', 'acidHit', 'roarBoss', 'stepBrute', 'smashGround', 'vestClank'];
        for (let i = 0; i < 900 && !(prepared.size > 8 && wanted.every(name => played.has(name))); i++) {
            step(1);
            sound.update(1 / 15, 1 / 15);
        }
        expect([...played.keys()]).toEqual(expect.arrayContaining(wanted));
        expect(prepared.size).toBeGreaterThan(8);
    }, 300000);
});

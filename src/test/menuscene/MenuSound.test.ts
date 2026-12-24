import { afterEach, describe, expect, setDefaultTimeout, spyOn, test } from 'bun:test';
import { ChannelType } from '@/engine/sound/ChannelType';
import type { OriginalSounds } from '@/engine/sound/OriginalSounds';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { SoundBank } from '@/engine/vfx/sound/SoundBank';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { BattlefieldScene } from '@/gui/screen/mainMenu/backdrop/BattlefieldScene';
import { SceneEvents, type SceneEventKind } from '@/gui/screen/mainMenu/backdrop/SceneEvents';
import { SceneSurvey } from '@/gui/screen/mainMenu/backdrop/SceneSurvey';
import { getDelay, getLoudness, getPan, getTone } from '@/gui/screen/mainMenu/backdrop/sound/hearing';
import { SCENE_BOOK, type SceneSingle } from '@/gui/screen/mainMenu/backdrop/sound/levels';
import { MenuSound } from '@/gui/screen/mainMenu/backdrop/sound/MenuSound';
import { Originals } from '@/gui/screen/mainMenu/backdrop/sound/Originals';
import { LOOPS, SINGLES } from '@/gui/screen/mainMenu/backdrop/sound/recordings';
import { FakeAudio, type Heard } from '../vfx/fakeAudio';

setDefaultTimeout(120000);
const STEP = 1 / 30;
const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).toHaveBeenCalledTimes(0);
    errors.mockClear();
});
const flush = () => new Promise((resolve) => setImmediate(resolve));

/**
 * The sounds of a scene in which only happens what the test wants.
 * @param recordings What the player has himself: names of sounds of the game and of their files
 */
function createStage(recordings?: Record<string, string[]>) {
    const audio = new FakeAudio();
    const bank = new SoundBank(async (file) => new TextEncoder().encode(file).buffer as ArrayBuffer);
    const originals = recordings && new Originals({ find: (name: string) => recordings[name] ?? [] } as unknown as OriginalSounds);
    const { singles } = originals?.book ?? SCENE_BOOK;
    const sound = new MenuSound(audio, originals, bank, new VfxRandom(3));
    const events = new SceneEvents();
    const survey = new SceneSurvey();
    const scene = { events, survey: () => survey } as unknown as BattlefieldScene;
    sound.setAudible(true);
    const run = async (seconds: number) => {
        for (let i = Math.round(seconds / STEP); i > 0; i--) {
            audio.context.advance(STEP);
            sound.hear(scene, STEP);
            events.clear();
            await flush();
        }
    };
    /** Every recording is there, as after some minutes. */
    const load = async () => {
        await run(0.1);
        for (const [file] of Object.values(singles).flat()) {
            bank.preload([file], audio.context as unknown as BaseAudioContext);
        }
        await run(3);
    };
    /** What starts because of an event. */
    const hear = async (kind: SceneEventKind, column: number, distance: number, strength = 1, seconds = 0.5): Promise<Heard[]> => {
        const before = audio.sounds.length;
        events.add(kind, column, distance, strength);
        await run(seconds);
        return audio.sounds.slice(before).filter(({ source }) => !source.loop);
    };
    return { audio, sound, events, survey, run, load, hear };
}
/** Name of the kind of a sound. */
function kindOf({ source: { buffer, offset } }: Heard): SceneSingle {
    return (Object.keys(SCENE_BOOK.singles) as SceneSingle[]).find((name) => SCENE_BOOK.singles[name].some(([file, start]) => file === buffer.file && start === offset))!;
}
const loopsOf = (audio: FakeAudio) => audio.live.filter(({ source }) => source.loop).map(({ source }) => source.buffer.file.replace('menu/', '')).sort();

describe('distance', () => {
    test('makes a sound late, soft and dull', () => {
        const places = [0, 0.2, 0.45, 0.65, 1];
        const isFalling = (values: number[]) => values.every((value, i) => !i || value < values[i - 1]);
        expect(isFalling(places.map(getLoudness))).toBe(true);
        expect(isFalling(places.map((place) => getTone(place) ?? Infinity))).toBe(true);
        expect(isFalling(places.map((place) => -getDelay(place)))).toBe(true);
        expect(getDelay(0)).toBe(0);
        expect(getDelay(1)).toBeLessThanOrEqual(2);
        expect(getTone(0)).toBeUndefined();
    });

    test('never puts a sound into one ear alone', () => {
        expect(getPan(-1)).toBe(-getPan(1));
        expect(getPan(5)).toBe(getPan(1));
        expect(getPan(1)).toBeLessThan(0.9);
    });
});

describe('the recordings of the menu', () => {
    test('are all in the mixture and there in at least three variants', () => {
        for (const [name, takes] of Object.entries(SINGLES)) {
            expect(takes.length).toBeGreaterThanOrEqual(3);
            expect(SCENE_BOOK.singleSpecs[name as SceneSingle].level).toBeLessThan(-10);
        }
        for (const name of Object.keys(LOOPS)) {
            expect(SCENE_BOOK.loopSpecs[name as keyof typeof LOOPS]).toBeDefined();
        }
    });
});

describe('events of the scene', () => {
    test('sound near at hand like a blow and far away like a thump that comes later', async () => {
        const { load, hear, audio } = createStage();
        await load();
        const start = audio.context.currentTime;
        const [near] = await hear('blast', -0.5, 0.2, 1.5);
        expect(kindOf(near)).toBe('blastNear');
        expect(near.startTime - start).toBeLessThan(0.15);
        expect(near.pan).toBeLessThan(-0.2);
        const later = audio.context.currentTime;
        const far = (await hear('blast', 0.5, 1, 0.8, 2.5)).find((sound) => kindOf(sound) === 'blastFar')!;
        expect(far.startTime - later).toBeGreaterThan(1.5);
        expect(far.pan).toBeGreaterThan(0.2);
        expect(far.tone!).toBeLessThan(near.tone!);
    });

    test('use the recording with the right number of rounds', async () => {
        const { load, hear } = createStage();
        await load();
        for (const rounds of [1, 3, 6]) {
            const [burst] = await hear('rifle', 0, 0.2, rounds, 4);
            expect(burst.source.offset).toBe(SINGLES.rifle[rounds - 1][1]);
        }
        const [long] = await hear('machineGun', 0, 0, 15);
        expect(long.source.offset).toBe(SINGLES.machineGun[9][1]);
    });

    test('thunder comes after its lightning, and from the horizon later than from the ruins', async () => {
        const { load, hear, audio } = createStage();
        await load();
        const start = audio.context.currentTime;
        const [near] = await hear('lightning', 0, 0.65, 1, 3);
        expect(kindOf(near)).toBe('thunderNear');
        expect(near.startTime - start).toBeGreaterThan(0.6);
        const later = audio.context.currentTime;
        const [far] = await hear('lightning', 0, 1, 1, 6);
        expect(far.startTime - later).toBeGreaterThan(2.4);
    });

    test('a jet passes from one side to the other', async () => {
        const { load, hear } = createStage();
        await load();
        const [jet] = await hear('jet', -1, 0.4);
        const start = jet.startTime;
        expect(jet.panAt(start)).toBeLessThan(-0.5);
        expect(Math.abs(jet.panAt(start + 1.5))).toBeLessThan(0.1);
        expect(jet.panAt(start + 4)).toBeGreaterThan(0.5);
    });

    test('the guns of the player answer one after the other', async () => {
        const { load, hear } = createStage();
        await load();
        const shots = await hear('battery', -1, 1, 1, 1.5);
        expect(shots.map(kindOf)).toEqual(['gunFar', 'gunFar', 'gunFar', 'gunFar']);
        expect(new Set(shots.map(({ startTime }) => startTime.toFixed(2))).size).toBe(4);
    });

    test('blow after blow gets softer, and recovers', async () => {
        const { load, hear, run } = createStage();
        await load();
        const loud: number[] = [];
        for (let i = 0; i < 5; i++) {
            const [blast] = await hear('blast', 0, 0.2, 1.6, 0.4);
            loud.push(20 * Math.log10(blast.source.outputs.size ? (blast as any).gain.gain.value : 1));
        }
        expect(loud[4]).toBeLessThan(loud[0] - 4);
        await run(30);
        const [rested] = await hear('blast', 0, 0.2, 1.6, 0.4);
        expect(20 * Math.log10((rested as any).gain.gain.value)).toBeGreaterThan(loud[4] + 3);
    });

    test('but not those that the player has ordered', async () => {
        const { load, hear } = createStage();
        await load();
        const loudnessOf = async () => 20 * Math.log10(((await hear('blast', 0, 0.2, 1.6, 0.4)).find((sound) => kindOf(sound) === 'blastNear') as any).gain.gain.value);
        for (let i = 0; i < 5; i++) {
            await loudnessOf();
        }
        const usual = await loudnessOf();
        await hear('battery', -1, 1);
        expect(await loudnessOf()).toBeGreaterThan(usual + 3);
        expect(await loudnessOf()).toBeGreaterThan(usual + 3);
    });
});

describe('with files of the player', () => {
    test('his own recordings take the place of ours, and ours fill the gaps', async () => {
        const { load, hear, run, survey, audio } = createStage({ GrizzlyTankAttack: ['vgriatta', 'vgriattb'], KirovMoveLoop: ['vkirlo2a', 'vkirlo2b'] });
        await load();
        for (let i = 0; i < 6; i++) {
            const [shot] = await hear('tankGun', 0, 0.2, 1, 1);
            expect(['original/vgriatta', 'original/vgriattb']).toContain(shot.source.buffer.file);
        }
        const [far] = await hear('tankGun', 0, 1, 1, 2.5);
        expect(kindOf(far)).toBe('gunFar');
        const [howitzer] = await hear('howitzer', 0, 0.2);
        expect(kindOf(howitzer)).toBe('howitzerNear');
        survey.begin();
        survey.addMachine('airship', 7, 0, 0.3, 0.8, 0);
        await run(1);
        expect(loopsOf(audio)).toContain('original/KirovMoveLoop');
    });

    test('bursts that are not sorted by their rounds are taken as they come', async () => {
        const { load, hear } = createStage({ GIAttack: ['igiat1a', 'igiat1b'], ConscriptAttack: ['iconatta'] });
        await load();
        const heard = new Set<string>();
        for (let i = 0; i < 12; i++) {
            const [burst] = await hear('rifle', 0, 0.2, 6, 4);
            heard.add(burst.source.buffer.file);
        }
        expect([...heard].sort()).toEqual(['original/iconatta', 'original/igiat1a', 'original/igiat1b']);
    });
});

describe('what is there all the time', () => {
    test('follows the weather', async () => {
        const { audio, survey, run } = createStage();
        await run(1);
        expect(loopsOf(audio)).toContain('front');
        expect(loopsOf(audio).some((name) => name.startsWith('rain'))).toBe(false);
        survey.rain = 1;
        survey.wind = 34;
        await run(4);
        expect(loopsOf(audio)).toContain('rainStorm');
        expect(loopsOf(audio)).toContain('windStrong');
        survey.rain = 0;
        survey.wind = 6;
        await run(8);
        expect(loopsOf(audio)).not.toContain('rainStorm');
    });

    test('crickets fall silent after a blow and come back', async () => {
        const { audio, survey, run, hear } = createStage();
        Object.assign(survey, { darkness: 1, wind: 5 });
        await run(12);
        expect(loopsOf(audio)).toContain('crickets');
        await hear('blast', 0, 0.2, 1.8, 4);
        expect(loopsOf(audio)).not.toContain('crickets');
        await run(16);
        expect(loopsOf(audio)).toContain('crickets');
    });

    test('a tank drives by from left to right', async () => {
        const { audio, survey, run } = createStage();
        const pans: number[] = [];
        for (let column = -1.6; column < 1.6; column += 0.05) {
            survey.begin();
            survey.addMachine('tank', 1, column, 0.2, 0, 0.05);
            await run(0.2);
            const drives = audio.live.find(({ source }) => source.buffer.file === 'menu/tankDrives');
            if (drives) {
                pans.push(drives.pan);
            }
        }
        expect(pans.length).toBeGreaterThan(40);
        expect(pans[0]).toBeLessThan(-0.5);
        expect(pans[pans.length - 1]).toBeGreaterThan(0.5);
        survey.begin();
        await run(3);
        expect(loopsOf(audio).some((name) => name.startsWith('tank'))).toBe(false);
    });

    test('a plane falls in pitch while it passes', async () => {
        const { audio, survey, run } = createStage();
        const rates: number[] = [];
        for (let column = -1.4; column < 1.4; column += 0.02) {
            survey.begin();
            survey.addMachine('gunship', 101, column, 0.25, 0.7, 0.6);
            await run(1 / 30);
            const plane = audio.live.find(({ source }) => source.buffer.file === 'menu/gunship');
            if (plane) {
                rates.push(plane.rate);
            }
        }
        expect(rates[5]).toBeGreaterThan(1.01);
        expect(rates[rates.length - 1]).toBeLessThan(0.99);
    });
});

describe('the sound of a whole battle', () => {
    test('keeps to its voices in every weather and does not touch the scene', async () => {
        for (const weather of [WeatherKind.Storm, WeatherKind.Clear]) {
            const options = { width: 316, height: 285, seed: 9, weather, pinned: true, detail: 1, precipitation: 1, maxParticles: 10000, gore: true, shake: true };
            const [scene, silent] = [new BattlefieldScene(options), new BattlefieldScene(options)];
            for (const one of [scene, silent]) {
                while (!one.build(1000, () => performance.now())) {
                    // Not finished within the budget, go on.
                }
            }
            const { audio, sound } = createStage();
            let most = 0;
            for (let i = 0; i < 60 / STEP; i++) {
                scene.advance(STEP);
                silent.advance(STEP);
                audio.context.advance(STEP);
                sound.hear(scene, STEP);
                await flush();
                // Those that are fading out to make room do not count.
                most = Math.max(most, audio.live.filter(({ source }) => source.endTime - audio.context.currentTime > 0.09).length);
            }
            expect(most).toBeLessThanOrEqual(16);
            expect(audio.sounds.length).toBeGreaterThan(60);
            const pictures = [scene, silent].map((one) => {
                const picture = new Uint32Array(one.width * one.height);
                one.render(picture);
                return picture.join();
            });
            expect(pictures[0] === pictures[1]).toBe(true);
        }
    });

    test('only cuts off what is covered by something much louder', async () => {
        const { load, hear, audio } = createStage();
        await load();
        const [crow] = await hear('crows', 0, 0.2, 1, 0.1);
        for (let i = 0; i < 40; i++) {
            await hear((['rifle', 'machineGun', 'tankGun', 'flak'] as const)[i % 4], 0, 0.45, 2, 0.05);
        }
        expect(kindOf(crow)).toBe('crowsFlee');
        expect(crow.isPlaying).toBe(true);
        expect(audio.live.length).toBeLessThanOrEqual(16);
    });

    test('ends within a moment when the page is left, and comes back with it', async () => {
        const { audio, sound, survey, run } = createStage();
        survey.rain = 0.6;
        await run(3);
        expect(audio.live.length).toBeGreaterThan(1);
        sound.setAudible(false);
        await new Promise((resolve) => setTimeout(resolve, 1050));
        audio.context.advance(0.2);
        expect(audio.live).toHaveLength(0);
        await run(1);
        expect(audio.live).toHaveLength(0);
        sound.setAudible(true);
        await run(1);
        expect(audio.live.length).toBeGreaterThan(1);
    });

    test('waits for the browser without piling anything up', async () => {
        const { audio, events, run } = createStage();
        audio.context.state = 'suspended';
        for (let i = 0; i < 20; i++) {
            events.add('blast', 0, 0.2, 1.5);
            await run(0.2);
        }
        expect(audio.sounds).toHaveLength(0);
        audio.context.state = 'running';
        await run(0.2);
        expect(audio.sounds.filter(({ source }) => !source.loop)).toHaveLength(0);
    });

    test('uses the channels of the ambient sounds and of the effects', async () => {
        const { audio, load, hear } = createStage();
        await load();
        const [blast] = await hear('blast', 0, 0.2, 1.5);
        expect(blast.channel).toBe(ChannelType.Effect);
        expect(audio.live.find(({ source }) => source.buffer.file === 'menu/front')!.channel).toBe(ChannelType.Ambient);
    });
});

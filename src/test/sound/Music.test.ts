import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { Music, MusicType, type OriginalMusic } from '@/engine/sound/Music';
import { MusicDeck } from '@/engine/sound/music/MusicDeck';
import { getTitle, readPieces, type MusicPiece, type MusicUse } from '@/engine/sound/music/MusicPieces';
import { OwnMusic } from '@/engine/sound/music/OwnMusic';
import { FakeContext } from '../vfx/fakeAudio';
import { createMp3, teachMp3 } from './fakeMp3';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => {
    warnings.mockClear();
});
const flush = async () => {
    for (let i = 0; i < 8; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
};
function createPiece(id: string, use: MusicUse[], loop: [number, number] | null = [1, 9]): MusicPiece {
    return { id, title: { zh: `中文 ${id}`, en: `English ${id}` }, use, seconds: 10, loop, gain: 0 };
}
const PIECES = [
    createPiece('menu', ['menu', 'loading']), createPiece('one', ['battle'], null), createPiece('two', ['battle'], null), createPiece('three', ['battle'], null),
    createPiece('won', ['victory'], null), createPiece('lost', ['defeat'], null), createPiece('names', ['credits']),
];
/** Notes down what is played and ends it when the test wants. */
class FakeDeck {
    played: string[] = [];
    repeats = false;
    current?: string;
    end?: () => void;
    fail?: () => void;
    missing: string[] = [];
    async play({ id }: MusicPiece, repeats: boolean, onEnded: () => void, onFailed?: () => void): Promise<boolean> {
        this.fail = onFailed;
        this.played.push(id);
        this.current = id;
        this.repeats = repeats;
        this.end = this.missing.includes(id) ? undefined : onEnded;
        return !this.missing.includes(id);
    }
    stop(): void {
        this.current = undefined;
        this.end = undefined;
    }
}
interface Setting {
    pieces?: MusicPiece[] | Error;
    untilAudible?: () => Promise<void>;
    originals?: OriginalMusic;
}
function createMusic({ pieces = PIECES, untilAudible = async () => { }, originals }: Setting = {}) {
    const deck = new FakeDeck(), pauses: number[] = [];
    let seed = 7, goOn = () => { };
    const setting = { pieces };
    const own = new OwnMusic(deck as unknown as MusicDeck, {
        loadPieces: async () => {
            if (setting.pieces instanceof Error) {
                throw setting.pieces;
            }
            return setting.pieces;
        },
        wait: (millis) => {
            pauses.push(millis / 1000);
            return new Promise((resolve) => (goOn = resolve));
        },
        untilAudible, getLanguage: () => 'zh',
        random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    });
    /** Lets a pause end. */
    const endPause = async () => {
        goOn();
        await flush();
    };
    return { deck, own, music: new Music(originals, own), setting, pauses, endPause };
}
/** @param files What of the original music the player has */
function createOriginals(files: string[]) {
    const played: string[] = [];
    const ends: (() => void)[] = [];
    const specs = ['Grim', 'Rush', 'Score', 'Intro', 'Loading'].map((name) => ({ name: `THEME:${name}`, sound: name.toLowerCase(), repeat: false, normal: ['Grim', 'Rush'].includes(name) }));
    let current: string | undefined;
    const originals: OriginalMusic = {
        audioSystem: {
            playMusicFile: async (file: string, _repeat, onEnded) => {
                played.push(file);
                current = file;
                ends.push(onEnded!);
                return true;
            },
            stopMusic: () => current = undefined,
        },
        audioFiles: { get: async (filename: string) => (files.includes(filename) ? filename : undefined) },
        musicSpecs: { getAll: () => specs, getSpec: (name: string) => specs.find((spec) => spec.name === `THEME:${name[0]}${name.slice(1).toLowerCase()}`) },
    };
    return { originals, played, ends, get current() { return current; } };
}

describe('the list of our own music', () => {
    test('is read entry by entry', () => {
        const pieces = readPieces([
            { id: 'menu', title: { en: 'Night' }, use: ['menu'], seconds: 100, loop: [10, 90], gain: -1.5 },
            { id: 'broken', use: [] }, { use: ['menu'] }, null, 'text',
            { id: 'plain', use: ['battle'], seconds: 60, loop: [50, 20] },
        ]);
        expect(pieces.map(({ id }) => id)).toEqual(['menu', 'plain']);
        expect(pieces[0]).toEqual({ id: 'menu', title: { en: 'Night' }, use: ['menu'], seconds: 100, loop: [10, 90], gain: -1.5 });
        expect(pieces[1].loop).toBeNull();
        expect(pieces[1].gain).toBe(0);
        expect(() => readPieces({ menu: 1 })).toThrow();
    });

    test('gives the title in the language of the player', () => {
        const piece = createPiece('one', ['battle']);
        expect(getTitle(piece, 'zh')).toBe('中文 one');
        expect(getTitle(piece, 'fr')).toBe('English one');
        expect(getTitle({ ...piece, title: {} }, 'zh')).toBe('one');
    });
});

describe('music without the original files', () => {
    test('has a piece for every page', async () => {
        const { music, deck } = createMusic();
        const wanted: [MusicType, string][] = [
            [MusicType.Intro, 'menu'], [MusicType.Loading, 'menu'], [MusicType.Victory, 'won'], [MusicType.Defeat, 'lost'], [MusicType.Credits, 'names'], [MusicType.Score, 'menu'],
        ];
        for (const [type, id] of wanted) {
            await music.play(type);
            await flush();
            expect(deck.current).toBe(id);
            expect(deck.repeats).toBe(![MusicType.Victory, MusicType.Defeat].includes(type));
        }
    });

    test('goes on when the same page asks again', async () => {
        const { music, deck } = createMusic();
        await music.play(MusicType.Intro);
        await music.play(MusicType.Intro);
        await flush();
        expect(deck.played).toEqual(['menu']);
    });

    test('plays the battle pieces in random order, never one twice in a row and none left out', async () => {
        const { music, deck } = createMusic();
        await music.play(MusicType.Normal);
        await flush();
        for (let i = 0; i < 89; i++) {
            deck.end!();
            await flush();
        }
        expect(deck.played).toHaveLength(90);
        expect(deck.played.some((id, i) => id === deck.played[i - 1])).toBe(false);
        for (let round = 0; round < 30; round++) {
            expect(new Set(deck.played.slice(round * 3, round * 3 + 3)).size).toBe(3);
        }
        expect(new Set(deck.played.join().match(/one,two,three|one,three,two|two,one,three|two,three,one|three,one,two|three,two,one/g)).size).toBeGreaterThan(3);
    });

    test('keeps to the list when the player does not want it shuffled', async () => {
        const { music, deck } = createMusic();
        music.setShuffleMode(false);
        await music.play(MusicType.Normal);
        await flush();
        for (let i = 0; i < 4; i++) {
            deck.end!();
            await flush();
        }
        expect(deck.played).toEqual(['one', 'two', 'three', 'one', 'two']);
    });

    test('repeats the piece the player has chosen, also in the next battle', async () => {
        const { music, deck, own } = createMusic();
        await own.prepare();
        await music.selectPlaylistItem(music.getPlaylist().find(({ label }) => label === '中文 two')!);
        music.setRepeatMode(true);
        deck.end!();
        await flush();
        expect(deck.played).toEqual(['two', 'two']);
        const options = music.serializeOptions();
        const next = createMusic();
        next.music.unserializeOptions(options);
        expect(next.music.getRepeatMode()).toBe(true);
        await next.music.play(MusicType.Normal);
        await flush();
        next.deck.end!();
        await flush();
        expect(next.deck.played).toEqual(['two', 'two']);
    });

    test('ends a victory once and stays silent', async () => {
        const { music, deck } = createMusic();
        await music.play(MusicType.Victory);
        await flush();
        deck.end!();
        await flush();
        expect(deck.played).toEqual(['won']);
    });

    test('is silent where a piece is missing, and there again afterwards', async () => {
        const { music, deck } = createMusic({ pieces: [createPiece('menu', ['menu'])] });
        await music.play(MusicType.Intro);
        await flush();
        await music.play(MusicType.Normal);
        await flush();
        expect(deck.current).toBeUndefined();
        await music.play(MusicType.Intro);
        await flush();
        expect(deck.current).toBe('menu');
        expect(warnings).toHaveBeenCalledTimes(0);
    });

    test('goes on with the next battle piece when a file is missing, but not for ever when all are', async () => {
        const { deck, music, endPause } = createMusic();
        music.setShuffleMode(false);
        deck.missing.push('one');
        await music.play(MusicType.Normal);
        await flush();
        expect([deck.played, typeof deck.end]).toEqual([['one', 'two'], 'function']);
        deck.missing.push('two', 'three');
        deck.end!();
        await flush();
        expect(deck.end).toBeUndefined();
        expect(deck.played.length).toBeLessThan(12);
        deck.missing = [];
        await endPause();
        expect(typeof deck.end).toBe('function');
    });

    test('says once that there is no music at all', async () => {
        const { music, deck } = createMusic({ pieces: new Error('HTTP 404') });
        for (const type of [MusicType.Intro, MusicType.Normal, MusicType.Credits]) {
            await music.play(type);
            await flush();
        }
        expect(deck.played).toEqual([]);
        expect(music.getPlaylist()).toEqual([]);
        expect(warnings).toHaveBeenCalledTimes(1);
    });

    test('asks again for a list that did not come, after longer and longer pauses, and plays what is wanted by then', async () => {
        const { music, deck, setting, pauses, endPause } = createMusic({ pieces: new Error('HTTP 503') });
        await music.play(MusicType.Intro);
        await flush();
        for (let i = 0; i < 8; i++) {
            await endPause();
        }
        expect(pauses).toEqual([5, 10, 20, 40, 80, 160, 300, 300, 300]);
        await music.play(MusicType.Credits);
        await flush();
        setting.pieces = PIECES;
        await endPause();
        expect(deck.played).toEqual(['names']);
        expect(music.getPlaylist()).toHaveLength(PIECES.length);
        expect(warnings).toHaveBeenCalledTimes(1);
    });

    test('tries the piece of a page again until it comes, but not for a page that was left', async () => {
        const { music, deck, pauses, endPause } = createMusic();
        deck.missing.push('menu');
        await music.play(MusicType.Intro);
        await flush();
        await endPause();
        expect(deck.played).toEqual(['menu', 'menu']);
        deck.missing = [];
        await endPause();
        expect([deck.played.length, typeof deck.end, pauses]).toEqual([3, 'function', [5, 10]]);
        deck.fail!();
        await music.play(MusicType.Credits);
        await flush();
        await endPause();
        expect(deck.played).toEqual(['menu', 'menu', 'menu', 'names']);
        deck.fail!();
        await endPause();
        expect(deck.played.slice(4)).toEqual(['names']);
    });

    test('waits for the first click and then plays what is wanted by then', async () => {
        let wake = () => { };
        const awake = new Promise<void>((resolve) => wake = resolve);
        const { music, deck } = createMusic({ untilAudible: () => awake });
        await music.play(MusicType.Intro);
        await music.play(MusicType.Normal);
        await music.play(MusicType.Credits);
        await flush();
        expect(deck.played).toEqual([]);
        wake();
        await flush();
        expect(deck.played).toEqual(['names']);
    });
});

describe('music with the original files', () => {
    test('is the original one wherever there is one, in the list it comes first', async () => {
        const set = createOriginals(['grim.mp3', 'rush.mp3', 'score.mp3', 'intro.mp3']);
        const { music, deck, own } = createMusic({ originals: set.originals });
        await own.prepare();
        expect(music.getPlaylist().map(({ name }) => name)).toEqual(['THEME:Grim', 'THEME:Rush', ...PIECES.map(({ id }) => `own:${id}`)]);
        for (const type of [MusicType.Intro, MusicType.Normal, MusicType.Victory, MusicType.Defeat, MusicType.Score]) {
            await music.play(type);
        }
        await flush();
        expect(set.played).toEqual(['intro.mp3', 'grim.mp3', 'score.mp3', 'score.mp3', 'score.mp3']);
        expect(deck.played).toEqual([]);
        await music.play(MusicType.Normal);
        set.ends[set.ends.length - 1]();
        await flush();
        expect(set.played.slice(-2)).toEqual(['grim.mp3', 'rush.mp3']);
    });

    test('is ours only for what is missing, and never both at once', async () => {
        const set = createOriginals(['intro.mp3']);
        const { music, deck } = createMusic({ originals: set.originals });
        await music.play(MusicType.Credits);
        await flush();
        expect(deck.current).toBe('names');
        await music.play(MusicType.Intro);
        await flush();
        expect(set.current).toBe('intro.mp3');
        expect(deck.current).toBeUndefined();
        await music.play(MusicType.Loading);
        await flush();
        expect(set.current).toBeUndefined();
        expect(deck.current).toBe('menu');
    });

    test('changes between both kinds in the list of the player', async () => {
        const set = createOriginals(['grim.mp3', 'rush.mp3']);
        const { music, deck, own } = createMusic({ originals: set.originals });
        await own.prepare();
        const list = music.getPlaylist();
        await music.selectPlaylistItem(list[1]);
        expect(set.current).toBe('rush.mp3');
        expect(music.getCurrentPlaylistItem()).toBe(list[1]);
        await music.selectPlaylistItem(list[2]);
        await flush();
        expect(set.current).toBeUndefined();
        expect(deck.current).toBe('menu');
        expect(music.getCurrentPlaylistItem()).toBe(list[2]);
        music.stopPlaying();
        expect(deck.current).toBeUndefined();
        expect(music.getCurrentPlaylistItem()).not.toBe(list[2]);
    });
});

describe('the deck', () => {
    function createDeck(files: Record<string, ArrayBuffer | Promise<ArrayBuffer>>) {
        const context = new FakeContext();
        teachMp3(context);
        const channel = context.createGain();
        const deck = new MusicDeck(() => channel as unknown as AudioNode, async (id) => {
            const file = await files[id];
            if (!file) {
                throw new Error('HTTP 404');
            }
            return file;
        });
        /** Loudness with which the sources reach the channel. */
        const volumes = (time: number) => context.sources.filter((source) => source.startTime <= time && source.endTime > time)
            .map((source) => ([...([...source.outputs][0] as any).outputs][0] as any).gain.at(time) as number);
        return { context, deck, volumes };
    }

    test('lets one piece go over into the next within two seconds', async () => {
        const { context, deck, volumes } = createDeck({ menu: createMp3(900), one: createMp3(900) });
        await deck.play({ ...createPiece('menu', ['menu']), gain: -6 }, true, () => { });
        await flush();
        expect(volumes(context.currentTime + 0.1)[0]).toBeLessThan(0.05);
        context.advance(5);
        expect(volumes(context.currentTime)).toEqual([expect.closeTo(0.501, 3)]);
        await deck.play(createPiece('one', ['battle'], null), false, () => { });
        await flush();
        const [old, young] = volumes(context.currentTime + 1);
        expect(old).toBeCloseTo(0.25, 2);
        expect(young).toBeCloseTo(0.5, 1);
        expect(volumes(context.currentTime + 2.2)).toEqual([1]);
    });

    test('plays only the last of several wishes', async () => {
        let deliver: (file: ArrayBuffer) => void = () => { };
        const slow = new Promise<ArrayBuffer>((resolve) => deliver = resolve);
        const { context, deck } = createDeck({ slow, menu: createMp3(300) });
        const first = deck.play(createPiece('slow', ['menu']), true, () => { });
        await deck.play(createPiece('menu', ['menu']), true, () => { });
        await flush();
        const known = context.sources.length;
        deliver(createMp3(300));
        await first;
        await flush();
        expect(context.sources.length).toBe(known);
    });

    test('gets silent and says it once when a file is missing or broken, and plays it when it is there', async () => {
        const files: Record<string, ArrayBuffer> = { menu: createMp3(900), broken: new TextEncoder().encode('<html>').buffer as ArrayBuffer };
        const { context, deck, volumes } = createDeck(files);
        await deck.play(createPiece('menu', ['menu']), true, () => { });
        await flush();
        context.advance(3);
        for (const id of ['broken', 'missing', 'broken', 'missing']) {
            await deck.play(createPiece(id, ['battle']), true, () => { });
        }
        await flush();
        expect(volumes(context.currentTime + 2.1)).toEqual([]);
        expect(warnings).toHaveBeenCalledTimes(2);
        files.missing = createMp3(900);
        expect(await deck.play(createPiece('missing', ['battle']), true, () => { })).toBe(true);
        await flush();
        expect(volumes(context.currentTime + 2.1)).toHaveLength(1);
    });
});

import { expect, test } from 'bun:test';
import { IniFile } from '@/data/IniFile';
import { UI_SOUNDS } from '@/engine/sound/uiRecordings';
import { LOOPS, SINGLES } from '@/engine/vfx/sound/recordings';
import { LOOPS as STORM_LOOPS, SINGLES as STORM_SINGLES } from '@/engine/vfx/sound/stormRecordings';
import { LOOPS as MENU_LOOPS, SINGLES as MENU_SINGLES } from '@/gui/screen/mainMenu/backdrop/sound/recordings';
import { FAMILIES } from '@/tools/sound/recordingNames';
import { explainSound, listGameSounds, listMusic, listRecordings, readDialogs, sortCards, type SoundCard } from '@/tools/sound/soundCatalog';
import { SOUND_GROUPS } from '@/tools/sound/soundNames';
import { SoundPlayer, type Playable } from '@/tools/sound/SoundPlayer';
import { readPeaks, readWavInfo } from '@/tools/sound/wave';
/** A WAV file of one channel with two bytes per sample. */
function createWav(samples: readonly number[], rate = 22050, extra: readonly number[] = []): Uint8Array {
    const bytes = new Uint8Array(44 + extra.length + samples.length * 2), view = new DataView(bytes.buffer);
    const write = (at: number, text: string) => [...text].forEach((letter, i) => bytes[at + i] = letter.charCodeAt(0));
    write(0, 'RIFF');
    view.setUint32(4, bytes.length - 8, true);
    write(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    bytes.set(extra, 36);
    const at = 36 + extra.length;
    write(at, 'data');
    view.setUint32(at + 4, samples.length * 2, true);
    samples.forEach((sample, i) => view.setInt16(at + 8 + i * 2, sample, true));
    return bytes;
}
const find = (cards: readonly SoundCard[], owner: string) => cards.find((card) => card.owner === owner);
test('a WAV file tells its length and whether there is anything to hear', () => {
    expect(readWavInfo(createWav(new Array(2205).fill(0)))).toEqual({ seconds: 0.1, isSilent: true });
    expect(readWavInfo(createWav([...new Array(4409).fill(0), 3]))).toEqual({ seconds: 0.2, isSilent: false });
    // A packed sound says in a chunk of its own how many samples it becomes.
    const fact = [...'fact'].map((letter) => letter.charCodeAt(0)).concat(4, 0, 0, 0, 0x22, 0x56, 0, 0);
    expect(readWavInfo(createWav([5, 6], 22050, fact)).seconds).toBe(1);
    expect(readWavInfo(new Uint8Array(3))).toEqual({ seconds: 0, isSilent: true });
});
test('a file inside a larger one is read from its own start', () => {
    const wav = createWav([0, 9, 0]), all = new Uint8Array(wav.length + 7);
    all.set(wav, 7);
    expect(readWavInfo(all.subarray(7)).isSilent).toBe(false);
});
test('the picture of a sound holds the loudest sample of every column, of all channels', () => {
    const left = Float32Array.from([0, 0.5, -0.75, 0.25, 0, 0, 0, 0]), right = Float32Array.from([0, 0, 0, 0, 0, -1.5, 0, 0.125]);
    expect([...readPeaks([left], 0, 8, 4)]).toEqual([0.5, 0.75, 0, 0]);
    expect([...readPeaks([left, right], 0, 8, 4)]).toEqual([0.5, 0.75, 1, 0.125]);
    expect([...readPeaks([left], 2, 4, 2)]).toEqual([0.75, 0.25]);
    expect([...readPeaks([], 0, 0, 2)]).toEqual([0, 0]);
});
test('names of sound.ini say who is heard and when', () => {
    expect(explainSound('RocketeerSelect')).toMatchObject({ group: 'voices', use: expect.arrayContaining(['选中']) });
    expect(explainSound('GrizzlyTankAttack')?.group).toBe('weapons');
    expect(explainSound('NobodyKnowsThis')).toBeUndefined();
});
test('sounds are gathered by who is heard, silent ones are spoken lines', () => {
    const files = [{ name: 'irocsea', seconds: 0.1, isSilent: true }, { name: 'irocseb', seconds: 0.1, isSilent: true }, { name: 'irocatta', seconds: 0.8, isSilent: false }, { name: 'zzz', seconds: 1, isSilent: false }];
    const specs = [{ name: 'RocketeerSelect', sounds: ['irocsea', 'IROCSEB', 'irocsea'] }, { name: 'RocketeerAttack', sounds: ['irocatta'] }, { name: 'MyModBigBang', sounds: ['zzz'] }];
    const cards = listGameSounds(files, specs, 'zh', (id) => `<${id}>`), voices = cards.filter(({ group }) => group === 'voices'), silent = voices.flatMap(({ lines }) => lines).find(({ entries }) => entries[0].needsOriginal);
    expect(silent?.entries.map(({ code, number, needsOriginal }) => [code, number, needsOriginal])).toEqual([['irocsea', 1, true], ['irocseb', 2, true]]);
    // Both can be found by the file, by the name of the game and in both languages.
    expect(silent?.entries[1].words).toContain('irocseb RocketeerSelect');
    expect(find(cards, '其他')?.lines).toMatchObject([{ use: 'My Mod Big Bang', entries: [{ code: 'zzz' }] }]);
    expect(cards.flatMap(({ lines }) => lines.flatMap(({ entries }) => entries))).toHaveLength(4);
});
test('the player\'s own files bring the words of the announcer', () => {
    const ini = new IniFile('[DialogList]\n1=EVA_Ready\n2=EVA_Mission\n[EVA_Ready]\nText=Construction complete\nAllied=ceva001\nRussian=csof001\n[EVA_Mission]\nText=Hello\nAllied=m1\nRussian=m1\n');
    const dialogs = readDialogs(ini), files = ['ceva001', 'csof001', 'm1'].map((name) => ({ name, seconds: 1, isSilent: false }));
    expect([...dialogs.keys()].sort()).toEqual(['ceva001', 'csof001', 'm1']);
    const cards = listGameSounds(files, [], 'en', (id) => id, dialogs);
    expect(cards.map(({ owner, group, lines }) => [owner, group, lines[0].use])).toEqual([
        ['Announcer (Allied)', 'voices', 'Construction complete'], ['Announcer (Soviet)', 'voices', 'Construction complete'], ['Mission Dialogue', 'voices', 'Hello'],
    ]);
});
test('every recording of our own has a name in both languages and is listed once', () => {
    const tables = { match: { ...LOOPS, ...SINGLES }, storm: { ...STORM_LOOPS, ...STORM_SINGLES }, menu: { ...MENU_LOOPS, ...MENU_SINGLES }, keys: UI_SOUNDS };
    const kinds = Object.values(tables).flatMap((table) => Object.keys(table)), named = new Set(FAMILIES.flatMap(({ uses }) => Object.keys(uses)));
    expect(kinds.filter((kind) => !named.has(kind))).toEqual([]);
    for (const { owner, uses } of FAMILIES) {
        for (const [zh, en] of [owner, ...Object.values(uses)]) {
            expect(zh).toMatch(/[\u4e00-\u9fff]/);
            expect(en).not.toMatch(/[\u4e00-\u9fff]/);
        }
    }
    const cards = listRecordings(tables, 'zh'), ids = cards.flatMap(({ lines }) => lines.flatMap(({ entries }) => entries.map(({ id }) => id)));
    expect(new Set(ids).size).toBe(ids.length);
    expect(find(cards, '其他录音')).toBeUndefined();
    // A new one without a name is still there.
    expect(find(listRecordings({ match: { brandNew: ['a.mp3', 0, 1, -20] as any } }, 'en'), 'Other Recordings')?.lines[0]).toMatchObject({ use: 'brandNew' });
});
test('cards stand in the order of the tabs', () => {
    const card = (group: SoundCard['group'], owner: string): SoundCard => ({ group, owner, isOwn: false, lines: [] });
    expect(sortCards([card('voices', 'a'), card('weapons', 'b'), card('nature', 'c'), card('weapons', 'd')]).map(({ owner }) => owner)).toEqual(['b', 'd', 'c', 'a']);
    expect(SOUND_GROUPS.at(-1)).toBe('voices');
    expect(listMusic([], 'zh')).toEqual([]);
});
/** Just enough of the Web Audio API to see what the player asks of it. */
class FakeContext {
    currentTime = 0;
    state = 'running';
    isClosed = false;
    readonly destination = {};
    readonly sources: { started?: number[]; stopped?: number; onended?: () => void }[] = [];
    createGain() {
        return { gain: { value: 1, setTargetAtTime() { } }, connect: (next: unknown) => next };
    }
    createBufferSource() {
        const source = { connect: (next: unknown) => next, start: (...times: number[]) => source.started = times, stop: (at: number) => source.stopped = at } as any;
        this.sources.push(source);
        return source;
    }
    async decodeAudioData(data: ArrayBuffer) {
        return { duration: data.byteLength, sampleRate: 1, numberOfChannels: 1, getChannelData: () => new Float32Array(data.byteLength).fill(0.5) };
    }
    async close() {
        this.isClosed = true;
    }
}
function createPlayer() {
    const contexts: FakeContext[] = [], player = new SoundPlayer(1, () => {
        const context = new FakeContext();
        contexts.push(context);
        return context as unknown as AudioContext;
    });
    return { contexts, player };
}
const sound = (file: string, seconds = 10, rest: Partial<Playable> = {}): Playable => ({ file, load: async () => new ArrayBuffer(seconds), ...rest });
test('all sounds go through one context, and the last one stops when the next begins', async () => {
    const { contexts, player } = createPlayer();
    expect(contexts).toHaveLength(0);
    await player.play(sound('a'));
    await player.play(sound('b', 20, { start: 4, seconds: 8 }), 0.25);
    expect(contexts).toHaveLength(1);
    const [{ sources }] = contexts;
    expect(sources[0].stopped).toBeGreaterThan(0);
    expect(sources[1].started).toEqual([0, 6, 6]);
    expect(sources[1].stopped).toBeUndefined();
    contexts[0].currentTime = 2;
    expect(player.share).toBe(0.5);
    // The end of the first one, which comes late, says nothing about the second.
    sources[0].onended?.();
    expect(player.isPlaying).toBe(true);
    sources[1].onended?.();
    expect(player.isPlaying).toBe(false);
    player.dispose();
    expect(contexts[0].isClosed).toBe(true);
});
test('a slow file does not drown what has been asked for since', async () => {
    const { contexts, player } = createPlayer();
    let arrive = (_: ArrayBuffer) => { };
    const slow = player.play(sound('slow', 1, { load: () => new Promise((resolve) => arrive = resolve) }));
    const part = await player.play(sound('quick'));
    arrive(new ArrayBuffer(5));
    expect(await slow).toBeUndefined();
    expect(part?.seconds).toBe(10);
    expect(contexts[0].sources).toHaveLength(1);
});
test('a file is decoded once while it is kept, long ones make room', async () => {
    const { player } = createPlayer();
    let loads = 0;
    const counted = (file: string, seconds: number) => sound(file, seconds, { load: async () => (loads++, new ArrayBuffer(seconds)) });
    await player.play(counted('a', 100));
    await player.play(counted('a', 100));
    expect(loads).toBe(1);
    await player.play(counted('b', 200));
    await player.play(counted('a', 100));
    expect(loads).toBe(3);
});

import { describe, expect, test } from 'bun:test';
import { WavFile } from '@/data/WavFile';
import { OriginalSounds } from '@/engine/sound/OriginalSounds';
import { SoundControl, type SoundSpecs } from '@/engine/sound/SoundSpecs';
import { Originals } from '@/gui/screen/mainMenu/backdrop/sound/Originals';
import { LOUDNESS, toWave } from '@/gui/screen/mainMenu/backdrop/sound/originalWave';

const RATE = 22050;
/** A file as in the archives of the game, only not compressed. */
function createWave(samples: ArrayLike<number>, bits: 8 | 16 = 16): Uint8Array {
    const bytes = bits / 8;
    const data = new DataView(new ArrayBuffer(44 + samples.length * bytes));
    const write = (at: number, text: string) => [...text].forEach((letter, i) => data.setUint8(at + i, letter.charCodeAt(0)));
    write(0, 'RIFF');
    data.setUint32(4, 36 + samples.length * bytes, true);
    write(8, 'WAVEfmt ');
    [16, 1 | (1 << 16), RATE, RATE * bytes, bytes | (bits << 16)].forEach((value, i) => data.setUint32(16 + i * 4, value, true));
    write(36, 'data');
    data.setUint32(40, samples.length * bytes, true);
    for (let i = 0; i < samples.length; i++) {
        bits === 8 ? data.setUint8(44 + i, 128 + samples[i] * 127) : data.setInt16(44 + i * 2, samples[i] * 32767, true);
    }
    return new Uint8Array(data.buffer);
}
const createTone = (seconds: number, loudness: number, frequency = 1000) =>
    Float64Array.from({ length: Math.round(seconds * RATE) }, (_, i) => loudness * Math.sin((2 * Math.PI * frequency * i) / RATE));
function readSamples(wave: ArrayBuffer): Int16Array {
    expect(new DataView(wave).getUint32(24, true)).toBe(RATE);
    expect(new DataView(wave).getUint32(40, true)).toBe(wave.byteLength - 44);
    return new Int16Array(wave, 44);
}
const getPeak = (samples: Int16Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0) / 32768;

describe('the original recordings', () => {
    const specs = new Map([
        ['Shot', { sounds: ['a', 'b', 'gone', 'a'], control: new Set([SoundControl.Random]) }],
        ['Motor', { sounds: ['up', 'one', 'two', 'down'], control: new Set([SoundControl.Loop, SoundControl.Attack, SoundControl.Decay]) }],
        ['Nothing', { sounds: ['gone'], control: new Set() }],
    ]);
    const files = new Map(['a', 'b', 'up', 'one', 'two', 'down'].map((name) => [name + '.wav', new WavFile(createWave(createTone(0.1, 0.5)))]));
    const sounds = new OriginalSounds(files, { getSpec: (name: string) => specs.get(name) } as unknown as SoundSpecs);

    test('are those that exist, without the beginning and the end of a loop', () => {
        expect(sounds.find('Shot')).toEqual(['a', 'b']);
        expect(sounds.find('Motor')).toEqual(['one', 'two']);
        expect(sounds.find('Nothing')).toEqual([]);
        expect(sounds.find('Unknown')).toEqual([]);
        expect([sounds.has('Shot'), sounds.has('Nothing')]).toEqual([true, false]);
    });

    test('come into the scene as single waves, the pieces of a loop as one', async () => {
        const own: Record<string, string[]> = { GrandCannonAttack: ['a'], KirovMoveLoop: ['one', 'two'] };
        const originals = new Originals({ find: (name: string) => own[name] ?? [], read: (name: string) => sounds.read(name) } as unknown as OriginalSounds);
        const [[shot]] = originals.book.singles.howitzerNear;
        const [motor] = originals.book.loops.airship;
        expect(originals.has(shot) && originals.has(motor)).toBe(true);
        expect(originals.has(originals.book.singles.tankGunNear[0][0])).toBe(false);
        expect(readSamples(await originals.read(shot))).toHaveLength(0.1 * RATE);
        expect(readSamples(await originals.read(motor))).toHaveLength(0.2 * RATE);
    });
});

describe('the common loudness', () => {
    test('is the same for loud and soft recordings, and for old ones with 8 bit', () => {
        const peaks = [0.9, 0.05].map((loudness) => getPeak(readSamples(toWave([createWave(createTone(1, loudness))], false))));
        const old = getPeak(readSamples(toWave([createWave(createTone(1, 0.5), 8)], false)));
        expect(peaks[1]).toBeCloseTo(peaks[0], 2);
        expect(old).toBeCloseTo(peaks[0], 2);
        // A tone of this height counts a little more than its power.
        expect(20 * Math.log10(peaks[0] / Math.SQRT2)).toBeCloseTo(LOUDNESS, -1);
    });

    test('counts where a single sound is loudest, and the whole of a loop', () => {
        const blow = new Float64Array(4 * RATE);
        blow.set(createTone(0.2, 0.5));
        const single = getPeak(readSamples(toWave([createWave(blow)], false)));
        const loop = getPeak(readSamples(toWave([createWave(blow)], true)));
        expect(20 * Math.log10(loop / single)).toBeCloseTo(13, 0);
    });
});

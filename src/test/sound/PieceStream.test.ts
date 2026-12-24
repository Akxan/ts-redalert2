import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { FRAME, Mp3Frames } from '@/engine/sound/music/Mp3Frames';
import { PieceStream } from '@/engine/sound/music/PieceStream';
import { FakeContext } from '../vfx/fakeAudio';
import { DELAY, RATE, createMp3, mixAt, sampleAt, teachMp3 } from './fakeMp3';

setDefaultTimeout(60000);
const flush = () => new Promise((resolve) => setImmediate(resolve));

async function playPiece(count: number, loop: [number, number] | null, seconds: number, { shift = 0, step = 0.5 } = {}) {
    const context = new FakeContext();
    teachMp3(context, { shift });
    const output = context.createGain();
    const ends: number[] = [];
    const errors: unknown[] = [];
    const stream = new PieceStream(new Mp3Frames(new Uint8Array(createMp3(count))), output as unknown as AudioNode, {
        loop, onEnded: () => ends.push(context.currentTime), onError: (error) => errors.push(error),
    });
    stream.start();
    await flush();
    for (let time = 0; time < seconds; time += step) {
        for (let i = 0; i < 4; i++) {
            await flush();
        }
        context.advance(step);
    }
    return { context, stream, ends, errors, start: Math.round(context.sources[0].startTime * RATE) };
}
/** Samples of the piece that should be heard so many samples after its start. */
function whereIs(sample: number, loop: [number, number] | null): number {
    if (!loop) {
        return sample;
    }
    const [from, to] = loop.map((second) => Math.round(second * RATE));
    return sample < to ? sample : from + ((sample - to) % (to - from));
}

describe('the frames of an MP3 file', () => {
    test('are found behind the title, without the tag of the encoder', () => {
        const frames = new Mp3Frames(new Uint8Array(createMp3(100)));
        expect(frames.count).toBe(100);
        expect(frames.rate).toBe(RATE);
        expect(frames.delay).toBe(DELAY);
        expect(new DataView(frames.slice(7, 9)).getUint32(200)).toBe(7);
        expect(frames.slice(7, 9).byteLength).toBe(2 * 417);
        expect(frames.slice(98, 500).byteLength).toBe(2 * 417);
    });

    test('are found without a tag, too', () => {
        const frames = new Mp3Frames(new Uint8Array(createMp3(10, false)));
        expect(frames.count).toBe(10);
        expect(frames.delay).toBe(DELAY);
    });

    test('are missing in anything else', () => {
        expect(() => new Mp3Frames(new TextEncoder().encode('<!doctype html><title>404</title>'))).toThrow();
        expect(() => new Mp3Frames(new Uint8Array(0))).toThrow();
    });
});

describe('a piece of music', () => {
    const count = 1100;
    const length = (count * FRAME - DELAY) / RATE;

    test.each([[0], [1105], [-529]])('goes on without a gap or a click, also in a loop and with a decoder that is off by %i samples', async (shift) => {
        const loop: [number, number] = [4.2, 26.6];
        const { context, errors, start } = await playPiece(count, loop, 75, { shift });
        expect(errors).toEqual([]);
        const [from, to] = loop.map((second) => Math.round(second * RATE));
        let worst = 0;
        const check = (sample: number) => {
            const intoRound = sample < to ? sample : from + ((sample - to) % (to - from));
            const isAtJoint = to - intoRound < 400 || (sample >= to && intoRound - from < 400);
            if (!isAtJoint) {
                worst = Math.max(worst, Math.abs(mixAt(context.sources, start + sample) - sampleAt(whereIs(sample, loop))));
            }
        };
        for (let sample = 0; sample < 70 * RATE; sample += 331) {
            check(sample);
        }
        // Where one part takes over from the other every sample counts.
        for (const { startTime } of context.sources.slice(1)) {
            const at = Math.round(startTime * RATE) - start;
            for (let sample = Math.max(0, at - 50); sample < Math.min(70 * RATE, at + 700); sample++) {
                check(sample);
            }
        }
        expect(worst).toBeLessThan(1e-4);
        expect(context.sources.length).toBeGreaterThan(8);
    });

    test('ends once when it does not repeat', async () => {
        const { context, ends, start } = await playPiece(count, null, 40);
        expect(ends).toHaveLength(1);
        expect(ends[0]).toBeGreaterThan(length);
        expect(ends[0]).toBeLessThan(length + 1);
        const last = Math.round((length - 0.1) * RATE);
        expect(mixAt(context.sources, start + last)).toBeCloseTo(sampleAt(last), 4);
        expect(context.sources.length).toBe(Math.ceil(length / 9));
    });

    test('decodes only what is needed soon', async () => {
        const { context } = await playPiece(count, null, 2);
        expect(context.decoded.length).toBeLessThanOrEqual(2);
    });

    test('goes on after a long pause of the page', async () => {
        const { context, errors } = await playPiece(count, [4.2, 26.6], 80, { step: 20 });
        expect(errors).toEqual([]);
        for (let i = 0; i < 4; i++) {
            await flush();
        }
        context.advance(1);
        const { currentTime } = context;
        expect(context.sources.some(({ startTime, endTime }) => startTime <= currentTime && endTime > currentTime)).toBe(true);
    });

    test('is silent after its fade and never comes back', async () => {
        const { context, stream, ends } = await playPiece(count, [4.2, 26.6], 5);
        stream.stop(2);
        const known = context.sources.length;
        context.advance(1.9);
        expect(context.sources.some(({ endTime }) => endTime > context.currentTime)).toBe(true);
        context.advance(0.2);
        await flush();
        expect(context.sources.some(({ endTime }) => endTime > context.currentTime)).toBe(false);
        context.advance(60);
        await flush();
        expect(context.sources.length).toBe(known);
        expect(ends).toEqual([]);
    });

    test('reports a part that cannot be decoded', async () => {
        const context = new FakeContext();
        context.sampleRate = RATE;
        (context as any).decodeAudioData = async () => {
            throw new Error('Unable to decode audio data');
        };
        const errors: unknown[] = [];
        const stream = new PieceStream(new Mp3Frames(new Uint8Array(createMp3(50))), context.createGain() as unknown as AudioNode, {
            loop: null, onEnded: () => { }, onError: (error) => errors.push(error),
        });
        stream.start();
        await flush();
        expect(errors).toHaveLength(1);
        expect(context.sources).toHaveLength(0);
    });
});

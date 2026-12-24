import { describe, expect, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { SoundBank, SynthFile } from '@/engine/vfx/sound/SoundBank';
import { LOOPS, SINGLES } from '@/engine/vfx/sound/sounds';
import { backBlip, errorBlip, hoverBlip, pressBlip } from '@/engine/vfx/sound/synth/blips';
import { Wave, type Recipe } from '@/engine/vfx/sound/synth/Wave';
import { encodeWav } from '@/engine/vfx/sound/synth/wav';

function compute(recipe: Recipe, seed: string): Wave {
    const work = recipe(VfxRandom.fromName(seed));
    if (work instanceof Wave) {
        return work;
    }
    for (; ;) {
        const { done, value } = work.next();
        if (done) {
            return value;
        }
    }
}
function measure({ samples }: Wave) {
    let peak = 0, sum = 0, square = 0, steepest = 0;
    for (let i = 0; i < samples.length; i++) {
        peak = Math.max(peak, Math.abs(samples[i]));
        sum += samples[i];
        square += samples[i] ** 2;
        steepest = Math.max(steepest, Math.abs(samples[i] - samples[Math.max(0, i - 1)]));
    }
    return { peak, offset: sum / samples.length, rms: 20 * Math.log10(Math.sqrt(square / samples.length)), steepest };
}
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const singles: [string, Recipe][] = Object.entries(SINGLES).flatMap(([name, { recipe, variants }]) =>
    range(variants).map((variant): [string, Recipe] => [`${name}:${variant}`, recipe]));
const loops = Object.entries(LOOPS).map(([name, { recipe }]): [string, Recipe] => [`${name}:0`, recipe]);
const blips: [string, Recipe][] = [['hover', hoverBlip], ['press', pressBlip], ['back', backBlip], ['error', errorBlip]];

describe('synthesized sounds', () => {
    test.each([...singles, ...loops, ...blips])('%s has a clean level', (name, recipe) => {
        const wave = compute(recipe, name);
        expect(wave.samples.every(Number.isFinite)).toBe(true);
        const { peak, offset, rms } = measure(wave);
        expect(peak).toBeGreaterThan(0.45);
        expect(peak).toBeLessThanOrEqual(0.91);
        expect(Math.abs(offset)).toBeLessThan(0.006);
        expect(rms).toBeGreaterThan(-27);
        expect(rms).toBeLessThan(-10);
    });

    test.each([...singles, ...blips])('%s starts and ends without a click', (name, recipe) => {
        const { samples, rate, looped } = compute(recipe, name);
        expect(looped).toBe(false);
        expect(Math.abs(samples[0])).toBeLessThan(0.02);
        expect(Math.max(...samples.subarray(-10).map(Math.abs))).toBeLessThan(0.08);
        expect(samples.length / rate).toBeLessThan(6.5);
    });

    test.each(loops)('%s goes on without a seam', (name, recipe) => {
        const wave = compute(recipe, name);
        const { samples, rate, looped } = wave;
        const size = samples.length;
        expect(looped).toBe(true);
        expect(size / rate).toBeGreaterThanOrEqual(4);
        // The joint is as smooth as the sound is everywhere else.
        expect(Math.abs(samples[0] - samples[size - 1])).toBeLessThan(measure(wave).steepest / 3);
        const level = (from: number) => {
            const piece = range(rate / 5).map((i) => samples[(from + i + size) % size]);
            return Math.sqrt(piece.reduce((sum, sample) => sum + sample ** 2, 0) / piece.length);
        };
        expect(Math.abs(Math.log2(level(0) / level(-rate / 5)))).toBeLessThan(1);
    });

    test('are the same for the same name and differ between variants', () => {
        const { recipe } = SINGLES.metalOnStone;
        const first = compute(recipe, 'metalOnStone:0');
        expect(compute(recipe, 'metalOnStone:0').samples).toEqual(first.samples);
        expect(compute(recipe, 'metalOnStone:1').samples).not.toEqual(first.samples);
    });
});

describe('Wave', () => {
    test('lets what runs over the end of a loop go on at its start', () => {
        const ring = Wave.loop(1000, 1).strike(0.95, 200, 0.05, 1);
        expect(ring.samples.subarray(0, 100).some((sample) => Math.abs(sample) > 0.1)).toBe(true);
        expect(ring.samples.subarray(500, 900).every((sample) => sample === 0)).toBe(true);
        const line = Wave.single(1000, 1).strike(0.95, 200, 0.05, 1).mix(ring, 1, 2);
        expect(line.samples.subarray(0, 900).every((sample) => sample === 0)).toBe(true);
    });

    test('a low pass keeps low tones and removes high ones', () => {
        const level = (frequency: number) => measure(Wave.single(22050, 0.5).strike(0, frequency, 5, 1).filter('low', 500)).rms;
        expect(level(100)).toBeGreaterThan(-4);
        expect(level(5000)).toBeLessThan(-35);
    });
});

describe('WAV files', () => {
    test('have a header that fits the samples', () => {
        const wave = new Wave(11025, new Float32Array([0, 1, -1, 0.5, 7]), false);
        const view = new DataView(encodeWav(wave));
        const text = (at: number) => String.fromCharCode(...range(4).map((i) => view.getUint8(at + i)));
        expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
        expect(view.getUint32(4, true)).toBe(view.byteLength - 8);
        expect([20, 22, 32, 34].map((at) => view.getUint16(at, true))).toEqual([1, 1, 1, 8]);
        expect([16, 24, 28, 40].map((at) => view.getUint32(at, true))).toEqual([16, 11025, 11025, 5]);
        // An odd number of bytes is padded.
        expect(view.byteLength).toBe(50);
        expect(range(5).map((i) => view.getUint8(44 + i))).toEqual([128, 255, 1, 192, 255]);
    });

    test('are computed in small parts, one per frame, and only once', () => {
        const bank = new SoundBank();
        const { recipe } = LOOPS.wind;
        expect(bank.get('wind', recipe)).toBeUndefined();
        expect(bank.get('brass', SINGLES.brassOnSoil.recipe)).toBeUndefined();
        let frames = 0;
        while (!bank.get('wind', recipe)) {
            bank.update();
            expect(bank.get('brass', SINGLES.brassOnSoil.recipe)).toBeUndefined();
            expect(++frames).toBeLessThan(20);
        }
        expect(frames).toBeGreaterThan(3);
        // A short one is computed in one frame and turned into a file in the next.
        bank.update();
        expect(bank.get('brass', SINGLES.brassOnSoil.recipe)).toBeUndefined();
        bank.update();
        expect(bank.get('brass', SINGLES.brassOnSoil.recipe)).toBeDefined();
        expect(bank.get('wind', recipe)).toBe(bank.get('wind', recipe)!);
    });

    test('hand out copies, because a browser empties the buffer it decodes', () => {
        const file = new SynthFile(SINGLES.wood.recipe, 'wood:0');
        const data = file.getData();
        expect(file.seconds).toBeGreaterThan(0.05);
        structuredClone(data, { transfer: [data] });
        expect(data.byteLength).toBe(0);
        expect(file.getData().byteLength).toBeGreaterThan(500);
    });
});

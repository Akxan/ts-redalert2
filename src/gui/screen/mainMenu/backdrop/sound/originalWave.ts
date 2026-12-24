import { WaveFile } from "@ra2web/wavefile";
/** Loudness in dB that all originals get, on the scale of `recordings`. So low that no peak has to be cut off. */
export const LOUDNESS = -24;
/** A single sound is as loud as where it is loudest for so many blocks. */
const BLOCK_SECONDS = 0.05;
const BLOCKS = 4;
/** Turns the pieces of one recording into a single wave with the common loudness. */
export function toWave(pieces: readonly Uint8Array[], isLoop: boolean): ArrayBuffer {
    const waves = pieces.map((piece) => {
        const wave = new WaveFile();
        wave.fromBuffer(piece as unknown as ArrayBuffer);
        if (wave.bitDepth !== "16") {
            wave.toBitDepth("16");
        }
        return wave;
    });
    const [wave] = waves;
    const parts = waves.map(({ data }) => new Int16Array(new Uint8Array(data.samples).buffer));
    const samples = new Int16Array(parts.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const part of parts) {
        samples.set(part, at);
        at += part.length;
    }
    const gain = Math.pow(10, (LOUDNESS - measureLoudness(samples, wave.fmt.sampleRate * wave.fmt.numChannels, isLoop)) / 20);
    for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.max(-32768, Math.min(32767, samples[i] * gain));
    }
    wave.data.samples = new Uint8Array(samples.buffer);
    wave.data.chunkSize = samples.byteLength;
    return new Uint8Array(wave.toBuffer()).buffer;
}
/** Loudness in dB as the ear weighs it: little below 60 Hz, more above 1700 Hz. */
function measureLoudness(samples: Int16Array, rate: number, isLoop: boolean): number {
    const [deep, bright] = [60, 1700].map((frequency) => 1 - Math.exp((-2 * Math.PI * frequency) / rate));
    const size = Math.round(BLOCK_SECONDS * rate);
    const blocks = new Float64Array(Math.ceil(samples.length / size) + BLOCKS);
    let low = 0;
    let lower = 0;
    let dull = 0;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
        low += (samples[i] / 32768 - low) * deep;
        const once = samples[i] / 32768 - low;
        lower += (once - lower) * deep;
        const heard = once - lower;
        dull += (heard - dull) * bright;
        const power = Math.pow(heard + 0.58 * (heard - dull), 2);
        blocks[Math.floor(i / size)] += power;
        sum += power;
    }
    let most = 0;
    for (let i = 0; i + BLOCKS <= blocks.length; i++) {
        most = Math.max(most, blocks.subarray(i, i + BLOCKS).reduce((total, power) => total + power, 0));
    }
    return -0.691 + 10 * Math.log10((isLoop ? sum / samples.length : most / (BLOCKS * size)) + 1e-12);
}

import { FRAME } from '@/engine/sound/music/Mp3Frames';
import { FakeContext, type FakeSource } from '../vfx/fakeAudio';

export const RATE = 44100;
/** 128 kbit/s at 44.1 kHz. */
const FRAME_BYTES = 417;
/** What the tag of the file says, and what every decoder adds. */
const ENCODER_DELAY = 576;
export const DELAY = ENCODER_DELAY + 529;

function createFrame(): Uint8Array<ArrayBuffer> {
    const frame = new Uint8Array(FRAME_BYTES);
    frame.set([0xff, 0xfb, 0x90, 0x00]);
    return frame;
}
/** A file with a title, a tag of the encoder and numbered frames. */
export function createMp3(count: number, hasTag = true): ArrayBuffer {
    const title = new Uint8Array(10 + 300);
    title.set([...new TextEncoder().encode('ID3'), 4, 0, 0, 0, 0, 2, 44]);
    const tag = createFrame();
    tag.set(new TextEncoder().encode('Info'), 36);
    tag.set([ENCODER_DELAY >> 4, (ENCODER_DELAY & 15) << 4], 36 + 141);
    const frames = Array.from({ length: count }, (_, number) => {
        const frame = createFrame();
        new DataView(frame.buffer).setUint32(200, number);
        return frame;
    });
    return new Uint8Array([title, ...(hasTag ? [tag] : []), ...frames].flatMap((part) => [...part])).buffer;
}
/** The music in that file: noise, so that every place in it is different from all others. */
export function sampleAt(index: number): number {
    const wild = Math.sin(index * 12.9898) * 43758.5453;
    return wild - Math.floor(wild) - 0.5;
}
interface Habits {
    /** Samples by which it moves files without a tag. */
    shift?: number;
}
/** Decodes such files like a browser: the first frames of a part come out wrong, its very end is missing. */
export function teachMp3(context: FakeContext, { shift = 0 }: Habits = {}): void {
    context.sampleRate = RATE;
    (context as any).decodeAudioData = async (bytes: ArrayBuffer) => {
        const view = new DataView(bytes);
        const count = bytes.byteLength / FRAME_BYTES;
        if (!count || !Number.isInteger(count) || view.getUint16(0) !== 0xfffb) {
            throw new Error('Unable to decode audio data');
        }
        const first = view.getUint32(200);
        context.decoded.push(String(first));
        const samples = new Float32Array(count * FRAME);
        const moved = first ? shift : 0;
        for (let i = 0; i < samples.length - 600; i++) {
            const isWarm = !first || i >= 3 * FRAME;
            samples[i] = isWarm ? sampleAt(first * FRAME + i + moved - DELAY) : Math.sin(i);
        }
        return { file: 'music', length: samples.length, numberOfChannels: 2, sampleRate: RATE, getChannelData: () => samples };
    };
}
/** What comes out of all sources at a sample of the context. */
export function mixAt(sources: readonly FakeSource[], sample: number): number {
    const time = sample / RATE;
    let sum = 0;
    for (const { startTime, endTime, offset, buffer, outputs } of sources) {
        if (time >= startTime - 1e-7 && time < endTime - 1e-7) {
            const [gain] = [...outputs] as any[];
            sum += buffer.getChannelData(0)[Math.round((offset + time - startTime) * RATE)] * gain.gain.at(time);
        }
    }
    return sum;
}

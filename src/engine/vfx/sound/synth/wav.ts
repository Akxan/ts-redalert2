import type { Wave } from "./Wave";
const HEADER = 44;
/** Bytes of a WAV file with 8 bits per sample, as the old sound cards played them. */
export function encodeWav({ samples, rate }: Wave): ArrayBuffer {
    const size = samples.length;
    const padded = size + (size % 2);
    const buffer = new ArrayBuffer(HEADER + padded);
    const view = new DataView(buffer);
    const writeText = (at: number, text: string) => {
        for (let i = 0; i < text.length; i++) {
            view.setUint8(at + i, text.charCodeAt(i));
        }
    };
    writeText(0, "RIFF");
    view.setUint32(4, HEADER - 8 + padded, true);
    writeText(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeText(36, "data");
    view.setUint32(40, size, true);
    const bytes = new Uint8Array(buffer, HEADER);
    for (let i = 0; i < size; i++) {
        bytes[i] = 128 + Math.max(-127, Math.min(127, Math.round(samples[i] * 127)));
    }
    return buffer;
}

export interface WavInfo {
    seconds: number;
    /** There is nothing to hear in it. */
    isSilent: boolean;
}
/** Every so many samples one is looked at, at most. Long pieces have more of them than anybody can see. */
const MOST_SAMPLES = 2_000_000;
/** Width of a bar and of the gap behind it, in pixels of the page. */
export const BAR = 2, BAR_STEP = 3;
/** Reads the head of a WAV file and looks whether it holds more than zeros. Nothing gets decoded. */
export function readWavInfo(bytes: Uint8Array): WavInfo {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), info: WavInfo = { seconds: 0, isSilent: true };
    let rate = 0, bytesPerSecond = 0, samples = 0;
    for (let at = 12; at + 8 <= bytes.length;) {
        const id = String.fromCharCode(...bytes.subarray(at, at + 4)), begin = at + 8, size = Math.min(view.getUint32(at + 4, true), bytes.length - begin);
        if (id === 'fmt ' && size >= 16) {
            rate = view.getUint32(begin + 4, true);
            bytesPerSecond = view.getUint32(begin + 8, true);
        }
        else if (id === 'fact' && size >= 4) {
            // Packed sounds say how many samples they become.
            samples = view.getUint32(begin, true);
        }
        else if (id === 'data') {
            info.seconds = samples && rate ? samples / rate : bytesPerSecond ? size / bytesPerSecond : 0;
            info.isSilent = bytes.subarray(begin, begin + size).every((byte) => !byte);
        }
        at = begin + size + size % 2;
    }
    return info;
}
/**
 * The loudest sample of every column, 0..1.
 * @param from First sample, @param to the one behind the last
 */
export function readPeaks(channels: readonly Float32Array[], from: number, to: number, columns: number): Float32Array {
    const peaks = new Float32Array(columns), step = Math.max(1, Math.floor((to - from) * channels.length / MOST_SAMPLES));
    for (const samples of channels) {
        for (let column = 0; column < columns; column++) {
            const end = Math.min(samples.length, Math.floor(from + (to - from) * (column + 1) / columns));
            let peak = peaks[column];
            for (let i = Math.floor(from + (to - from) * column / columns); i < end; i += step) {
                peak = Math.max(peak, Math.abs(samples[i]));
            }
            peaks[column] = Math.min(1, peak);
        }
    }
    return peaks;
}
/** Draws bars around the middle line, the loudest one as high as the canvas. */
export function drawWave(canvas: HTMLCanvasElement, peaks: Float32Array, color: string, outputScale: number): void {
    const { clientWidth, clientHeight } = canvas, width = canvas.width = Math.round(clientWidth * outputScale), height = canvas.height = Math.round(clientHeight * outputScale);
    const context = canvas.getContext('2d');
    if (!context || !width || !height) {
        return;
    }
    const loudest = peaks.reduce((most, peak) => Math.max(most, peak), 0.02), px = (value: number) => Math.round(value * outputScale);
    context.fillStyle = color;
    peaks.forEach((peak, i) => {
        const high = Math.max(px(2), Math.round(peak / loudest * height / 2) * 2);
        context.fillRect(px(i * BAR_STEP), Math.round((height - high) / 2), px(BAR), high);
    });
}

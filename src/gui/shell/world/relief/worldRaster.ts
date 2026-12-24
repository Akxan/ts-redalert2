import { trace, type Shape } from '../outlines';
/** Bytes of a grey picture without any pattern, the same ones at every start. */
export function makeGrain(size: number): Uint8Array {
    const grain = new Uint8Array(size * size);
    let seed = 7;
    for (let i = 0; i < grain.length; i++) {
        seed = seed * 16807 % 2147483647;
        grain[i] = seed / 2147483647 * 256;
    }
    return grain;
}
export function makePath(shape: Shape, size: number): Path2D {
    const path = new Path2D();
    trace(shape, (u, v, isFirst) => (isFirst ? path.moveTo(u * size, v * size) : path.lineTo(u * size, v * size)));
    return path;
}
export function makeSheet(width: number, height: number): { canvas: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!pen) {
        throw new Error('The browser gives no canvas');
    }
    return { canvas, pen };
}
/** Gives the memory of a canvas back at once, not when somebody tidies up. */
export function freeSheet(canvas: HTMLCanvasElement): void {
    canvas.width = canvas.height = 0;
}
/** Smooths a square picture that goes once round the world: its left and right edges belong together. */
export function blur(bytes: Uint8Array, size: number, radius: number, rounds: number): void {
    const line = new Uint8Array(size), width = radius * 2 + 1;
    const smooth = (start: number, step: number, isRound: boolean): void => {
        const at = (i: number): number => line[isRound ? (i + size) % size : Math.min(size - 1, Math.max(0, i))];
        for (let round = 0; round < rounds; round++) {
            for (let i = 0; i < size; i++) {
                line[i] = bytes[start + i * step];
            }
            let sum = 0;
            for (let i = -radius; i <= radius; i++) {
                sum += at(i);
            }
            for (let i = 0; i < size; i++) {
                bytes[start + i * step] = Math.round(sum / width);
                sum += at(i + radius + 1) - at(i - radius);
            }
        }
    };
    for (let i = 0; i < size; i++) {
        smooth(i * size, 1, true);
        smooth(i, size, false);
    }
}

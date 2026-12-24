/** The letters are drawn this much larger and then reduced, so that every stroke keeps its weight. */
const FINE = 4;
const FONT = '"Fira Sans Condensed", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
const EDGE = '#0a1124';
/** From the upper to the lower rows. */
export const LETTER_TONES = {
    gold: ['#ffffff', '#fffaf0', '#fff2d6', '#ffe6b4', '#ffd68c', '#f9c065'],
    plain: ['#ffffff', '#f4f7fb', '#e6edf6', '#d3deec', '#c0cfe2'],
    red: ['#fff1e6', '#ffd9c4', '#ffb79a', '#ff8d6e', '#f26450', '#d9443a'],
    blue: ['#ffffff', '#eaf5ff', '#cfe8ff', '#a9d4ff', '#7fbcf7', '#5aa2ea'],
} as const;
export type LetterTone = keyof typeof LETTER_TONES;
/** Below this height the strokes are taken thinner, so that 遭, 警 and 戴 stay open. */
const SMALL = 28;
/** Weight of the font the letters are taken from. */
export function weightOf(size: number): 500 | 700 {
    return size < SMALL ? 500 : 700;
}
/**
 * Paints words onto the grid of the map, one canvas pixel per map pixel.
 * @returns Empty columns in front of the first letter: the word begins on the line when it is moved by them
 */
export function paintLetters(canvas: HTMLCanvasElement, text: string, size: number, tones: readonly string[], edge = EDGE): number {
    const large = document.createElement('canvas'), pen = large.getContext('2d', { willReadFrequently: true }), target = canvas.getContext('2d', { willReadFrequently: true });
    if (!pen || !target) {
        return 0;
    }
    const font = `${weightOf(size)} ${size * FINE}px ${FONT}`;
    pen.font = font;
    const width = Math.ceil(pen.measureText(text).width / FINE) + 1, height = Math.ceil(size * 1.24);
    large.width = width * FINE;
    large.height = height * FINE;
    pen.font = font;
    pen.fillText(text, 0, size * 0.98 * FINE);
    const on = reduce(pen.getImageData(0, 0, large.width, large.height).data, width, height, 255 * FINE * FINE * (size < SMALL ? 0.42 : 0.46));
    const filled = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && on[y * width + x] === 1;
    canvas.width = width + 3;
    canvas.height = height + 3;
    for (let y = -1; y <= height + 1; y++) {
        for (let x = -1; x <= width + 1; x++) {
            if (filled(x, y)) {
                // An upper edge catches the light.
                target.fillStyle = tones[!filled(x, y - 1) ? 0 : Math.min(tones.length - 1, Math.floor((y / (size * 1.04)) * tones.length))];
            }
            else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1) || filled(x - 1, y - 1) || filled(x, y - 2)) {
                target.fillStyle = edge;
            }
            else {
                continue;
            }
            target.fillRect(x + 1, y + 1, 1, 1);
        }
    }
    let lead = 0;
    while (lead < 12 && lead < width && !on.some((value, i) => value === 1 && i % width === lead)) {
        lead++;
    }
    return lead;
}
/** One value per pixel of the map: is enough of it covered by the letter? */
function reduce(data: Uint8ClampedArray, width: number, height: number, least: number): Uint8Array {
    const on = new Uint8Array(width * height), row = width * FINE * 4;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let sum = 0;
            for (let j = 0; j < FINE; j++) {
                for (let i = 0; i < FINE; i++) {
                    sum += data[(y * FINE + j) * row + (x * FINE + i) * 4 + 3];
                }
            }
            on[y * width + x] = sum > least ? 1 : 0;
        }
    }
    return on;
}

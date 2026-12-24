import { placeIn } from './parts/rootElement';
import type { Place, WorldMap } from './world';
export interface RulerLook {
    /** One pixel of the map. */
    px: number;
    /** Letter size of the page. */
    rem: number;
    /** Amber up to here, with a pointer. */
    mark?: Place;
    /** What the map looks at: without a mark it is amber up to here. */
    view?: Place;
    /** 0..1 instead of a place: how much of a match has been loaded. */
    progress?: number;
    world: Pick<WorldMap, 'placeAt' | 'pointOf'>;
}
/** Room for the line, its ticks and the letters below them. */
export const rulerHeight = (rem: number): number => Math.round(Math.max(34, rem * 2.1));
const LINE = '#50658c', AMBER = '#f5b548', TICK = '#c98f38', LETTERS = '#93a7c6', POINTER = '#ffdc93';
/** Degrees between two ticks, for so many degrees in view. */
export function tickStep(degrees: number): number {
    return degrees > 420 ? 20 : degrees > 200 ? 10 : degrees > 90 ? 5 : degrees > 36 ? 2 : 1;
}
/** `12°E`, for a longitude that may count on beyond the date line. */
export function formatLongitude(turn: number): string {
    const lon = ((((turn + 540) % 360) + 360) % 360) - 180, size = Math.abs(lon);
    return size === 0 ? '0°' : size === 180 ? '180°' : `${size}°${lon < 0 ? 'W' : 'E'}`;
}
/** One mark of a scale. */
export interface Tick {
    /** Distance from the left end. */
    x: number;
    /** Longer than the others, with words. */
    label?: string;
}
interface ScaleLook {
    px: number;
    rem: number;
    /** Amber up to here. */
    end: number;
    /** With a pointer there. */
    isMarked: boolean;
    ticks: Iterable<Tick>;
}
/** Makes the picture as wide as its place, with all pixels of the screen. Nothing if there is no room for it. */
export function fitScale(canvas: HTMLCanvasElement, rem: number): number | undefined {
    const frame = canvas.closest<HTMLElement>('.shell')!, { width: wide } = placeIn(frame, canvas.parentElement!), height = rulerHeight(rem), ratio = window.devicePixelRatio || 1;
    if (wide < 1) {
        return undefined;
    }
    const inner = Math.round(wide * ratio);
    if (canvas.width !== inner || canvas.height !== Math.round(height * ratio)) {
        canvas.width = inner;
        canvas.height = Math.round(height * ratio);
        canvas.style.width = `${wide}px`;
        canvas.style.height = `${height}px`;
    }
    return wide;
}
/** Draws a line with its ticks over the whole width: of the degrees under the map, or of the minutes of a match. */
export function paintScale(canvas: HTMLCanvasElement, wide: number, { px, rem, end, isMarked, ticks }: ScaleLook): void {
    const pen = canvas.getContext('2d'), ratio = window.devicePixelRatio || 1;
    if (!pen) {
        return;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, wide, rulerHeight(rem));
    pen.fillStyle = LINE;
    pen.fillRect(0, 0, wide, px);
    pen.fillStyle = AMBER;
    pen.fillRect(0, 0, end, px);
    pen.font = `500 ${Math.max(14, rem * 0.92)}px "Fira Sans Condensed",sans-serif`;
    pen.textBaseline = 'top';
    for (const { x, label } of ticks) {
        pen.fillStyle = x <= end ? TICK : LINE;
        pen.fillRect(x, px, px, Math.round(px * (label !== undefined ? 5.5 : 2.5)));
        if (label && x < wide - rem * 3) {
            pen.fillStyle = LETTERS;
            pen.fillText(label, x + px * 3.5, px * 4);
        }
    }
    if (isMarked) {
        const x = Math.round(end);
        pen.fillStyle = POINTER;
        pen.fillRect(x - px * 2, 0, px * 5, px * 2);
        pen.fillRect(x - px, px * 2, px * 3, px);
        pen.fillRect(x, px * 3, px, px * 2);
    }
}
/** Draws the degrees of longitude under the map along the upper edge of the foot. */
export function paintRuler(canvas: HTMLCanvasElement, { px, rem, mark, view, progress, world }: RulerLook): void {
    const wide = fitScale(canvas, rem);
    if (wide === undefined) {
        return;
    }
    // Measured a little above the ruler: at the very edge the map leans away.
    const frame = canvas.closest<HTMLElement>('.shell')!, { left } = placeIn(frame, canvas.parentElement!);
    const y = frame.offsetHeight * 0.86, first = world.placeAt(left, y).turn, degrees = world.placeAt(left + wide, y).turn - first;
    if (!(degrees > 0)) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }
    const middle = (mark ?? view)?.lon ?? world.placeAt(left + wide / 2, y).turn, ahead = (((middle - first) % 360) + 360) % 360;
    const at = progress !== undefined ? progress * wide : Math.min(wide, ((ahead > (360 + degrees) / 2 ? ahead - 360 : ahead) / degrees) * wide);
    const step = tickStep(degrees), large = step * (step < 5 ? 5 : 3), ticks: Tick[] = [];
    for (let turn = Math.ceil(first / step) * step; turn < first + degrees; turn += step) {
        ticks.push({ x: Math.round(((turn - first) / degrees) * wide), label: Math.round(turn) % large === 0 ? formatLongitude(Math.round(turn)) : undefined });
    }
    paintScale(canvas, wide, { px, rem, end: Math.max(0, at), isMarked: !!mark || progress !== undefined, ticks });
}

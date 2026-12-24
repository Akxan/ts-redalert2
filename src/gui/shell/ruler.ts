import type { Place, WorldMap } from './world';
export const RULER_HEIGHT = 34;
export interface RulerLook {
    /** One pixel of the map. */
    px: number;
    /** Letter size of the page. */
    rem: number;
    /** Amber up to here, with a pointer. Without one it is amber up to the middle of the view. */
    mark?: Place;
    /** 0..1 instead of a place: how much of a match has been loaded. */
    progress?: number;
    world: Pick<WorldMap, 'placeAt' | 'pointOf'>;
}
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
/** Draws the degrees of longitude under the map along the upper edge of the foot. */
export function paintRuler(canvas: HTMLCanvasElement, { px, rem, mark, progress, world }: RulerLook): void {
    const box = canvas.parentElement!.getBoundingClientRect(), wide = box.width, ratio = window.devicePixelRatio || 1, pen = canvas.getContext('2d');
    if (!pen || wide < 1) {
        return;
    }
    const inner = Math.round(wide * ratio);
    if (canvas.width !== inner || canvas.height !== Math.round(RULER_HEIGHT * ratio)) {
        canvas.width = inner;
        canvas.height = Math.round(RULER_HEIGHT * ratio);
        canvas.style.width = `${wide}px`;
        canvas.style.height = `${RULER_HEIGHT}px`;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, wide, RULER_HEIGHT);
    // Measured a little above the ruler: at the very edge the map leans away.
    const y = window.innerHeight * 0.86, first = world.placeAt(box.left, y).turn, degrees = world.placeAt(box.right, y).turn - first;
    if (!(degrees > 0)) {
        return;
    }
    const middle = mark?.lon ?? world.placeAt(box.left + wide / 2, y).turn, ahead = (((middle - first) % 360) + 360) % 360;
    const at = progress !== undefined ? progress * wide : Math.min(wide, ((ahead > (360 + degrees) / 2 ? ahead - 360 : ahead) / degrees) * wide), end = Math.max(0, at);
    pen.fillStyle = LINE;
    pen.fillRect(0, 0, wide, px);
    pen.fillStyle = AMBER;
    pen.fillRect(0, 0, end, px);
    const step = tickStep(degrees), large = step * (step < 5 ? 5 : 3);
    pen.font = `500 ${Math.max(14, rem * 0.92)}px "Fira Sans Condensed",sans-serif`;
    pen.textBaseline = 'top';
    for (let turn = Math.ceil(first / step) * step; turn < first + degrees; turn += step) {
        const x = Math.round(((turn - first) / degrees) * wide), isLarge = Math.round(turn) % large === 0;
        pen.fillStyle = x <= end ? TICK : LINE;
        pen.fillRect(x, px, px, isLarge ? 11 : 5);
        if (isLarge && x < wide - 46) {
            pen.fillStyle = LETTERS;
            pen.fillText(formatLongitude(Math.round(turn)), x + 7, 8);
        }
    }
    if (mark || progress !== undefined) {
        const x = Math.round(end);
        pen.fillStyle = POINTER;
        pen.fillRect(x - px * 2, 0, px * 5, px * 2);
        pen.fillRect(x - px, px * 2, px * 3, px);
        pen.fillRect(x, px * 3, px, px * 2);
    }
}

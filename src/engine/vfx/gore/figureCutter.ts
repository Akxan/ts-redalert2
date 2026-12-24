import { createNoise, IndexedCanvas } from "../core/IndexedCanvas";
import type { VfxRandom } from "../core/VfxRandom";
/** Colour numbers that are added to a picture, dark to light. */
export interface Inks {
    readonly blood: readonly number[];
    readonly snow: readonly number[];
    readonly foam: number;
}
export enum Limb {
    Head = 0,
    LeftArm = 1,
    RightArm = 2,
    LeftLeg = 3,
    RightLeg = 4,
    Torso = 5
}
export const LIMBS = 6;
interface Outline {
    left: number;
    right: number;
    top: number;
    bottom: number;
    /** First and last filled pixel per row, counted from `top`. */
    from: number[];
    to: number[];
}
export type Region = (x: number, y: number) => boolean;
export function findOutline(image: IndexedCanvas): Outline | undefined {
    const outline: Outline = { left: image.width, right: -1, top: -1, bottom: -1, from: [], to: [] };
    for (let y = 0; y < image.height; y++) {
        let from = image.width;
        let to = -1;
        for (let x = 0; x < image.width; x++) {
            if (image.get(x, y)) {
                from = Math.min(from, x);
                to = x;
            }
        }
        if (to >= 0 && outline.top < 0) {
            outline.top = y;
        }
        if (outline.top >= 0) {
            outline.from.push(from);
            outline.to.push(to);
        }
        if (to >= 0) {
            outline.bottom = y;
            outline.left = Math.min(outline.left, from);
            outline.right = Math.max(outline.right, to);
        }
    }
    return outline.bottom < 0 ? undefined : outline;
}
export function countPixels(image: IndexedCanvas): number {
    let count = 0;
    for (const color of image.data) {
        count += color ? 1 : 0;
    }
    return count;
}
/** Four-legged when seen from the side: longer than tall. */
export function isWide(image: IndexedCanvas): boolean {
    const outline = findOutline(image);
    return !!outline && outline.right - outline.left > (outline.bottom - outline.top) * 1.15;
}
/** Moves the filled part of a region into the middle of a small canvas of its own. */
function extract(image: IndexedCanvas, region: Region, margin: number): IndexedCanvas | undefined {
    let left = image.width;
    let right = -1;
    let top = image.height;
    let bottom = -1;
    for (let y = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
            if (image.get(x, y) && region(x, y)) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
            }
        }
    }
    if (right < 0) {
        return undefined;
    }
    const part = new IndexedCanvas(right - left + 1 + margin * 2, bottom - top + 1 + margin * 2);
    part.map((x, y) => {
        const sx = x + left - margin;
        const sy = y + top - margin;
        return region(sx, sy) ? image.get(sx, sy) : 0;
    });
    return part;
}
export type Side = "top" | "bottom" | "left" | "right";
/** A part of a figure and where it is torn off. */
export type Part = [Region, Side[]];
/** Raw flesh where a part was torn off, a ragged row that reaches a pixel beyond the cloth. */
function openWound(part: IndexedCanvas, side: Side, { blood }: Inks): void {
    const [dx, dy] = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side];
    const outline = findOutline(part);
    if (!outline) {
        return;
    }
    const source = part.data.slice();
    const filled = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < part.width && y < part.height && source[x + y * part.width] !== 0;
    const isEdge = (x: number, y: number) => dy
        ? y === (dy < 0 ? outline.top : outline.bottom) : x === (dx < 0 ? outline.left : outline.right);
    // Pixels at the corners keep their cloth, so that the wound looks round.
    const isInner = (x: number, y: number) => filled(x - dy, y - dx) && filled(x + dy, y + dx);
    part.map((x, y, current) => {
        const step = (dy ? x : y) & 1;
        if (current) {
            return !isEdge(x, y) ? current : isInner(x, y) ? blood[3 - step] : step ? blood[1] : current;
        }
        return isEdge(x - dx, y - dy) && filled(x - dx, y - dy) && isInner(x - dx, y - dy) ? blood[1 + step] : 0;
    });
}
function findShoulders({ from, to }: Outline, height: number): number {
    let best = Math.round(height * 0.25);
    let growth = 1;
    for (let row = Math.floor(height * 0.14); row < height * 0.36; row++) {
        const step = to[row + 1] - from[row + 1] - (to[row] - from[row]);
        if (step > growth) {
            growth = step;
            best = row + 1;
        }
    }
    return Math.max(2, best);
}
/** Column between the feet. */
function findGap(image: IndexedCanvas, outline: Outline, center: number): number {
    const height = outline.bottom - outline.top + 1;
    let best = center;
    let least = Infinity;
    for (let x = center - 2; x <= center + 2; x++) {
        let filled = Math.abs(x - center) * 0.1;
        for (let y = outline.bottom - Math.floor(height * 0.3); y <= outline.bottom; y++) {
            filled += image.get(x, y) ? 1 : 0;
        }
        if (filled < least) {
            least = filled;
            best = x;
        }
    }
    return best;
}
/** Everyday numbers of a standing figure, seen from the front. */
function measure(image: IndexedCanvas) {
    const outline = findOutline(image);
    if (!outline || outline.bottom - outline.top < 9) {
        return undefined;
    }
    const { top, from, to } = outline;
    const height = outline.bottom - top + 1;
    const shoulders = findShoulders(outline, height);
    const hips = Math.max(shoulders + 3, Math.round(height * 0.56));
    const middles: number[] = [];
    const widths: number[] = [];
    for (let row = shoulders; row <= Math.min(height - 1, hips + 3); row++) {
        if (to[row] >= 0) {
            middles.push((from[row] + to[row]) / 2);
            widths.push(to[row] - from[row] + 1);
        }
    }
    const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];
    const center = Math.round(middle(middles));
    // A gun sticks out in some rows, the usual width is the one of the body.
    const reach = Math.max(3, Math.ceil(middle(widths) / 2));
    return { outline, height, neck: top + shoulders, hips: top + hips, center, reach };
}
const LEAST_PIXELS = 4;
/** Where the head, arms, legs and torso of a standing figure are, in the order of `Limb`, seen from the front. */
export function divideHuman(image: IndexedCanvas): Part[] | undefined {
    const body = measure(image);
    if (!body) {
        return undefined;
    }
    const { outline, neck, hips, center, reach } = body;
    const gap = findGap(image, outline, center);
    const edge = (y: number, side: 1 | -1) => {
        const row = y - outline.top;
        return side < 0 ? Math.max(center - reach - 1, outline.from[row]) : Math.min(center + reach + 1, outline.to[row]);
    };
    const parts: Part[] = [];
    parts[Limb.Head] = [(x, y) => Math.abs(x - center) <= (y < neck ? reach : y === neck ? 1 : -1), ["bottom"]];
    parts[Limb.LeftArm] = [(x, y) => y > neck && y <= hips && x >= edge(y, -1) && x < edge(y, -1) + 3, ["top"]];
    parts[Limb.RightArm] = [(x, y) => y > neck && y <= hips && x <= edge(y, 1) && x > edge(y, 1) - 3, ["top"]];
    parts[Limb.LeftLeg] = [(x, y) => y > hips && x < gap + 1 && x >= center - reach - 1, ["top"]];
    parts[Limb.RightLeg] = [(x, y) => y > hips && x > gap - 1 && x <= center + reach + 1, ["top"]];
    parts[Limb.Torso] = [(x, y) => y >= neck && y <= hips && x > edge(y, -1) && x < edge(y, 1), ["top", "bottom"]];
    return parts;
}
/** Splits a standing figure, seen from the front, into head, arms, legs and torso with red cut edges. */
export function cutHuman(image: IndexedCanvas, inks: Inks): IndexedCanvas[] | undefined {
    const parts = divideHuman(image);
    return parts && takeApart(image, parts, inks);
}
function takeApart(image: IndexedCanvas, parts: readonly Part[], inks: Inks): IndexedCanvas[] | undefined {
    const result: IndexedCanvas[] = [];
    for (const [region, sides] of parts) {
        const part = extract(image, region, 2);
        if (!part || countPixels(part) < LEAST_PIXELS) {
            return undefined;
        }
        sides.forEach((side) => openWound(part, side, inks));
        result.push(part);
    }
    return result;
}
/** Splits an animal, seen from the side with its head at the right. */
export function cutAnimal(image: IndexedCanvas, inks: Inks): IndexedCanvas[] | undefined {
    const outline = findOutline(image);
    if (!outline || outline.right - outline.left < 9) {
        return undefined;
    }
    const width = outline.right - outline.left + 1;
    const height = outline.bottom - outline.top + 1;
    const neck = outline.right - Math.round(width * 0.3);
    const rear = outline.left + Math.round(width * 0.34);
    const belly = outline.top + Math.round(height * 0.62);
    const parts: Part[] = [];
    parts[Limb.Head] = [(x, y) => x > neck && y <= belly, ["left"]];
    parts[Limb.LeftArm] = [(x, y) => x > neck - 3 && y > belly - 1, ["top"]];
    parts[Limb.RightArm] = parts[Limb.LeftArm];
    parts[Limb.LeftLeg] = [(x, y) => x < rear && y > belly - 2, ["top"]];
    parts[Limb.RightLeg] = parts[Limb.LeftLeg];
    parts[Limb.Torso] = [(x, y) => x <= neck && y <= belly + 1, ["right"]];
    return takeApart(image, parts, inks);
}
/** Shortens a picture along its height, for a part that points towards the viewer. */
export function foreshorten(image: IndexedCanvas, factor: number): IndexedCanvas {
    const result = new IndexedCanvas(image.width, image.height);
    const center = image.height / 2;
    result.map((x, y) => image.get(x, Math.floor(center + (y + 0.5 - center) / factor)));
    return result;
}
/** Turns a standing figure over and lays it on the ground. `angle` 0 = head to the right. */
export function layDown(image: IndexedCanvas, angle: number, thickness: number = 0.72): IndexedCanvas {
    const outline = findOutline(image);
    if (!outline) {
        return new IndexedCanvas(image.width, image.height);
    }
    const { left, right, top, bottom } = outline;
    const size = Math.ceil(Math.hypot(right - left + 1, bottom - top + 1)) + 4;
    const result = new IndexedCanvas(size, size);
    const cx = (left + right + 1) / 2;
    const cy = (top + bottom + 1) / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    result.map((x, y) => {
        const px = x + 0.5 - size / 2;
        const py = (y + 0.5 - size / 2) / thickness;
        const along = cos * px + sin * py;
        const across = -sin * px + cos * py;
        return image.get(Math.floor(cx + across), Math.floor(cy - along));
    });
    return result;
}
/** Same picture without the head, with an open neck. */
export function behead(image: IndexedCanvas, inks: Inks): IndexedCanvas {
    const body = measure(image);
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => (!body || y >= body.neck ? image.get(x, y) : 0));
    if (body) {
        const { neck, center } = body;
        result.set(center - 1, neck, inks.blood[2]);
        result.set(center, neck, inks.blood[3]);
        result.set(center + 1, neck, inks.blood[2]);
        result.set(center, neck - 1, inks.blood[1]);
    }
    return result;
}
/** Run over: burst cloth with red in between. */
export function crush(image: IndexedCanvas, inks: Inks, random: VfxRandom): IndexedCanvas {
    const { blood } = inks;
    const noise = createNoise(random);
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const color = image.get(x, y);
        const [left, right, above, below] = [image.get(x - 1, y), image.get(x + 1, y), image.get(x, y - 1), image.get(x, y + 1)];
        if (!color && !left && !right && !above && !below) {
            return 0;
        }
        const grain = noise(x * 0.42, y * 0.7);
        if (!color) {
            return grain > 0.52 ? blood[grain > 0.7 ? 1 : 0] : 0;
        }
        const inside = left && right && above && below;
        return grain < 0.4 ? blood[grain < 0.2 ? 3 : 2] : !inside && grain > 0.72 ? blood[1] : color;
    });
    return result;
}
export const SNOW_STAGES = 3;
/** Snow settles on what points upwards first, at the end only a mound is left. */
export function coverWithSnow(image: IndexedCanvas, stage: number, { snow }: Inks, random: VfxRandom): IndexedCanvas {
    const noise = createNoise(random);
    const layer = [0, 1, 2, 3][stage];
    const bare = [1, 0.8, 0.5, 0.1][stage];
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const color = image.get(x, y);
        const grain = noise(x * 0.4, y * 0.55);
        if (!color) {
            const isHeap = stage > 1 && image.get(x, y - 1) && (stage > 2 || grain > 0.5);
            return isHeap ? snow[0] : 0;
        }
        let depth = 0;
        while (depth < layer && image.get(x, y - depth - 1)) {
            depth++;
        }
        if (grain < (depth < layer ? 0.34 - stage * 0.1 : bare)) {
            return color;
        }
        const isEdge = !image.get(x, y + 1) || !image.get(x + 1, y);
        return depth === 0 && !isEdge && grain > 0.4 ? snow[2] : isEdge && depth > 0 ? snow[0] : snow[1];
    });
    return result;
}
/** Half under water: only the upper side shows, with a bright line where it meets the surface. */
export function submerge(image: IndexedCanvas, inks: Inks): IndexedCanvas {
    const outline = findOutline(image);
    const result = new IndexedCanvas(image.width, image.height);
    if (!outline) {
        return result;
    }
    const line = outline.top + Math.ceil((outline.bottom - outline.top + 1) * 0.6);
    result.map((x, y) => {
        const color = image.get(x, y);
        const level = line + ((x >> 1) & 1);
        return y < level ? color : y === level && (color || image.get(x, y - 1)) && x % 3 !== 0 ? inks.foam : 0;
    });
    return result;
}

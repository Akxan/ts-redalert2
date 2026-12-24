import { IndexedCanvas } from "../../core/IndexedCanvas";
import { divideHuman, findOutline, Limb, type Inks } from "../figureCutter";
export interface Cutout {
    image: IndexedCanvas;
    /** How far the middle of the small image is to the right of and below the middle of the whole one, in pixels. */
    dx: number;
    dy: number;
}
const ARMS = [Limb.LeftArm, Limb.RightArm];
/** Rows below the shoulder that are torn open. */
const ARM_JOINT = 3;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Cuts off the empty border. `isCentred` = only as much as leaves the middle where it is. */
export function crop(image: IndexedCanvas, isCentred: boolean = false): Cutout | undefined {
    const outline = findOutline(image);
    if (!outline) {
        return undefined;
    }
    if (isCentred) {
        outline.left = Math.min(outline.left, image.width - 1 - outline.right);
        outline.right = image.width - 1 - outline.left;
        outline.top = Math.min(outline.top, image.height - 1 - outline.bottom);
        outline.bottom = image.height - 1 - outline.top;
    }
    const { left, top } = outline;
    // Even sizes, so that the middle lies between two pixels like the one of the whole image.
    const width = roundUp(outline.right - left + 1);
    const height = roundUp(outline.bottom - top + 1);
    const result = new IndexedCanvas(width, height);
    result.map((x, y) => image.get(left + x, top + y));
    return { image: result, dx: left + width / 2 - image.width / 2, dy: top + height / 2 - image.height / 2 };
}
/** The same picture on a canvas whose middle is where its feet are. */
export function standOnMiddle(image: IndexedCanvas): IndexedCanvas {
    const bottom = findOutline(image)?.bottom ?? image.height - 1;
    const result = new IndexedCanvas(roundUp(image.width), (bottom + 1) * 2);
    result.map((x, y) => image.get(x, y));
    return result;
}
/** A standing figure, seen from the front or behind, without some of its limbs and with raw flesh in their place. */
export function maim(image: IndexedCanvas, lost: readonly Limb[], { blood }: Inks): IndexedCanvas {
    const parts = lost.length ? divideHuman(image) : undefined;
    if (!parts) {
        return image;
    }
    const isLost = (x: number, y: number) => lost.some((limb) => parts[limb][0](x, y));
    // An arm leaves a wound at the shoulder only, not all along the side of the chest.
    const isJoint = (x: number, y: number) => lost.some((limb) =>
        parts[limb][0](x, y) && (!ARMS.includes(limb) || !parts[limb][0](x, y - ARM_JOINT)));
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const color = image.get(x, y);
        const isOpen = SIDES.some(([dx, dy]) => image.get(x + dx, y + dy) && (isLost(x, y)
            ? isJoint(x, y) && !isLost(x + dx, y + dy) : isJoint(x + dx, y + dy)));
        if (isLost(x, y)) {
            return color && isOpen && (x + y) & 1 ? blood[1] : 0;
        }
        return color && isOpen ? blood[2 + ((x + y) & 1)] : color;
    });
    return result;
}
/** Stands in the water up to `depth` pixels above the feet, with foam around him. */
export function wade(image: IndexedCanvas, depth: number, { foam }: Inks): IndexedCanvas {
    const outline = findOutline(image);
    if (!outline) {
        return image;
    }
    const line = outline.bottom - depth;
    const width = outline.right - outline.left + 1;
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const from = y - depth;
        if (from === line + 1) {
            const isNear = x >= outline.left - 1 && x <= outline.right + 1;
            return isNear && (x - outline.left) % 4 !== width % 4 ? foam : 0;
        }
        return from <= line ? image.get(x, from) : 0;
    });
    return result;
}
function roundUp(size: number): number {
    return size + (size & 1);
}

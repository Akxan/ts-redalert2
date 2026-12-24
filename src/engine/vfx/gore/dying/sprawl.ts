import { IndexedCanvas } from "../../core/IndexedCanvas";
import { divideHuman, layDown, Limb, type Inks, type Part } from "../figureCutter";
import { maim } from "./figureShapes";
/** Degrees by which a limb is turned away from the body: at the shoulder or hip, and from the elbow or knee on. */
type Bend = readonly [number, number];
/** How the limbs of a body lie. Left and right are those of the picture. */
export interface Sprawl {
    readonly head: number;
    readonly leftArm: Bend;
    readonly rightArm: Bend;
    readonly leftLeg: Bend;
    readonly rightLeg: Bend;
}
/** Where a limb is in the picture and where it is attached. */
interface Root {
    joint: readonly [number, number];
    left: number;
    right: number;
    top: number;
    bottom: number;
}
/** A part of a limb and how it is moved: first turned about a point, then carried along with what it hangs on. */
interface Segment {
    /** Its limb in the mask. */
    bit: number;
    /** Columns and rows of the picture that belong to it. */
    left: number;
    right: number;
    from: number;
    to: number;
    /** The joint before and after the movement. */
    joint: readonly [number, number];
    place: readonly [number, number];
    cos: number;
    sin: number;
}
/** Which way up somebody is shown. */
export interface View {
    /** Radians, 0 = lies with the head to the right, a quarter turn back = stands. */
    readonly angle: number;
    /** Depth on the screen compared to the length. */
    readonly thickness: number;
    readonly isFromBehind: boolean;
}
const DEGREE = Math.PI / 180;
export const UPRIGHT = -Math.PI / 2;
/** Later ones cover earlier ones. */
const FROM_FRONT = [Limb.Torso, Limb.LeftLeg, Limb.RightLeg, Limb.LeftArm, Limb.RightArm, Limb.Head];
const LEGS = (1 << Limb.LeftLeg) | (1 << Limb.RightLeg);
const FROM_BEHIND = [Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg, Limb.Torso, Limb.Head];
/**
 * Moves the limbs of a standing figure and turns it, for bodies that lie as they fell and for everything a man does with his arms.
 * @param image Without empty border. Its middle is the one of the result, or the middle of the trunk for those who lie
 */
export function sprawl(image: IndexedCanvas, bends: Sprawl, lost: readonly Limb[], inks: Inks, { angle, thickness, isFromBehind }: View): IndexedCanvas {
    const parts = divideHuman(image);
    const figure = maim(image, lost, inks);
    if (!parts) {
        return layDown(figure, angle, thickness);
    }
    const mask = drawMask(image, parts);
    const segments = (isFromBehind ? FROM_BEHIND : FROM_FRONT)
        .flatMap((limb) => cutLimb(mask, limb, lost.includes(limb) ? [0, 0] : getBend(bends, limb)));
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const lens = {
        cx: angle === UPRIGHT ? image.width / 2 : findRoot(mask, Limb.Torso).joint[0], cy: image.height / 2, cos, sin, thickness,
    };
    const boxes = segments.map((segment) => findBox(segment, lens));
    const reach = Math.ceil(boxes.reduce((most, box) => Math.max(most, ...box.map(Math.abs)), 0)) + 1;
    const result = new IndexedCanvas(reach * 2, reach * 2);
    segments.forEach((segment, i) => drawSegment(result, figure, mask, segment, lens, boxes[i]));
    return tidy(result);
}
/** How a picture is seen: its middle, its direction and its depth. */
interface Lens {
    cx: number;
    cy: number;
    cos: number;
    sin: number;
    thickness: number;
}
/** Left, right, top and bottom of a moved segment, in pixels from the middle of the result. */
function findBox({ left, right, from, to, joint, place, cos, sin }: Segment, lens: Lens): [number, number, number, number] {
    const box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const x of [left, right + 1]) {
        for (const y of [from, to + 1]) {
            const [dx, dy] = [x - joint[0], y - joint[1]];
            const across = place[0] + cos * dx - sin * dy - lens.cx;
            const along = place[1] + sin * dx + cos * dy - lens.cy;
            const px = -lens.sin * across - lens.cos * along;
            const py = (lens.cos * across - lens.sin * along) * lens.thickness;
            box[0] = Math.min(box[0], px);
            box[1] = Math.max(box[1], px);
            box[2] = Math.min(box[2], py);
            box[3] = Math.max(box[3], py);
        }
    }
    return box;
}
function drawSegment(result: IndexedCanvas, image: IndexedCanvas, mask: IndexedCanvas, segment: Segment, lens: Lens,
    [left, right, top, bottom]: readonly number[]): void {
    const { bit, from, to, joint, place, cos, sin } = segment;
    const half = result.width / 2;
    for (let py = Math.floor(top); py < bottom; py++) {
        const down = (py + 0.5) / lens.thickness;
        for (let px = Math.floor(left); px < right; px++) {
            const dx = lens.cx - lens.sin * (px + 0.5) + lens.cos * down - place[0];
            const dy = lens.cy - lens.cos * (px + 0.5) - lens.sin * down - place[1];
            const x = Math.floor(joint[0] + cos * dx + sin * dy);
            const y = Math.floor(joint[1] - sin * dx + cos * dy);
            const color = y >= from && y <= to && mask.get(x, y) & bit ? image.get(x, y) : 0;
            if (color) {
                result.set(px + half, py + half, color);
            }
        }
    }
}
/** Which limbs a pixel belongs to, one bit for each of them. What sticks out to the sides, like a gun, belongs to none. */
function drawMask(image: IndexedCanvas, parts: readonly Part[]): IndexedCanvas {
    const mask = new IndexedCanvas(image.width, image.height);
    mask.map((x, y) => (image.get(x, y) ? parts.reduce((bits, [region], limb) => (region(x, y) ? bits | (1 << limb) : bits), 0) : 0));
    // A long step reaches further than a standing man is broad.
    mask.paint((x, y, bits) => (bits || !image.get(x, y) ? 0 : findNext(mask, x, y) & LEGS));
    return mask;
}
/** The limb between a pixel and the middle. */
function findNext(mask: IndexedCanvas, x: number, y: number): number {
    const step = x < mask.width / 2 ? 1 : -1;
    for (let next = x + step; next >= 0 && next < mask.width; next += step) {
        const bits = mask.get(next, y);
        if (bits) {
            return bits;
        }
    }
    return 0;
}
function getBend({ head, leftArm, rightArm, leftLeg, rightLeg }: Sprawl, limb: Limb): Bend {
    switch (limb) {
        case Limb.Head:
            return [head, 0];
        case Limb.LeftArm:
            return leftArm;
        case Limb.RightArm:
            return [-rightArm[0], -rightArm[1]];
        case Limb.LeftLeg:
            return leftLeg;
        case Limb.RightLeg:
            return [-rightLeg[0], -rightLeg[1]];
        default:
            return [0, 0];
    }
}
function cutLimb(mask: IndexedCanvas, limb: Limb, [bend, further]: Bend): Segment[] {
    const root = findRoot(mask, limb);
    const { joint, top, bottom } = root;
    const whole = turn(limb, root, top, bottom, joint, joint, bend);
    if (!further) {
        return [whole];
    }
    const middle = Math.round((joint[1] + bottom) / 2);
    const place = [joint[0] - whole.sin * (middle - joint[1]), joint[1] + whole.cos * (middle - joint[1])] as const;
    return [{ ...whole, to: middle }, turn(limb, root, middle - 1, bottom, [joint[0], middle], place, bend + further)];
}
function turn(limb: Limb, { left, right }: Root, from: number, to: number, joint: Segment["joint"], place: Segment["place"],
    degrees: number): Segment {
    return { bit: 1 << limb, left, right, from, to, joint, place, cos: Math.cos(degrees * DEGREE), sin: Math.sin(degrees * DEGREE) };
}
/** It is attached in the middle of its upper edge, or of its lower one for the head. */
function findRoot(mask: IndexedCanvas, limb: Limb): Root {
    const root: Root = { joint: [mask.width / 2, mask.height / 2], left: mask.width, right: -1, top: mask.height, bottom: -1 };
    const rows: [number, number][] = [];
    for (let y = 0; y < mask.height; y++) {
        let sum = 0;
        let count = 0;
        for (let x = 0; x < mask.width; x++) {
            if (mask.get(x, y) & (1 << limb)) {
                sum += x + 0.5;
                count++;
                root.left = Math.min(root.left, x);
                root.right = Math.max(root.right, x);
            }
        }
        if (count) {
            rows.push([sum, count]);
            root.top = Math.min(root.top, y);
            root.bottom = y;
        }
    }
    if (rows.length) {
        const isHead = limb === Limb.Head;
        const [first, second = [0, 0]] = isHead ? rows.slice(-2) : rows;
        root.joint = [(first[0] + second[0]) / (first[1] + second[1]), isHead ? root.bottom + 1 : root.top];
    }
    return root;
}
/** Closes holes and takes away single pixels that turning a small picture leaves. */
function tidy(image: IndexedCanvas): IndexedCanvas {
    const result = new IndexedCanvas(image.width, image.height);
    result.map((x, y) => {
        const color = image.get(x, y);
        const left = image.get(x - 1, y);
        const right = image.get(x + 1, y);
        const above = image.get(x, y - 1);
        const below = image.get(x, y + 1);
        if (color) {
            return left || right || above || below ? color : 0;
        }
        return left && right ? left : above && below ? above : 0;
    });
    return result;
}

import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
/** Tones of burnt wood, dark to light. */
export const WOOD_TONES = 3;
/** A tree lower than this many pixels is a bush without a trunk. */
const BUSH_HEIGHT = 34;
/** The part of a crown that stands on a trunk is wider than this share of its widest row. */
const CROWN_SHARE = 0.36;
/** Filled pixels per branch. */
const LEAVES_PER_BRANCH = 130;
/** What of the picture of a tree is filled. */
export interface Silhouette {
    width: number;
    height: number;
    isFilled(x: number, y: number): boolean;
}
export interface Skeleton {
    /** Wood that is left when the leaves have burnt, 0 = none. */
    wood: IndexedCanvas;
    /** First row that belongs to the bare trunk. */
    crownEnd: number;
}
interface Root {
    x: number;
    width: number;
}
/** Finds the trunks of a tree in its picture and draws branches into its crown. */
export function drawSkeleton(shape: Silhouette, footX: number, random: VfxRandom): Skeleton {
    const { width, height } = shape;
    const wood = new IndexedCanvas(width, height);
    const rows = Array.from({ length: height }, (_, y) => measureRow(shape, y));
    const widest = Math.max(...rows.map((row) => row.width));
    const isBush = height < BUSH_HEIGHT;
    let crownEnd = height;
    while (!isBush && crownEnd > height / 2 && rows[crownEnd - 1].width <= widest * CROWN_SHARE + 2) {
        crownEnd--;
    }
    for (let y = crownEnd; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (shape.isFilled(x, y)) {
                wood.set(x, y, shadeWood(shape, x, y));
            }
        }
    }
    const roots = findRoots(shape, crownEnd, footX);
    // Conifers are widest at the bottom and have one trunk, the lowest branches beside it are none.
    if (!isBush && rows.findIndex((row) => row.width === widest) > height * 0.6) {
        const [root] = roots.sort((a, b) => Math.abs(a.x - footX) - Math.abs(b.x - footX));
        growConifer(wood, shape, crownEnd, root, random);
        return { wood, crownEnd };
    }
    const leaves = rows.reduce((sum, row) => sum + row.count, 0);
    const count = Math.min(16, Math.max(5, Math.round(leaves / LEAVES_PER_BRANCH)));
    for (const root of roots) {
        const top = findTop(shape, roots, root, crownEnd);
        const trunk = createTrunk(root, top, crownEnd);
        if (!isBush) {
            drawTrunk(wood, trunk, top.y, crownEnd);
        }
        for (let i = Math.ceil(count / roots.length); i > 0; i--) {
            const tip = pickLeaf(shape, crownEnd, root, roots, random);
            const rise = isBush ? 1 : random.range(0.55, 0.95);
            const startY = Math.min(isBush ? height - 2 : crownEnd - 1, Math.max(top.y, tip.y + Math.abs(tip.x - trunk(tip.y).x) * rise + 1));
            growBranch(wood, trunk(startY).x, startY, tip.x, tip.y, -0.14, random);
        }
    }
    return { wood, crownEnd };
}
/** Short branches on both sides that hang down, longer from the top to the bottom. */
function growConifer(wood: IndexedCanvas, shape: Silhouette, crownEnd: number, root: Root, random: VfxRandom): void {
    const top = findTop(shape, [root], root, crownEnd);
    const trunk = createTrunk({ ...root, width: Math.max(3, root.width) }, top, crownEnd);
    drawTrunk(wood, trunk, top.y, crownEnd);
    for (let y = top.y + 5, side = random.sign(); y < crownEnd; y += random.range(2.2, 4.2), side = -side) {
        let reach = 0;
        const { x } = trunk(y);
        while (reach < shape.width && shape.isFilled(Math.round(x + side * (reach + 1)), Math.round(y))) {
            reach++;
        }
        const length = reach * random.range(0.5, 0.95);
        if (length > 2) {
            const drop = length * random.range(0.25, 0.5);
            const startY = Math.max(top.y, y - drop);
            growBranch(wood, trunk(startY).x, startY, x + side * length, y, 0.12, random);
        }
    }
}
type Trunk = (y: number) => { x: number; width: number };
/** Slightly bent and thinner towards the top. */
function createTrunk(root: Root, top: { x: number; y: number }, crownEnd: number): Trunk {
    return (y) => {
        const way = Math.min(1, Math.max(0, (crownEnd - y) / Math.max(1, crownEnd - top.y)));
        return { x: root.x + (top.x - root.x) * way * way + Math.sin(way * 5 + root.x) * way * 1.6, width: 1 + (root.width - 1) * (1 - way) };
    };
}
function drawTrunk(wood: IndexedCanvas, trunk: Trunk, top: number, crownEnd: number): void {
    for (let y = top; y < crownEnd; y++) {
        const { x, width } = trunk(y);
        drawWood(wood, x, y, width);
    }
}
function measureRow(shape: Silhouette, y: number): { width: number; count: number } {
    let first = shape.width;
    let last = -1;
    let count = 0;
    for (let x = 0; x < shape.width; x++) {
        if (shape.isFilled(x, y)) {
            first = Math.min(first, x);
            last = x;
            count++;
        }
    }
    return { width: Math.max(0, last - first + 1), count };
}
/** Trunks next to each other at the lower edge of the crown. */
function findRoots(shape: Silhouette, crownEnd: number, footX: number): Root[] {
    const roots: Root[] = [];
    const y = Math.min(shape.height - 1, crownEnd + 2);
    for (let x = 0, start = -1; x <= shape.width && crownEnd < shape.height; x++) {
        const filled = x < shape.width && shape.isFilled(x, y);
        if (filled && start < 0) {
            start = x;
        }
        else if (!filled && start >= 0) {
            if (x - start > 1) {
                roots.push({ x: (start + x - 1) / 2, width: Math.min(6, x - start) });
            }
            start = -1;
        }
    }
    return roots.length ? roots.slice(0, 3) : [{ x: footX, width: 3 }];
}
/** Where a trunk ends: above the middle of the leaves around it. */
function findTop(shape: Silhouette, roots: Root[], root: Root, crownEnd: number): { x: number; y: number } {
    let sum = 0;
    let count = 0;
    let top = crownEnd;
    for (let y = 0; y < crownEnd; y++) {
        for (let x = 0; x < shape.width; x++) {
            if (shape.isFilled(x, y) && isNearest(roots, root, x)) {
                sum += x;
                count++;
                top = Math.min(top, y);
            }
        }
    }
    return { x: count ? sum / count : root.x, y: Math.round(top + (crownEnd - top) * 0.1) };
}
function isNearest(roots: Root[], root: Root, x: number): boolean {
    return roots.every((other) => Math.abs(root.x - x) <= Math.abs(other.x - x));
}
/** Of a few places in the crown the one farthest from the trunk, so that branches reach out. */
function pickLeaf(shape: Silhouette, crownEnd: number, root: Root, roots: Root[], random: VfxRandom): { x: number; y: number } {
    let best = { x: root.x, y: 0 };
    let farthest = -1;
    for (let tries = 24, hits = 0; tries > 0 && hits < 5; tries--) {
        const x = random.int(0, shape.width - 1);
        const y = random.int(0, crownEnd - 1);
        if (shape.isFilled(x, y) && isNearest(roots, root, x)) {
            const away = Math.abs(x - root.x) + random.range(0, shape.width / 3);
            hits++;
            if (away > farthest) {
                farthest = away;
                best = { x, y };
            }
        }
    }
    return best;
}
/** A bent branch that forks. `bow` moves its middle up or down by a share of its length. */
function growBranch(wood: IndexedCanvas, x0: number, y0: number, x1: number, y1: number, bow: number, random: VfxRandom): void {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const middleX = (x0 + x1) / 2 + random.spread(length * 0.08);
    const middleY = (y0 + y1) / 2 - bow * length;
    const at = (way: number) => ({
        x: (1 - way) ** 2 * x0 + 2 * way * (1 - way) * middleX + way * way * x1,
        y: (1 - way) ** 2 * y0 + 2 * way * (1 - way) * middleY + way * way * y1,
    });
    const steps = Math.ceil(length * 1.3) + 1;
    for (let i = 0; i <= steps; i++) {
        const { x, y } = at(i / steps);
        drawWood(wood, x, y, length > 12 && i < steps * 0.45 ? 2 : 1);
    }
    for (const way of length > 9 ? [0.45, 0.7] : []) {
        const { x, y } = at(way + random.spread(0.1));
        const twig = random.range(3, Math.max(4, length * 0.34));
        const angle = Math.atan2(y1 - y0, x1 - x0) + random.sign() * random.range(0.5, 1);
        for (let i = 1; i < twig; i++) {
            drawWood(wood, x + Math.cos(angle) * i, y + Math.sin(angle) * i, 1);
        }
    }
}
/** One row of wood, lit from the left. Never covers lighter wood in front of it. */
function drawWood(wood: IndexedCanvas, x: number, y: number, width: number): void {
    const count = Math.max(1, Math.round(width));
    const left = Math.round(x - count / 2);
    for (let i = 0; i < count; i++) {
        const tone = count === 1 ? 2 : i === 0 ? 3 : i === count - 1 ? 1 : 2;
        if (wood.get(left + i, Math.round(y)) < tone) {
            wood.set(left + i, Math.round(y), tone);
        }
    }
}
function shadeWood(shape: Silhouette, x: number, y: number): number {
    return !shape.isFilled(x - 1, y) ? 3 : !shape.isFilled(x + 1, y) ? 1 : 2;
}

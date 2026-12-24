import { Bitmap } from "./Bitmap";
import { EARTH, INK, OLIVE, SMOKE, STEEL } from "./Palette";
import type { Random } from "./Random";
import type { Fixture, Scenery } from "./Skyline";
import type { Stage } from "./Stage";
const BAG = EARTH + 2;
const BAG_LIT = EARTH + 4;
const BAG_DARK = EARTH + 1;
export interface Emplacement {
    /** World column and row of the gun's pivot. */
    readonly x: number;
    readonly y: number;
    /** 1 fires to the right */
    readonly side: 1 | -1;
}
function paintBags(out: Bitmap, x: number, base: number, columns: number, rows: number, random: Random): void {
    out.rect(x + 2, base - rows * 6 + 8, columns * 13 - 10, rows * 6, INK + 1);
    for (let row = 0; row < rows; row++) {
        const y = base - (row + 1) * 6 + random.int(0, 1);
        const inset = row * 5 + (row % 2) * 6;
        for (let i = 0; i * 13 + inset < columns * 13 - row * 8; i++) {
            const bx = x + inset + i * 13 + random.int(-1, 1);
            const by = y + random.int(0, 1);
            const old = random.chance(0.3) ? -1 : 0;
            // Plump in the middle, tied at one end.
            out.rect(bx + 2, by, 9, 7, BAG + old).rect(bx + 1, by + 1, 11, 5, BAG + old).rect(bx, by + 2, 13, 3, BAG + old);
            out.rect(bx + 3, by, 6, 1, BAG_LIT).rect(bx + 2, by + 1, 3, 1, BAG_LIT).set(bx + 1, by + 2, BAG_LIT);
            out.rect(bx + 2, by + 5, 10, 1, BAG_DARK).rect(bx + 3, by + 6, 8, 1, EARTH).set(bx + 12, by + 3, EARTH).set(bx + 11, by + 2, BAG_DARK);
            out.set(bx + 6, by + 3, BAG_DARK).set(bx + 9, by + 2, BAG_DARK);
        }
    }
}
function paintWireFence(out: Bitmap, x0: number, x1: number, base: number, random: Random): void {
    let last = -1;
    let lastTop = 0;
    for (let x = x0; x <= x1; x += random.int(26, 34)) {
        const top = base - random.int(17, 23);
        const lean = random.int(-3, 3);
        out.line(x, base + 6, x + lean, top, EARTH, 3);
        out.line(x + 1, base + 6, x + lean + 1, top, EARTH + 1);
        if (last >= 0) {
            for (const drop of [3, 11]) {
                for (let i = last; i <= x + lean; i++) {
                    const t = (i - last) / (x + lean - last);
                    const y = Math.round(lastTop + (top - lastTop) * t + drop + Math.sin(t * Math.PI) * 4);
                    out.set(i, y, STEEL);
                    if (i % 7 === 0) {
                        out.set(i - 1, y - 1, STEEL + 1);
                        out.set(i + 1, y - 1, STEEL + 1);
                        out.set(i - 1, y + 1, STEEL);
                        out.set(i + 1, y + 1, STEEL);
                    }
                }
            }
        }
        last = x + lean;
        lastTop = top;
    }
}
function paintTree(out: Bitmap, x: number, base: number, height: number, side: number, random: Random): void {
    const branch = (bx: number, by: number, angle: number, length: number, thickness: number): void => {
        const ex = bx + Math.cos(angle) * length;
        const ey = by + Math.sin(angle) * length;
        out.line(bx, by, ex, ey, EARTH, thickness);
        if (thickness > 1) {
            out.line(bx + (side > 0 ? 1 : -1), by, ex + (side > 0 ? 1 : -1), ey, EARTH + 1);
        }
        if (length < 7) {
            return;
        }
        const forks = thickness > 2 ? 3 : 2;
        for (let i = 0; i < forks; i++) {
            const t = random.range(0.55, 1);
            branch(bx + (ex - bx) * t, by + (ey - by) * t, angle + random.range(0.3, 0.85) * (i % 2 ? 1 : -1), length * random.range(0.5, 0.72), Math.max(1, thickness - 2));
        }
    };
    branch(x, base, -Math.PI / 2 + side * 0.12, height * 0.5, 5);
}
function paintWallCorner(out: Bitmap, side: 1 | -1, base: number, height: number, random: Random): void {
    const width = 40;
    const edge = side > 0 ? 0 : out.width - 1;
    let drop = 0;
    for (let i = 0; i < width; i++) {
        if (random.chance(0.42)) {
            drop += random.int(1, 9);
        }
        const x = edge + i * side;
        const top = base - height + drop + Math.max(0, i - 24) * 3;
        for (let y = top; y < base + 20; y++) {
            const mortar = y % 5 === 0 || (i + (y % 10 < 5 ? 0 : 4)) % 9 === 0;
            out.set(x, y, y < top + 2 ? SMOKE + 3 : mortar ? SMOKE : SMOKE + 1);
        }
        if (random.chance(0.14)) {
            out.line(x, top, x + random.int(-2, 4) * side, top - random.int(4, 10), EARTH);
        }
    }
    const wx = edge + 9 * side;
    out.rect(side > 0 ? wx : wx - 12, base - Math.round(height * 0.55), 13, 20, 255);
    out.rect(side > 0 ? wx - 1 : wx - 13, base - Math.round(height * 0.55) + 20, 15, 2, SMOKE + 3);
}
/** Dark shapes right in front of the viewer. They frame the picture and leave its middle open. */
export function paintForeground(stage: Stage, random: Random, heavy: 1 | -1): Scenery & { gun: Emplacement } {
    const { factor } = stage.close;
    const margin = stage.margin(factor);
    const top = Math.round(stage.height * 0.3);
    const height = stage.height + 4 - top;
    const out = new Bitmap(stage.width + margin * 2, height);
    const fixtures: Fixture[] = [];
    const nest: 1 | -1 = heavy < 0 ? 1 : -1;
    const tall = random.int(0, 2);
    const tallEdge = nest > 0 ? -1 : 1;
    // The tall piece stands on the side without the machine gun.
    if (tall === 0) {
        paintWallCorner(out, tallEdge < 0 ? 1 : -1, height, 116, random);
    }
    else {
        const x = tallEdge < 0 ? margin + random.int(6, 20) : stage.width + margin - random.int(6, 20);
        if (tall === 1) {
            paintTree(out, x, height, 150, -tallEdge, random);
        }
        else {
            out.line(x, height, x - tallEdge * 9, 26, EARTH, 4).line(x + 2, height, x - tallEdge * 9 + 2, 26, EARTH + 1);
            const tip = x - tallEdge * 9;
            out.rect(tip - 15, 34, 32, 2, EARTH).rect(tip - 15, 33, 32, 1, EARTH + 1);
            for (const dx of [-14, -7, 8, 15]) {
                out.rect(tip + dx, 30, 2, 3, STEEL);
            }
            out.line(tip + tallEdge * -14, 30, tip - tallEdge * 40, height - 12, INK + 2);
        }
    }
    const bagsWidth = random.int(6, 8);
    const bagsX = nest > 0 ? margin + stage.width - bagsWidth * 13 + 14 : margin - 16;
    paintBags(out, bagsX, height, bagsWidth, 5, random);
    const fence = tallEdge < 0 ? [margin - 30, margin + random.int(70, 96)] : [stage.width + margin - random.int(70, 96), stage.width + margin + 30];
    paintWireFence(out, fence[0], fence[1], height, random);
    for (let x = 0; x < out.width; x++) {
        const reach = 3 + Math.round(2.5 * Math.sin(x * 0.06 + factor) + 1.5 * Math.sin(x * 0.17));
        out.rect(x, height - reach, 1, reach, OLIVE);
        if (random.chance(0.2)) {
            out.line(x, height - reach, x + random.int(-3, 3), height - reach - random.int(3, 9), random.chance(0.5) ? OLIVE + 1 : OLIVE);
        }
    }
    const gunX = nest > 0 ? bagsX + 32 : bagsX + bagsWidth * 13 - 36;
    return {
        bitmap: out, top, left: -margin, fixtures,
        gun: { x: gunX - margin, y: top + height - 28, side: nest > 0 ? -1 : 1 },
    };
}

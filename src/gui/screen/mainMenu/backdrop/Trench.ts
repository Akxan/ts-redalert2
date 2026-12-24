import { Bitmap } from "./Bitmap";
import { BAYER8, CLEAR, EARTH, INK, SMOKE, STEEL } from "./Palette";
import type { Random } from "./Random";
import type { Fixture, Scenery } from "./Skyline";
import type { Stage } from "./Stage";
export interface TrenchArt extends Scenery {
    readonly factor: number;
    /** Row on which the garrison stands. */
    readonly step: number;
    /** Sandbags along the edge, drawn over the legs of the garrison. */
    readonly parapet: Bitmap;
    readonly parapetTop: number;
}
/** A fire trench across the lower edge of the picture: planked wall, duckboards, sandbags, dugout. */
export function paintTrench(stage: Stage, random: Random, light: number): TrenchArt {
    const factor = stage.factorAt(stage.shore + 8);
    const margin = stage.margin(factor);
    const top = stage.shore - 4;
    const width = stage.width + margin * 2;
    const out = new Bitmap(width, stage.height - top);
    const fixtures: Fixture[] = [];
    const wallTop = 6;
    const floor = out.height - 9;
    for (let x = 0; x < width; x++) {
        const lip = wallTop - 4 + Math.round(1.2 * Math.sin(x * 0.09) + 0.8 * Math.sin(x * 0.23));
        out.rect(x, lip, 1, wallTop - lip + 1, EARTH + 1);
        out.set(x, lip, x % 5 === 0 ? EARTH + 3 : EARTH + 2);
    }
    // Horizontal planks between posts. Light falls in from above, so the wall darkens towards the floor.
    for (let y = wallTop; y < floor; y++) {
        const depth = (y - wallTop) / (floor - wallTop);
        for (let x = 0; x < width; x++) {
            const dither = BAYER8[((y & 7) << 3) | (x & 7)] / 64;
            const seam = (y - wallTop) % 6 === 5;
            const knot = Math.imul(x * 31 + (Math.floor((y - wallTop) / 6) * 97), 0x9e3779b1) >>> 27 === 3;
            const tone = seam ? 0 : depth * 1.9 + dither * 0.7 > 1.35 ? 0 : knot || depth + dither * 0.5 > 0.75 ? 1 : (y - wallTop) % 6 === 0 ? 3 : 2;
            out.set(x, y, tone === 0 ? EARTH : EARTH + tone - (tone > 1 && depth > 0.4 ? 1 : 0));
        }
    }
    for (let x = random.int(0, 20); x < width; x += random.int(26, 40)) {
        const post = random.int(3, 4);
        out.rect(x, wallTop - 2, post, floor - wallTop + 2, EARTH + 1);
        out.rect(light > 0 ? x + post - 1 : x, wallTop - 2, 1, floor - wallTop + 2, EARTH + 3);
        out.rect(light > 0 ? x - 1 : x + post, wallTop, 1, floor - wallTop, INK + 1);
    }
    // Ledge on which the riflemen stand, on short struts.
    const ledge = wallTop + 14;
    for (let x = 0; x < width; x++) {
        out.rect(x, ledge, 1, 2, x % 17 === 0 ? EARTH + 1 : EARTH + 3).set(x, ledge, x % 17 === 0 ? EARTH + 2 : EARTH + 4);
        out.set(x, ledge + 2, INK + 1);
        if (x % 34 === 5) {
            out.line(x, ledge + 2, x, floor, EARTH + 2, 2).line(x - 5, ledge + 2, x, ledge + 8, EARTH + 1);
        }
    }
    // Duckboards over black mud.
    out.rect(0, floor, width, out.height - floor, INK + 1);
    for (let x = 0; x < width; x += 5) {
        out.rect(x, floor + 2, 4, 2, EARTH + 2).rect(x, floor + 2, 4, 1, EARTH + 3);
        out.rect(x + 1, floor + 5, 4, 3, EARTH + 1).rect(x + 1, floor + 5, 4, 1, EARTH + 2);
    }
    const dugout = margin + random.int(50, stage.width - 90);
    out.rect(dugout - 3, ledge + 2, 32, floor - ledge - 2, EARTH + 1).rect(dugout - 3, ledge + 2, 32, 1, EARTH);
    out.rect(dugout, ledge + 4, 26, floor - ledge - 4, INK);
    fixtures.push({ kind: "lamp", x: dugout + 13 - margin, y: top + ledge + 6, size: 1, phase: random.next() });
    paintClutter(out, random, margin, floor, dugout);
    const parapet = paintParapet(width, random);
    return {
        bitmap: out, top, left: -margin, fixtures, factor,
        step: top + wallTop + 13,
        parapet, parapetTop: top - 6,
    };
}
function paintClutter(out: Bitmap, random: Random, margin: number, floor: number, dugout: number): void {
    for (let i = 0; i < 7; i++) {
        const x = margin + random.int(-10, out.width - margin * 2);
        if (Math.abs(x - dugout - 12) < 26) {
            continue;
        }
        if (random.chance(0.45)) {
            out.rect(x, floor - 6, 13, 7, EARTH + 2).rect(x, floor - 6, 13, 1, EARTH + 4).rect(x, floor - 3, 13, 1, EARTH + 1);
            out.rect(x + 5, floor - 4, 3, 2, SMOKE + 5);
        }
        else {
            out.rect(x, floor - 9, 7, 10, STEEL).rect(x + 5, floor - 9, 2, 10, INK + 4).rect(x + 1, floor - 9, 1, 10, STEEL + 2);
            out.rect(x, floor - 6, 7, 1, INK + 3).rect(x, floor - 2, 7, 1, INK + 3);
        }
    }
    // A ladder for the next assault.
    const x = margin + random.int(20, out.width - margin * 2 - 20);
    for (let y = 2; y < floor; y++) {
        out.set(x + ((floor - y) >> 3), y, EARTH + 4).set(x + 7 + ((floor - y) >> 3), y, EARTH + 3);
        if (y % 5 === 0) {
            out.rect(x + ((floor - y) >> 3), y, 8, 1, EARTH + 4);
        }
    }
}
function paintParapet(width: number, random: Random): Bitmap {
    const out = new Bitmap(width, 12);
    let x = -4;
    while (x < width) {
        const run = random.int(4, 11);
        for (let i = 0; i < run; i++, x += 9) {
            const y = 5 + random.int(0, 1);
            bag(out, x, y + 1);
            if (i > 0 && i < run - 1 && random.chance(0.45)) {
                bag(out, x + 4, y - 4);
            }
        }
        x += random.int(5, 20);
    }
    return out;
}
function bag(out: Bitmap, x: number, y: number): void {
    out.rect(x + 1, y, 7, 5, EARTH + 2).rect(x, y + 1, 9, 3, EARTH + 2);
    out.rect(x + 1, y, 6, 1, EARTH + 4).rect(x + 1, y + 4, 7, 1, EARTH).set(x + 8, y + 2, EARTH + 1).set(x + 4, y + 2, EARTH + 1);
    if (out.get(x - 1, y + 2) === CLEAR) {
        out.set(x, y + 2, EARTH + 1);
    }
}

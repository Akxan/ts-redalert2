import { GLOW_INDEX, RAMP_START, type RampName } from "@/engine/view3d/model/MasterPalette";
import { bayer, createNoise, lumpyOutline, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Fabric } from "../../wreck/sprites/rubbleSprites";
/** What a mark is in: thick armour or a thin sheet of a vehicle, what walls are made of, glass, cloth and rubber, or somebody. */
export type Stuff = "hull" | "thin" | Fabric | "brick" | "plaster" | "tile" | "earth" | "glass" | "cloth" | "rubber" | "flesh";
/** How hot it still is. */
export enum Stage {
    Cold = 0,
    Warm = 1,
    Hot = 2
}
export interface Look {
    readonly stuff: Stuff;
    readonly stage: Stage;
    readonly random: VfxRandom;
}
export type Painter = (canvas: IndexedCanvas, look: Look) => void;
export const ramp = (name: RampName) => Array.from({ length: 8 }, (_, tone) => RAMP_START[name] + tone);
const [steel, gun, soot, stone, timber, wood, rust, red, orange, glass] =
    (["steel", "gun", "asphalt", "stone", "timber", "wood", "brick", "red", "orange", "glass"] as const).map(ramp);
const { fire, flame, hot, tesla } = GLOW_INDEX;
/** What shows where a surface is broken, and what holds it together. */
export interface Material {
    readonly light: number;
    readonly middle: number;
    readonly dark: number;
    readonly bar: number;
}
const STEEL: Material = { light: steel[6], middle: steel[3], dark: gun[1], bar: steel[2] };
const [brick, cream, sand, glassy, cloth] = (["brick", "cream", "sand", "glass", "cloth"] as const).map(ramp);
export const MATERIALS: Record<Stuff, Material> = {
    hull: STEEL,
    thin: STEEL,
    steel: STEEL,
    brick: { light: brick[6], middle: brick[4], dark: brick[1], bar: timber[1] },
    // Below the plaster there are bricks.
    plaster: { light: cream[6], middle: brick[4], dark: brick[2], bar: timber[2] },
    // Below the tiles there are battens and the dark of the loft.
    tile: { light: timber[4], middle: timber[2], dark: gun[1], bar: timber[3] },
    earth: { light: sand[6], middle: sand[4], dark: sand[1], bar: sand[2] },
    glass: { light: glassy[7], middle: glassy[5], dark: gun[0], bar: glassy[6] },
    cloth: { light: cloth[6], middle: cloth[3], dark: gun[0], bar: cloth[2] },
    rubber: { light: soot[4], middle: soot[2], dark: gun[0], bar: soot[3] },
    concrete: { light: stone[6], middle: stone[4], dark: stone[1], bar: rust[3] },
    wood: { light: timber[6], middle: timber[3], dark: wood[1], bar: timber[1] },
    flesh: { light: red[3], middle: red[2], dark: red[0], bar: red[1] },
};
/** Where a pixel is, seen from the middle of a mark: how far as a share of its reach, and its direction. */
export type Measure = (x: number, y: number) => number;
/** Distances from a point, 1 on an uneven outline around it. @param isBlock Walls break along their courses */
export function around(centerX: number, centerY: number, reachX: number, reachY: number, outline: (angle: number) => number, isBlock = false): Measure {
    return (x, y) => {
        const across = (x + 0.5 - centerX) / reachX, down = (y + 0.5 - centerY) / reachY;
        const distance = isBlock ? (Math.abs(across) ** 2.8 + Math.abs(down) ** 2.8) ** (1 / 2.8) : Math.hypot(across, down);
        return distance / outline(Math.atan2(down, across));
    };
}
/** 0 to 1 per texel. A regular pattern would turn into stripes on surfaces that are seen from the side. */
const powder = (x: number, y: number) => {
    const mixed = Math.imul(x * 374761393 + y * 668265263, 1274126177);
    return (bayer(x, y) + ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296 * 1.2) / 2.2;
};
/** Flames and smoke have gone up here: black in the middle, thinner and thinner powder at its edge. */
export function blacken(canvas: IndexedCanvas, random: VfxRandom, centerX: number, footY: number, reachX: number, rise: number, strength = 1): void {
    const lumps = createNoise(random), streaks = createNoise(random), sink = rise * 0.3, fine = 40 / canvas.width;
    canvas.paint((x, y) => {
        const up = footY - y - 0.5, across = (x + 0.5 - centerX) / (reachX * (up > 0 ? 1 - (up / rise) * 0.35 : 1));
        const distance = Math.hypot(across, up > 0 ? up / rise : up / sink);
        const ragged = lumps(x * 0.23 * fine, y * 0.17 * fine) * 0.6 + streaks(x * 0.6 * fine, y * 0.09 * fine) * 0.4;
        const thick = (1.02 - distance + (ragged - 0.5) * 0.8) * strength;
        // What lies below shows through where there is less of it.
        return powder(x, y) > (thick - 0.04) * 1.75 ? 0 : thick > 0.68 ? soot[0] : thick > 0.42 ? soot[1] : thick > 0.24 ? soot[2] : soot[3];
    });
}
/** Lines that lead away from an edge and fork. */
export function crack(canvas: IndexedCanvas, random: VfxRandom, x: number, y: number, angle: number, length: number, dark: number, light: number): void {
    for (let left = length; left > 0;) {
        const step = Math.min(left, random.range(2, 4)), nextX = x + Math.cos(angle) * step, nextY = y + Math.sin(angle) * step;
        canvas.line(x + 1, y + 1, nextX + 1, nextY + 1, light);
        canvas.line(x, y, nextX, nextY, dark);
        if (left > 5 && random.chance(0.3)) {
            crack(canvas, random, nextX, nextY, angle + random.sign() * random.range(0.6, 1.1), left * 0.45, dark, light);
        }
        x = nextX;
        y = nextY;
        angle += random.spread(0.75);
        left -= step;
    }
}
export function crackAround(canvas: IndexedCanvas, random: VfxRandom, reachX: number, reachY: number, count: number, length: number, { dark, light }: Material): void {
    const start = random.next() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
        const angle = start + ((i + random.spread(0.3)) / count) * Math.PI * 2;
        crack(canvas, random, canvas.width / 2 + Math.cos(angle) * reachX, canvas.height / 2 + Math.sin(angle) * reachY, angle, length * random.range(0.6, 1.2), dark, light);
    }
}
/** A patch with drops around it, some of it has run down. */
function paintBlood(canvas: IndexedCanvas, { random, stuff, stage }: Look): void {
    const isWound = stuff === "flesh", { width, height } = canvas;
    // A wound that is no longer fresh has dried.
    const [bright, middle, dark] = !isWound ? [red[3], red[2], red[1]] : stage === Stage.Cold ? [red[2], red[1], red[0]] : [red[5], red[3], red[1]];
    const centerX = width / 2, centerY = height * (isWound ? 0.32 : 0.36), reach = width * (isWound ? 0.36 : random.range(0.2, 0.28));
    const inside = around(centerX, centerY, reach, reach, lumpyOutline(random, 0.36, 5));
    for (let n = isWound ? 0 : random.int(9, 15); n > 0; n--) {
        const angle = random.next() * Math.PI * 2, distance = random.range(1.2, 2.1) * reach;
        canvas.rect(Math.round(centerX + Math.cos(angle) * distance), Math.round(centerY + Math.sin(angle) * distance * 0.8), random.int(1, 2), random.int(1, 2), middle);
    }
    for (let n = isWound ? 1 : random.int(2, 4); n > 0; n--) {
        const x = Math.round(centerX + random.spread(reach * 0.7)), length = random.range(0.3, 0.62) * height;
        canvas.rect(x, Math.round(centerY), random.int(1, 2), Math.round(length), middle);
        canvas.set(x, centerY + length, dark);
    }
    canvas.paint((x, y) => {
        const distance = inside(x, y);
        return distance > 1 ? 0 : distance > 0.72 ? dark : y < centerY && distance < 0.5 ? bright : middle;
    });
    if (isWound) {
        canvas.rect(Math.floor(centerX), Math.floor(centerY), width > 10 ? 2 : 1, width > 10 ? 2 : 1, gun[0]);
    }
}
/** A bright scratch with the lip that it has raised, or the hole of a bullet. */
function paintGraze(canvas: IndexedCanvas, { stuff, random }: Look): void {
    const { width, height } = canvas, { light, middle, dark } = MATERIALS[stuff];
    if (stuff !== "hull") {
        const inside = around(width / 2, height / 2, 2.4, 2.2, lumpyOutline(random, 0.3, 4));
        canvas.paint((x, y) => inside(x, y) > 1 ? 0 : y > height / 2 ? light : middle);
        canvas.rect(width / 2 - 1, height / 2 - 1, 2, 1, gun[0]);
        return;
    }
    const lines = random.int(1, 2), tilt = random.spread(0.12);
    for (let n = 0; n < lines; n++) {
        const length = random.range(0.45, 0.9) * width, from = random.range(0, width - length), y = height / 2 + (n ? random.sign() * random.range(2, 3) : 0);
        for (let i = 0; i < length; i++) {
            const row = y + i * tilt, isThick = i > length * 0.15 && i < length * 0.6 && !n;
            canvas.set(from + i, row + 1, isThick ? steel[4] : i % 3 ? gun[2] : 0);
            canvas.set(from + i, row, i < length * 0.7 ? steel[7] : steel[5]);
            if (isThick) {
                canvas.set(from + i, row - 1, gun[1]);
            }
        }
    }
}
/** A small crater, on a wall the plaster has come off around it. */
function paintPit(canvas: IndexedCanvas, { stuff, random, stage }: Look): void {
    const { width, height } = canvas, { light, middle, dark } = MATERIALS[stuff], isHull = stuff === "hull";
    const reach = width * (isHull ? 0.32 : random.range(0.34, 0.44)), inside = around(width / 2, height / 2, reach, reach * 0.92, lumpyOutline(random, isHull ? 0.16 : 0.26, 5));
    canvas.paint((x, y) => {
        const distance = inside(x, y), down = (y + 0.5 - height / 2) / reach;
        return distance > 1 ? 0 : distance < 0.46 ? stage === Stage.Hot ? flame : gun[0] : down > 0.25 ? light : down < -0.35 ? dark : middle;
    });
    for (let n = isHull ? random.int(1, 3) : random.int(2, 4); n > 0; n--) {
        const angle = random.next() * Math.PI * 2;
        canvas.set(width / 2 + Math.cos(angle) * reach * 1.35, height / 2 + Math.sin(angle) * reach * 1.35, isHull ? steel[6] : middle);
    }
}
function paintScorch(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas;
    blacken(canvas, random, width / 2, height * 0.68, width * 0.47, height * 0.66);
}
/** Branches that electricity has burnt in. They are lit as long as it runs. */
function paintArc(canvas: IndexedCanvas, { random, stage }: Look): void {
    const middle = canvas.width / 2, count = random.int(4, 6), unit = canvas.width / 36, isThick = unit > 2;
    const [core, tip, edge] = stage === Stage.Hot ? [hot, tesla, glass[5]] : stage === Stage.Warm ? [tesla, glass[5], soot[1]] : [soot[0], soot[1], soot[2]];
    for (let i = 0; i < count; i++) {
        let angle = (i / count) * Math.PI * 2 + random.spread(0.5), x = middle, y = middle;
        const steps = random.int(4, 6);
        for (let step = 0; step < steps; step++) {
            const nextX = x + Math.cos(angle) * 3.2 * unit, nextY = y + Math.sin(angle) * 3.2 * unit, own = step < steps / 2 ? core : tip;
            canvas.line(x + 1, y + 1, nextX + 1, nextY + 1, edge);
            if (isThick && step < steps - 1) {
                canvas.line(x - 1, y, nextX - 1, nextY, step < steps / 2 ? tip : edge);
                canvas.line(x, y + 1, nextX, nextY + 1, own);
            }
            canvas.line(x, y, nextX, nextY, own);
            if (random.chance(0.35)) {
                const aside = angle + random.sign() * random.range(0.7, 1.2);
                canvas.line(nextX, nextY, nextX + Math.cos(aside) * 4 * unit, nextY + Math.sin(aside) * 4 * unit, tip);
            }
            x = nextX;
            y = nextY;
            angle += random.spread(0.8);
        }
    }
}
/** The paint has come off along the edge of a hollow: its upper side is in the shade, its lower side catches the light. */
function paintDent(canvas: IndexedCanvas, { stuff, random }: Look): void {
    const { width, height } = canvas, material = MATERIALS[stuff], isHull = stuff === "hull";
    const reachX = width * random.range(0.32, 0.4), reachY = height * random.range(0.3, 0.38);
    const inside = around(width / 2, height / 2, reachX, reachY, lumpyOutline(random, isHull ? 0.1 : 0.16, 4)), noise = createNoise(random);
    if (!isHull) {
        crackAround(canvas, random, reachX, reachY, random.int(2, 4), 6, material);
    }
    canvas.paint((x, y) => {
        const distance = inside(x, y), down = (y + 0.5 - height / 2) / reachY;
        if (distance > 1) {
            return 0;
        }
        if (!isHull) {
            return down < -0.45 ? material.dark : down > 0.5 ? material.light : material.middle;
        }
        return down < -0.2 && distance > 0.45 ? gun[down < -0.6 ? 1 : 2] : down > 0.35 && distance > 0.62 ? steel[noise(x * 0.4, y * 0.4) > 0.6 ? 6 : 4]
            : noise(x * 0.35, y * 0.35) > 0.62 ? gun[3] : 0;
    });
}
/** Runs down the wall in a zigzag. */
function paintCrack(canvas: IndexedCanvas, { stuff, random }: Look): void {
    const { width, height } = canvas, { light } = MATERIALS[stuff], length = height * random.range(0.6, 0.85);
    crack(canvas, random, width / 2 + random.spread(width * 0.15), (height - length) / 2, Math.PI / 2, length, gun[0], light);
    crack(canvas, random, width / 2, height / 2, random.sign() > 0 ? 0.3 : Math.PI - 0.3, length * 0.3, gun[1], light);
}
/** The path of a beam, with drops that have run down from it. */
function paintMelt(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, row = height * 0.28, reach = width * 0.44, unit = Math.max(1, width / 39), thickness = (texels: number) => Math.round(texels * unit);
    const [core, middle, edge] = stage === Stage.Hot ? [hot, flame, fire] : stage === Stage.Warm ? [flame, fire, orange[2]] : [gun[0], soot[0], steel[3]];
    const wave = random.range(0.25, 0.45) / unit, tilt = random.spread(0.12);
    const rowAt = (x: number) => row + (x - width / 2) * tilt + Math.sin(x * wave) * 1.2;
    const draw = (color: number, thick: number, share: number) => {
        for (let x = Math.floor(width / 2 - reach * share); x <= width / 2 + reach * share; x++) {
            canvas.rect(x, Math.round(rowAt(x) - thick / 2), 1, thick, color);
        }
    };
    draw(soot[1], thickness(6), 1);
    draw(edge, thickness(5), 0.92);
    for (let n = random.int(3, 6); n > 0; n--) {
        const x = Math.round(width / 2 + random.spread(reach * 0.75)), top = Math.round(rowAt(x)), length = random.int(4, Math.floor(height * 0.6)), wide = thickness(1.6);
        canvas.rect(x, top, wide + 1, length, edge);
        canvas.rect(x, top, wide, length, middle);
        canvas.rect(x, top + length - 1, wide + 1, wide + 1, core);
    }
    draw(middle, thickness(3), 0.86);
    draw(core, thickness(1.2), 0.8);
}
/** Shot through: torn metal, or a breach in a wall whose thickness shows. */
function paintHole(canvas: IndexedCanvas, look: Look): void {
    if (look.stuff === "hull") {
        pierce(canvas, look, canvas.width * 0.16);
    }
    else {
        breach(canvas, look, canvas.width * 0.34, canvas.height * 0.33, 2);
    }
}
/** A plate has been torn off, or a piece of the wall is gone. */
function paintGap(canvas: IndexedCanvas, look: Look): void {
    if (look.stuff === "hull") {
        strip(canvas, look);
    }
    else {
        breach(canvas, look, canvas.width * 0.38, canvas.height * 0.36, 4);
    }
}
function pierce(canvas: IndexedCanvas, { random, stage }: Look, reach: number): void {
    const { width, height } = canvas, centerX = width / 2, centerY = height * 0.56;
    blacken(canvas, random, centerX, centerY + reach * 1.7, width * 0.46, height * 0.74, 0.92);
    const inside = around(centerX, centerY, reach, reach, lumpyOutline(random, 0.18, 6)), torn = lumpyOutline(random, 0.3, 11);
    canvas.paint((x, y) => {
        const distance = inside(x, y), down = (y + 0.5 - centerY) / reach, angle = Math.atan2(down, (x + 0.5 - centerX) / reach);
        if (distance < 1) {
            return stage === Stage.Hot ? distance < 0.5 ? hot : distance < 0.8 ? flame : fire : stage === Stage.Warm && down > -0.2 ? distance < 0.6 ? fire : red[3] : gun[down > 0.5 ? 1 : 0];
        }
        if (distance > 1.42 * torn(angle)) {
            // Bare metal where the paint has burst off.
            return distance < 1.9 * torn(angle) && bayer(x, y) < 0.5 ? steel[3] : 0;
        }
        return stage === Stage.Hot && distance < 1.25 ? orange[4] : distance < 1.2 && down > 0.3 ? steel[7] : down > 0 ? steel[5] : down > -0.4 ? steel[3] : gun[2];
    });
}
function strip(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), ribs = random.int(4, 6), first = random.int(0, ribs - 1);
    const halfX = width * random.range(0.34, 0.42), halfY = height * random.range(0.32, 0.4);
    canvas.paint((x, y) => {
        const edge = Math.max(Math.abs(x + 0.5 - width / 2) - halfX, Math.abs(y + 0.5 - height / 2) - halfY) + (noise(x * 0.35, y * 0.35) - 0.5) * 3.4;
        if (edge > 0) {
            return 0;
        }
        if (edge > -1.4) {
            return y < height / 2 ? gun[0] : stage === Stage.Cold ? steel[6] : orange[5];
        }
        const rib = (x + first) % ribs;
        return rib === 0 ? steel[3] : rib === 1 ? steel[1] : y < height / 2 - halfY + 4 ? gun[0] : noise(x * 0.5, y * 0.5) > 0.66 ? rust[2] : gun[1];
    });
    for (let n = random.int(2, 4); n > 0; n--) {
        canvas.rect(Math.round(width / 2 + random.spread(halfX * 0.9)), Math.round(height / 2 - halfY - 1 + (random.chance(0.5) ? 0 : halfY * 2)), 2, 2, steel[5]);
    }
}
/** @param settle Lets the edge follow the courses of a wall */
export function breach(canvas: IndexedCanvas, { stuff, random, stage }: Look, reachX: number, reachY: number, bars: number, settle = (measure: Measure): Measure => measure): void {
    const { width, height } = canvas, material = MATERIALS[stuff], { light, middle, dark, bar } = material, thick = Math.max(2, Math.round(reachX * 0.2));
    crackAround(canvas, random, reachX, reachY, random.int(3, 5), reachX * 0.7, material);
    const measure = settle(around(width / 2, height / 2, reachX, reachY, lumpyOutline(random, 0.13, 6), true)), noise = createNoise(random);
    const inside = (x: number, y: number) => measure(x, y) <= 1;
    const slab = Math.round(height / 2 + random.spread(reachY * 0.4));
    canvas.paint((x, y) => {
        if (!inside(x, y)) {
            // What has come loose around it.
            return measure(x, y) < 1.22 && noise(x * 0.4, y * 0.4) > 0.42 ? y > height / 2 ? light : middle : 0;
        }
        if (!inside(x, y + thick)) {
            return noise(x * 0.7, y * 0.7) > 0.4 ? light : middle;
        }
        if (!inside(x - thick, y) || !inside(x + thick, y)) {
            return noise(x * 0.5, y * 0.5) > 0.45 ? middle : dark;
        }
        // Embers lie on the floor in there.
        const low = (y - height / 2) / reachY + (noise(x * 0.28, y * 0.2) - 0.5) * 1.3;
        if (stage !== Stage.Cold && low > (stage === Stage.Hot ? 0 : 0.35)) {
            return low > 0.55 && stage === Stage.Hot ? flame : noise(x * 0.5, y * 0.5) > 0.35 ? fire : red[2];
        }
        return y === slab ? dark : y === slab + 1 ? middle : !inside(x, y - thick * 2) ? gun[0] : noise(x * 0.3, y * 0.3) > 0.7 ? gun[2] : gun[1];
    });
    // Bent bars hang into it.
    for (let n = random.int(bars, bars + 2); n > 0; n--) {
        let x = width / 2 + random.spread(reachX * 0.8), bend = random.spread(0.3);
        for (let y = height / 2 - reachY * 0.95, left = random.range(0.5, 1.1) * reachY; left > 0; left--, y++) {
            canvas.set(x, y, bar);
            x += bend;
            bend += random.spread(0.12);
        }
    }
}
/** Something has run down here for a while. */
function paintLeak(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, length = height * random.range(0.7, 1);
    let x = width / 2 - 1;
    for (let y = 0; y < length; y++) {
        const share = y / length, thick = share < 0.1 ? 2 : share > 0.8 ? 1 : random.int(2, 3);
        x += random.chance(0.12) ? random.sign() : 0;
        canvas.rect(Math.min(width - thick, Math.max(0, Math.round(x))), y, thick, 1, soot[share > 0.6 ? 2 : 1]);
        if (y % 5 === 1) {
            canvas.set(Math.round(x), y, gun[5]);
        }
    }
}
export const PAINTERS = {
    blood: paintBlood, graze: paintGraze, pit: paintPit, scorch: paintScorch, arc: paintArc, dent: paintDent, crack: paintCrack, melt: paintMelt,
    hole: paintHole, gap: paintGap, leak: paintLeak,
} satisfies Record<string, Painter>;

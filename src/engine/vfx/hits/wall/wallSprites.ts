import { lumpyOutline, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteOptions, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Fabric } from "../../wreck/sprites/rubbleSprites";
import { MarkKind, type FlatKind } from "../HitState";
import { Face, SLOPE } from "./WallModel";
const { ink, smoke, steel, earth, fire, blue, snow, red } = INK;
const CABLE_SWING = [-1, -0.5, 0, 0.5, 1];
/** Light and dark tone of what blows out of windows. */
const CLOTHS = [[snow[3], snow[2]], [red[3], red[2]], [earth[5], earth[4]], [blue[4], blue[3]]];
const SHAPES = 3;
const FACES = 3;
/** The side of a hole on which the viewer sees how thick the wall is. */
const NEAR_SIDE: Record<Face, number> = { [Face.Left]: -1, [Face.Right]: 1, [Face.Roof]: 0 };
/** What shows where the surface is broken, from light to dark, and what holds it together. */
interface Stuff {
    readonly light: number;
    readonly middle: number;
    readonly dark: number;
    readonly bar: number;
}
const STUFF: Record<Fabric, Stuff> = {
    concrete: { light: smoke[6], middle: smoke[4], dark: smoke[2], bar: earth[2] },
    steel: { light: steel[3], middle: steel[1], dark: ink[3], bar: steel[0] },
    wood: { light: earth[5], middle: earth[3], dark: earth[1], bar: earth[2] },
};
/** Marks on buildings for the palette row "master". Frame 0 is cold, frame 1 glows. */
export interface WallSprites {
    readonly marks: Record<FlatKind, Record<Fabric, SpriteRef>>;
    /** Torn cable that swings: the frame in the middle hangs straight down. */
    readonly cable: SpriteRef;
    /** Cloth blown out of a window, in four colours. */
    readonly curtain: SpriteRef;
    /** Water that has run down the wall. */
    readonly wet: SpriteRef;
    /** Poles and planks against a wall that is repaired, one variant for each side. */
    readonly scaffold: SpriteRef;
}
type Painter = (canvas: IndexedCanvas, look: { face: Face; stuff: Stuff; isHot: boolean; random: VfxRandom }) => void;
export function defineWallSprites(bank: SpriteBank): WallSprites {
    const define = (kind: string, size: SpriteOptions, paint: Painter): Record<Fabric, SpriteRef> => {
        const one = (fabric: Fabric) => bank.define(`hits.wall.${kind}.${fabric}`, { frames: 1, ...size, variants: SHAPES * FACES },
            (canvas, frame, variant, random) => paint(canvas, { face: Math.floor(variant / SHAPES), stuff: STUFF[fabric], isHot: frame === 1, random }));
        return { concrete: one("concrete"), steel: one("steel"), wood: one("wood") };
    };
    const hot = { frames: 2 };
    const blood = bank.define("hits.wall.blood", { width: 17, height: 21, variants: SHAPES * FACES }, paintBlood);
    return {
        marks: {
            [MarkKind.Blood]: { concrete: blood, steel: blood, wood: blood },
            [MarkKind.Graze]: define("graze", { width: 5, height: 5 }, paintBulletHole),
            [MarkKind.Pit]: define("pit", { width: 11, height: 11 }, paintChip),
            [MarkKind.Scorch]: define("scorch", { width: 29, height: 35 }, paintSoot),
            [MarkKind.Arc]: define("arc", { width: 29, height: 29, ...hot }, paintBurntBranches),
            [MarkKind.Dent]: define("dent", { width: 15, height: 15 }, paintDent),
            [MarkKind.Crack]: define("crack", { width: 23, height: 27 }, paintCrack),
            [MarkKind.Melt]: define("melt", { width: 25, height: 23, ...hot }, paintMelt),
            [MarkKind.Hole]: define("hole", { width: 25, height: 25, ...hot }, (canvas, look) => paintBreach(canvas, look, 5.4, 5.8)),
            [MarkKind.Gap]: define("gap", { width: 37, height: 35, ...hot }, (canvas, look) => paintBreach(canvas, look, 9.5, 8.6)),
        },
        cable: bank.define("hits.cable", { width: 13, height: 17, frames: CABLE_SWING.length, variants: 2, lift: -7 }, paintCable),
        curtain: bank.define("hits.curtain", { width: 13, height: 11, frames: 4, variants: CLOTHS.length }, paintCurtain),
        wet: bank.define("hits.wet", { width: 7, height: 23, variants: 3, lift: -9 }, paintWet),
        scaffold: bank.define("hits.scaffold", { width: 25, height: 35, variants: 2, lift: 11 },
            (canvas, _frame, variant) => paintScaffold(canvas, variant ? -0.5 : 0.5)),
    };
}
/** The image of a mark: its shape comes from the seed. */
export function getMarkImage(sprite: SpriteRef, face: Face, seed: number, isHot: boolean): number {
    return (face * SHAPES + (seed % SHAPES)) * sprite.frames + (isHot && sprite.frames > 1 ? 1 : 0);
}
/** A patch with drops around it, some of it has run down. */
function paintBlood(canvas: IndexedCanvas, _frame: number, _variant: number, random: VfxRandom): void {
    const outline = lumpyOutline(random, 0.4, 5);
    const reach = random.range(2.2, 3.2);
    const [middleX, middleY] = [8, 7];
    const scatter = (count: number, distance: number) => {
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            canvas.set(middleX + Math.cos(angle) * distance * random.range(0.6, 1), middleY + Math.sin(angle) * distance * random.range(0.5, 0.8),
                red[random.int(1, 2)]);
        }
    };
    scatter(9, 7.5);
    canvas.paint((x, y) => {
        const distance = Math.hypot(x - middleX, y - middleY) / (reach * outline(Math.atan2(y - middleY, x - middleX)));
        return distance > 1 ? 0 : distance > 0.7 || y > middleY + 1 ? red[1] : red[2];
    });
    for (let n = random.int(1, 3); n > 0; n--) {
        const x = middleX + random.int(-2, 2);
        canvas.line(x, middleY + 1, x, middleY + random.int(4, 11), red[1]);
    }
}
function paintBulletHole(canvas: IndexedCanvas, { stuff, random }: Parameters<Painter>[1]): void {
    canvas.set(2, 2, ink[1]);
    canvas.set(2, 3, stuff.light);
    if (random.chance(0.6)) {
        canvas.set(3, 2, stuff.middle);
    }
    if (random.chance(0.35)) {
        canvas.set(1, 2, stuff.light);
    }
}
/** Plaster has come off around a small hole. */
function paintChip(canvas: IndexedCanvas, { face, stuff, random }: Parameters<Painter>[1]): void {
    const reach = random.range(2.2, 3.4);
    const inside = createShape(canvas, face, random, reach, reach * 0.9, 0.18);
    canvas.map((x, y) => !inside(x, y) ? 0 : !inside(x, y - 1) ? stuff.dark : !inside(x, y + 1) ? stuff.light : stuff.middle);
    canvas.set(5, 5, ink[1]);
    canvas.set(5 + random.sign(), 5, ink[2]);
}
function paintDent(canvas: IndexedCanvas, { face, stuff, random }: Parameters<Painter>[1]): void {
    const inside = createShape(canvas, face, random, random.range(3.6, 4.6), random.range(3, 4), 0.14);
    canvas.map((x, y) => !inside(x, y) ? 0 : !inside(x, y - 1) || !inside(x - 1, y) ? ink[2] : !inside(x, y + 1) ? stuff.light : stuff.dark);
    addCracks(canvas, random, 4.2, 2, 3, stuff.dark);
}
/** Soot goes up the wall and thins out. */
function paintSoot(canvas: IndexedCanvas, { random }: Parameters<Painter>[1]): void {
    const middle = canvas.width / 2;
    const foot = canvas.height - 7;
    const outline = lumpyOutline(random, 0.28, 6);
    const lean = random.spread(0.12);
    canvas.map((x, y) => {
        const up = (foot - y) / foot;
        const across = (x + 0.5 - middle - (foot - y) * lean) / (up < 0 ? 7 + up * 30 : 8.5 - up * 3.5);
        const along = up < 0 ? -up * 6 : up;
        const distance = Math.hypot(across, along * 0.95) / outline(Math.atan2(along, across));
        return distance > 1 ? 0 : distance < 0.34 ? smoke[0] : distance < 0.66 ? smoke[1] : smoke[2];
    });
    // Its edge breaks up into streaks.
    canvas.map((x, y, color) => color === smoke[2] && ((x * 7 + (y >> 2) * 5) % 9) < 5 ? 0 : color);
}
/** Runs down the wall in a zigzag, with a lit edge here and there. */
function paintCrack(canvas: IndexedCanvas, { stuff, random }: Parameters<Painter>[1]): void {
    const length = random.int(13, canvas.height - 2);
    const end = Math.floor((canvas.height + length) / 2);
    let x = canvas.width / 2 + random.spread(2);
    for (let y = end - length; y < end;) {
        const nextX = x + random.spread(3);
        const nextY = y + random.int(2, 4);
        canvas.line(x, y, nextX, nextY, ink[2]);
        if (random.chance(0.35)) {
            canvas.line(nextX, nextY, nextX + random.sign() * random.range(3, 6), nextY + random.int(1, 4), stuff.dark);
        }
        x = nextX;
        y = nextY;
    }
    canvas.paint((px, py, color) => !color && canvas.get(px - 1, py) === ink[2] && (px + py) % 3 === 0 ? stuff.light : 0);
}
function paintBurntBranches(canvas: IndexedCanvas, { isHot, random }: Parameters<Painter>[1]): void {
    const middle = canvas.width / 2;
    const [root, tip, edge] = isHot ? [snow[4], snow[4], blue[4]] : [ink[1], smoke[2], 0];
    const count = random.int(4, 6);
    for (let i = 0; i < count; i++) {
        let angle = (i / count) * Math.PI * 2 + random.spread(0.5);
        let x = middle;
        let y = middle;
        for (let length = random.int(3, 5); length > 0; length--) {
            const nextX = x + Math.cos(angle) * 3;
            const nextY = y + Math.sin(angle) * 3;
            if (edge) {
                canvas.line(x + 1, y, nextX + 1, nextY, edge);
            }
            canvas.line(x, y, nextX, nextY, length > 2 ? root : tip);
            x = nextX;
            y = nextY;
            angle += random.spread(0.7);
        }
    }
}
/** The path of a beam, with drops that ran down from it. */
function paintMelt(canvas: IndexedCanvas, { face, isHot, random }: Parameters<Painter>[1]): void {
    const [core, middle, edge] = isHot ? [fire[6], fire[4], fire[2]] : [ink[0], ink[2], smoke[2]];
    const tilt = random.spread(0.5) + SLOPE[face];
    const center = canvas.width / 2;
    const reach = random.int(8, 11);
    const draw = (color: number, width: number) => {
        for (let i = -reach; i <= reach; i++) {
            const y = 8 + i * tilt + Math.sin(i * 0.8) * 0.8;
            canvas.rect(Math.floor(center + i), Math.floor(y - width / 2), 1, width, Math.abs(i) > reach - 2 ? edge : color);
        }
    };
    draw(edge, 4);
    for (let n = random.int(2, 4); n > 0; n--) {
        const i = random.int(-reach + 3, reach - 3);
        const y = 8 + i * tilt;
        const length = random.int(3, 8);
        canvas.line(center + i, y, center + i, y + length, middle);
        canvas.set(center + i, y + length, core);
    }
    draw(middle, 2);
    draw(core, 1);
}
/** A hole through the wall: broken edges that catch the light, bent bars, darkness or embers inside. */
function paintBreach(canvas: IndexedCanvas, { face, stuff, isHot, random }: Parameters<Painter>[1], reachX: number, reachY: number): void {
    const inside = createShape(canvas, face, random, reachX, reachY, 0.13);
    const near = NEAR_SIDE[face];
    const [middleX, middleY] = [canvas.width / 2, canvas.height / 2];
    addCracks(canvas, random, Math.min(reachX, reachY), random.int(1, 3), 4, stuff.dark);
    canvas.paint((x, y) => {
        if (inside(x, y)) {
            if (!inside(x, y + 1) || !inside(x, y + 2)) {
                return stuff.light;
            }
            if (!inside(x + near, y) || !inside(x + near * 2, y)) {
                return stuff.middle;
            }
            const depth = (y - middleY) / reachY - Math.abs(x + 0.5 - middleX) / reachX;
            return isHot && depth > -0.5 ? depth > 0.15 ? fire[4] : depth > -0.15 ? fire[3] : fire[1] : inside(x, y - 2) ? ink[1] : ink[0];
        }
        return inside(x, y + 1) ? stuff.dark : inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) ? stuff.middle : 0;
    });
    // Bent bars hang into it.
    for (let n = random.int(2, 3); n > 0; n--) {
        const x = middleX + random.spread(reachX * 0.8);
        let y = middleY - reachY * 0.9 + (x - middleX) * SLOPE[face];
        let bend = random.spread(0.5);
        for (let i = random.int(3, Math.round(reachY)); i > 0; i--) {
            canvas.set(x + bend, y, stuff.bar);
            bend += Math.sign(bend) * 0.45;
            y++;
        }
    }
}
/** Tells whether a pixel lies inside an uneven patch that follows the slope of the wall. */
function createShape(canvas: IndexedCanvas, face: Face, random: VfxRandom, reachX: number, reachY: number, roughness: number): (x: number, y: number) => boolean {
    const outline = lumpyOutline(random, roughness, 6);
    const [middleX, middleY] = [canvas.width / 2, canvas.height / 2];
    return (x, y) => {
        const across = (x + 0.5 - middleX) / reachX;
        const down = (y + 0.5 - middleY - (x + 0.5 - middleX) * SLOPE[face]) / reachY;
        // Walls break along their courses: more a block than a circle.
        return Math.pow(Math.abs(across) ** 2.8 + Math.abs(down) ** 2.8, 1 / 2.8) < outline(Math.atan2(down, across));
    };
}
function addCracks(canvas: IndexedCanvas, random: VfxRandom, from: number, count: number, length: number, color: number): void {
    const start = random.next() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
        let angle = start + ((i + random.spread(0.3)) / count) * Math.PI * 2;
        let x = canvas.width / 2 + Math.cos(angle) * from;
        let y = canvas.height / 2 + Math.sin(angle) * from;
        for (let left = Math.round(length * random.range(0.6, 1)); left > 0; left -= 2) {
            const nextX = x + Math.cos(angle) * 2.4;
            const nextY = y + Math.sin(angle) * 2.4;
            canvas.line(x, y, nextX, nextY, color);
            x = nextX;
            y = nextY;
            angle += random.spread(0.9);
        }
    }
}
function paintCable(canvas: IndexedCanvas, frame: number, variant: number): void {
    const length = variant ? 14 : 10;
    for (let i = 0; i < length; i++) {
        canvas.set(6 + CABLE_SWING[frame] * i * i * (variant ? 0.028 : 0.045), i, i === length - 1 ? earth[4] : ink[0]);
    }
}
function paintCurtain(canvas: IndexedCanvas, frame: number, variant: number): void {
    const [light, dark] = CLOTHS[variant];
    for (let x = 0; x < 10; x++) {
        const fold = x * 0.75 - (frame * Math.PI) / 2;
        canvas.rect(1 + x, Math.round(2 + x * 0.25 + Math.sin(fold) * x * 0.16), 1, 6 - Math.floor(x / 4), Math.cos(fold) > 0 ? light : dark);
    }
}
function paintWet(canvas: IndexedCanvas, _frame: number, _variant: number, random: VfxRandom): void {
    const length = random.int(14, canvas.height);
    for (let y = 0; y < length; y++) {
        const width = y < 3 ? 1 : y > length - 4 ? 1 : random.int(2, 3);
        canvas.rect(3 - (y > 5 && y % 5 < 3 ? 1 : 0), y, width, 1, smoke[2]);
        canvas.set(3, y, y % 4 === 1 ? blue[4] : blue[1]);
    }
}
function paintScaffold(canvas: IndexedCanvas, slope: number): void {
    const foot = (x: number) => Math.round(canvas.height - 8 + (x - 12) * slope);
    for (const x of [2, 12, 22]) {
        canvas.rect(x, foot(x) - 26, 1, 27, earth[4]);
        canvas.rect(x + 1, foot(x) - 26, 1, 27, earth[1]);
    }
    for (const rise of [8, 17, 25]) {
        for (let x = 1; x < 24; x++) {
            canvas.set(x, foot(x) - rise, earth[5]);
            canvas.set(x, foot(x) - rise + 1, earth[2]);
        }
    }
    canvas.line(3, foot(3) - 1, 11, foot(11) - 8, earth[3]);
    canvas.line(13, foot(13) - 9, 21, foot(21) - 17, earth[3]);
}

import { Bitmap } from "../Bitmap";
import { AMBER, BLUE, EARTH, INK, OLIVE, RED, SMOKE, STEEL } from "../Palette";
import type { Side } from "./Vehicles";
interface Paint {
    readonly dark: number;
    readonly body: number;
    readonly lit: number;
    readonly shine: number;
    readonly mark: number;
    readonly markLit: number;
}
const PAINT: readonly Paint[] = [
    { dark: INK + 4, body: STEEL, lit: STEEL + 1, shine: STEEL + 2, mark: BLUE + 3, markLit: BLUE + 4 },
    { dark: OLIVE + 1, body: OLIVE + 2, lit: OLIVE + 3, shine: OLIVE + 4, mark: RED + 3, markLit: RED + 4 },
];
export interface HelicopterArt {
    readonly body: Bitmap;
    /** Rotor hub and tail rotor inside the body picture. */
    readonly hub: readonly [number, number];
    readonly tail: readonly [number, number];
    readonly gun: readonly [number, number];
    readonly rotor: number;
}
/** Gunship with stub wings, faces right. */
export function paintHelicopter(side: Side): HelicopterArt {
    const paint = PAINT[side];
    const out = new Bitmap(52, 20);
    out.polygon([0, 4, 3, 3, 26, 7, 26, 11, 4, 7], paint.body).line(3, 3, 25, 7, paint.lit);
    out.polygon([0, 5, 0, 0, 4, 0, 7, 5], paint.body).line(0, 0, 3, 0, paint.shine).rect(1, 5, 2, 5, paint.dark);
    out.polygon([20, 8, 24, 4, 38, 4, 45, 8, 49, 12, 48, 15, 42, 17, 24, 17, 19, 13], paint.body);
    out.polygon([24, 4, 38, 4, 41, 6, 22, 7], paint.lit).line(24, 4, 37, 4, paint.shine);
    out.polygon([20, 13, 47, 14, 42, 17, 24, 17], paint.dark);
    out.polygon([38, 6, 42, 6, 47, 11, 40, 11], BLUE + 1).line(39, 6, 42, 6, BLUE + 4).line(43, 7, 46, 10, BLUE + 5).line(42, 7, 42, 10, paint.dark);
    out.rect(26, 1, 9, 3, paint.dark).rect(26, 1, 9, 1, paint.lit).rect(30, 0, 2, 2, STEEL);
    out.rect(23, 9, 8, 2, paint.mark).rect(23, 9, 8, 1, paint.markLit);
    out.rect(26, 12, 11, 2, paint.lit).rect(25, 14, 10, 3, INK + 3).rect(34, 14, 2, 3, RED + 3).rect(27, 15, 6, 1, STEEL);
    out.rect(42, 17, 8, 1, INK + 3).rect(43, 16, 3, 2, INK + 4);
    return { body: out, hub: [31, 0], tail: [2, 3], gun: [50, 17], rotor: 25 };
}
/** Tiny gunship for the far distance. */
export function paintFarHelicopter(): Bitmap {
    return Bitmap.fromArt([
        ".........d......",
        "b.....bbbbbb....",
        "bbbbbbbbbbbbbd..",
        "......bbbbbbbbd.",
        ".......dd.dd....",
    ], { b: STEEL, d: INK + 4 });
}
/** Rigid airship: ribbed hull, fins, engine cars and a long gondola. Faces right. */
export function paintAirship(side: Side): { body: Bitmap; props: readonly (readonly [number, number])[]; bay: readonly [number, number]; lamp: readonly [number, number] } {
    const paint = PAINT[side];
    const out = new Bitmap(116, 44);
    const cy = 19;
    const halfAt = (x: number): number => {
        const t = x / 104;
        return t < 0 || t > 1 ? 0 : 15 * Math.pow(Math.sin(Math.pow(t, 0.62) * Math.PI), 0.62);
    };
    for (let i = 0; i <= 104; i++) {
        const x = 110 - i;
        const half = halfAt(i);
        for (let y = -Math.round(half); y <= Math.round(half); y++) {
            const v = half > 0 ? y / half : 0;
            const rib = i % 11 === 0;
            const seam = Math.abs(v + 0.32) < 0.05 || Math.abs(v - 0.3) < 0.05;
            const tone = v < -0.62 ? paint.shine : v < -0.12 ? paint.lit : v < 0.5 ? paint.body : paint.dark;
            const darker = tone === paint.shine ? paint.lit : tone === paint.lit ? paint.body : tone === paint.body ? paint.dark : INK + 2;
            out.set(x, cy + y, rib || seam ? darker : tone);
        }
    }
    // Tail fins, upper one with the army colour.
    out.polygon([6, 17, 0, 2, 12, 2, 28, 12], paint.body).polygon([0, 2, 12, 2, 16, 5, 1, 5], paint.mark).line(0, 2, 12, 2, paint.markLit);
    out.polygon([6, 21, 0, 36, 12, 36, 28, 27], paint.dark).line(1, 35, 12, 35, paint.body);
    out.polygon([4, 17, 20, 17, 24, 21, 2, 22], paint.lit).rect(2, 21, 22, 1, paint.dark);
    // Broad band and chevrons around the hull.
    for (let x = 62; x < 71; x++) {
        const half = Math.round(halfAt(110 - x));
        for (let y = -half; y <= half; y++) {
            if (out.get(x, cy + y) !== 255) {
                out.set(x, cy + y, y < -half * 0.45 ? paint.markLit : y < half * 0.4 ? paint.mark : paint.mark - 1);
            }
        }
    }
    out.polygon([42, 34, 86, 34, 90, 38, 86, 41, 46, 41, 40, 37], paint.body).rect(43, 34, 42, 1, paint.lit).rect(46, 40, 40, 1, paint.dark);
    for (let x = 48; x < 86; x += 5) {
        out.rect(x, 36, 3, 2, x > 78 ? BLUE + 4 : AMBER + 3);
    }
    out.rect(56, 41, 14, 2, INK + 2);
    const props: [number, number][] = [];
    for (const x of [32, 74]) {
        out.line(x + 6, 30, x + 4, 33, INK + 3).rect(x, 32, 10, 5, paint.dark).rect(x, 32, 10, 1, paint.lit).rect(x - 2, 33, 2, 3, INK + 3);
        props.push([x - 3, 34]);
    }
    return { body: out, props, bay: [63, 43], lamp: [89, 38] };
}
/** Swept-wing strike aircraft, faces right. */
export function paintJet(side: Side): Bitmap {
    const paint = PAINT[side];
    const out = new Bitmap(30, 11);
    out.polygon([1, 5, 5, 4, 22, 4, 30, 7, 22, 8, 3, 8], paint.body).line(6, 4, 22, 4, paint.shine);
    out.polygon([2, 5, 0, 0, 4, 0, 10, 4], paint.lit).rect(0, 0, 4, 1, paint.markLit);
    out.polygon([9, 7, 4, 11, 9, 11, 20, 7], paint.dark).line(5, 10, 9, 10, paint.lit);
    out.polygon([18, 4, 20, 2, 23, 3, 25, 5], BLUE + 4).rect(0, 5, 2, 3, INK + 2).rect(11, 6, 5, 1, paint.mark);
    return out;
}
/** Four-engined transport that drops paratroopers, faces right. */
export function paintTransport(side: Side): { body: Bitmap; props: readonly (readonly [number, number])[] } {
    const paint = PAINT[side];
    const out = new Bitmap(74, 26);
    out.polygon([2, 9, 12, 8, 58, 8, 68, 11, 72, 15, 68, 19, 30, 19, 14, 15], paint.body);
    out.line(12, 8, 58, 8, paint.shine).polygon([13, 9, 58, 9, 66, 11, 14, 11], paint.lit);
    out.polygon([30, 19, 68, 19, 72, 15, 20, 16], paint.dark);
    out.polygon([3, 9, 0, 0, 7, 0, 18, 8], paint.body).polygon([0, 0, 7, 0, 10, 2, 1, 3], paint.mark).line(0, 0, 7, 0, paint.markLit);
    out.polygon([60, 9, 65, 9, 68, 12, 61, 12], BLUE + 1).line(61, 9, 65, 10, BLUE + 5);
    for (let x = 22; x < 58; x += 5) {
        out.set(x, 13, AMBER + 3);
    }
    // Wing seen edge-on with two engines in front of it.
    out.polygon([26, 11, 46, 11, 50, 14, 24, 14], paint.lit).line(26, 11, 46, 11, paint.shine).rect(24, 14, 26, 1, paint.dark);
    const props: [number, number][] = [];
    for (const [x, y] of [[44, 14], [49, 10]]) {
        out.rect(x - 6, y - 2, 11, 5, paint.dark).rect(x - 6, y - 2, 11, 1, paint.lit).rect(x + 5, y - 1, 2, 3, INK + 3);
        props.push([x + 7, y]);
    }
    return { body: out, props };
}
/** Canopy and hanging soldier, two swings. */
export function paintParatrooper(side: Side): Bitmap {
    const [canopy, canopyLit, coat] = side === 0 ? [STEEL + 2, STEEL + 3, BLUE + 3] : [SMOKE + 5, SMOKE + 6, EARTH + 3];
    return Bitmap.fromArt([
        "...lllll...",
        ".llccclcc..",
        "lcclccclccc",
        "lccccccclcc",
        "d.d.d.d.d.d",
        ".r...r...r.",
        "..r..r..r..",
        "...r.r.r...",
        "....hh.....",
        "....FF.....",
        "...bbbb....",
        "....bb.....",
        "....LL.....",
        "...L..L....",
    ], { l: canopyLit, c: canopy, d: canopy - 1, r: INK + 4, h: side === 0 ? STEEL + 1 : RED + 3, F: EARTH + 5, b: coat, L: INK + 4 });
}

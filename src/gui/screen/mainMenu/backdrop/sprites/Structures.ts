import { Bitmap } from "../Bitmap";
import { AMBER, BLUE, EARTH, INK, OLIVE, RED, SMOKE, STEEL } from "../Palette";
import type { Side } from "./Vehicles";
export interface TowerArt {
    readonly bitmap: Bitmap;
    /** Column of the foot and offset of the emitter, seen from the bitmap's upper left corner. */
    readonly foot: number;
    readonly tip: readonly [number, number];
    /** Rows that light up one after the other while the tower charges, bottom first. */
    readonly rings: readonly (readonly [number, number])[];
}
/** Coil tower of the red army: riveted base, a stack of copper rings and a ball on top. */
export function paintCoilTower(light: number): TowerArt {
    const out = new Bitmap(31, 70);
    const cx = 15;
    const lit = (color: number) => () => color;
    out.polygon([3, 70, 6, 58, 25, 58, 28, 70], SMOKE + 2).rect(6, 57, 19, 2, SMOKE + 4);
    for (let y = 60; y < 70; y += 4) {
        out.rect(5, y, 21, 1, SMOKE + 1);
    }
    out.rect(12, 61, 7, 9, INK + 1).rect(12, 61, 7, 1, AMBER + 2).rect(5, 66, 3, 3, RED + 3).rect(23, 66, 3, 3, RED + 3);
    // Three legs lean against the core.
    out.line(5, 57, 11, 22, STEEL, 2).line(25, 57, 19, 22, INK + 4, 2);
    out.rect(cx - 2, 18, 5, 40, INK + 3).rect(light > 0 ? cx + 2 : cx - 2, 18, 1, 40, STEEL + 1);
    const rings: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
        const y = 53 - i * 6;
        const half = 9 - i;
        out.rect(cx - half, y, half * 2 + 1, 3, EARTH + 2).rect(cx - half + 1, y - 1, half * 2 - 1, 1, EARTH + 4);
        out.rect(cx - half + 1, y + 3, half * 2 - 1, 1, EARTH);
        out.rect(light > 0 ? cx + half - 3 : cx - half + 1, y, 3, 2, AMBER + 3);
        rings.push([y, half]);
    }
    out.rect(cx - 1, 11, 3, 8, STEEL + 1);
    out.disc(cx, 7, 6, STEEL).disc(cx + light * 1.5, 6, 4, STEEL + 2).disc(cx + light * 2.4, 4.5, 1.6, STEEL + 3);
    out.rim(0, 1, (color, _x, y) => (y < 14 ? INK + 4 : color));
    out.rim(-light, 0, (color, _x, y) => (y > 56 ? SMOKE + 1 : color)).rim(light, 0, (color, _x, y) => (y > 56 ? lit(SMOKE + 5)() : color));
    return { bitmap: out, foot: cx, tip: [cx, 7], rings };
}
/** Beam tower of the blue army: slim tapering mast with a crown of crystals. */
export function paintBeamTower(light: number): TowerArt {
    const out = new Bitmap(29, 76);
    const cx = 14;
    out.polygon([2, 76, 6, 67, 23, 67, 27, 76], STEEL).rect(6, 66, 17, 2, STEEL + 2).rect(4, 72, 21, 1, INK + 4);
    out.rect(11, 70, 7, 6, INK + 2).rect(11, 70, 7, 1, BLUE + 4);
    for (let y = 18; y < 67; y++) {
        const half = 3 + ((y - 18) / 49) * 4;
        for (let x = Math.ceil(cx - half); x <= cx + half; x++) {
            const across = ((x - cx) / half) * light;
            out.set(x, y, across > 0.45 ? STEEL + 3 : across > -0.25 ? STEEL + 1 : INK + 4);
        }
    }
    const rings: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
        const y = 60 - i * 8;
        const half = Math.round(3 + ((y - 18) / 49) * 4);
        out.rect(cx - half, y, half * 2 + 1, 2, BLUE + 1).rect(cx - 1, y, 3, 2, BLUE + 3);
        rings.push([y, half]);
    }
    // Crown: cradle arms around one large and two small crystals.
    out.polygon([4, 19, 24, 19, 20, 24, 8, 24], STEEL).rect(4, 18, 21, 1, STEEL + 3);
    out.line(4, 18, 2, 8, STEEL + 1, 2).line(24, 18, 26, 8, STEEL, 2);
    out.polygon([14, 0, 19, 8, 14, 18, 9, 8], BLUE + 3).polygon([14, 0, light > 0 ? 19 : 9, 8, 14, 18], BLUE + 5);
    out.line(14, 1, 14, 17, BLUE + 4);
    out.polygon([6, 8, 8, 12, 6, 17, 4, 12], BLUE + 3).set(6, 10, BLUE + 5).set(6, 11, BLUE + 5);
    out.polygon([23, 8, 25, 12, 23, 17, 21, 12], BLUE + 3).set(23, 10, BLUE + 5).set(23, 11, BLUE + 5);
    return { bitmap: out, foot: cx, tip: [cx, 7], rings };
}
export interface HowitzerArt {
    readonly carriage: Bitmap;
    readonly barrel: Bitmap;
    /** Wheel that covers the lower end of the barrel. */
    readonly shield: Bitmap;
    readonly muzzle: readonly [number, number];
}
/** Field gun with raised barrel, faces right. */
export function paintHowitzer(side: Side): HowitzerArt {
    const [dark, body, lit, shine] = side === 0 ? [INK + 4, STEEL, STEEL + 1, STEEL + 2] : [OLIVE + 1, OLIVE + 2, OLIVE + 3, OLIVE + 4];
    const carriage = new Bitmap(46, 20);
    carriage.line(2, 18, 24, 8, dark, 3).line(2, 17, 24, 7, lit).rect(0, 16, 5, 4, INK + 3);
    carriage.line(8, 19, 25, 10, body, 2);
    const barrel = new Bitmap(38, 32);
    barrel.line(4, 28, 31, 5, body, 3).line(3, 27, 30, 4, shine).line(2, 28, 13, 19, dark, 5).line(1, 26, 12, 17, lit);
    barrel.line(30, 6, 34, 2, INK + 3, 4).line(30, 4, 33, 1, STEEL + 1).rect(0, 27, 5, 5, INK + 3);
    const shield = new Bitmap(24, 24);
    shield.polygon([11, 1, 17, 0, 19, 14, 10, 15], body).rect(11, 1, 6, 1, shine).line(11, 2, 10, 14, lit).rect(12, 5, 3, 2, INK + 1);
    shield.rect(12, 9, 5, 2, side === 0 ? BLUE + 3 : RED + 3);
    shield.disc(11, 16, 7, INK + 1).disc(11, 16, 5, INK + 3);
    for (const [dx, dy] of [[5, 0], [3, 4], [-3, 4], [-5, 0], [-3, -4], [3, -4]]) {
        shield.line(11, 16, 11 + dx, 16 + dy, lit);
    }
    shield.disc(11, 16, 1, shine);
    return { carriage, barrel, shield, muzzle: [35, 2] };
}
/** Machine gunner in the sandbag nest, large and dark because he is close. Faces right. */
export function paintGunner(side: Side): { body: Bitmap; gun: Bitmap; muzzle: readonly [number, number] } {
    const [helmet, helmetLit, coat, coatLit] = side === 0 ? [STEEL, STEEL + 2, BLUE + 1, BLUE + 2] : [OLIVE + 2, OLIVE + 4, EARTH + 1, EARTH + 2];
    const body = new Bitmap(24, 26);
    body.polygon([2, 26, 1, 17, 5, 12, 13, 11, 18, 15, 19, 26], coat).line(5, 12, 13, 11, coatLit).line(2, 17, 5, 13, coatLit);
    body.polygon([13, 15, 23, 13, 24, 16, 15, 20], coat).line(14, 15, 22, 13, coatLit).rect(21, 12, 3, 4, EARTH + 4);
    body.rect(8, 7, 8, 6, EARTH + 3).rect(13, 8, 3, 4, EARTH + 4).set(14, 8, INK + 1);
    body.polygon([5, 8, 6, 3, 10, 0, 14, 1, 17, 5, 17, 7, 5, 9], helmet).line(7, 3, 10, 1, helmetLit).line(10, 1, 14, 2, helmetLit);
    body.rect(4, 8, 14, 1, INK + 3).line(7, 9, 10, 13, INK + 2);
    if (side === 1) {
        body.rect(14, 3, 2, 2, RED + 4);
    }
    body.rect(4, 15, 6, 8, EARTH + 2).rect(4, 15, 6, 1, EARTH + 4);
    const gun = new Bitmap(40, 14);
    gun.rect(4, 3, 14, 5, INK + 3).rect(4, 3, 14, 1, STEEL + 1).rect(0, 4, 4, 2, INK + 4);
    gun.rect(18, 4, 18, 2, INK + 4).rect(18, 4, 18, 1, STEEL).rect(20, 3, 12, 4, INK + 3).rect(20, 3, 12, 1, STEEL);
    for (let x = 21; x < 32; x += 2) {
        gun.set(x, 5, INK + 1);
    }
    gun.rect(36, 3, 3, 4, INK + 4).rect(36, 3, 3, 1, STEEL + 1).rect(7, 8, 7, 5, OLIVE + 2).rect(7, 8, 7, 1, OLIVE + 4);
    gun.line(16, 8, 12, 13, INK + 3).line(17, 8, 22, 13, INK + 3).rect(9, 1, 4, 2, INK + 3);
    return { body, gun, muzzle: [39, 4] };
}

import { Bitmap } from "../Bitmap";
import { AMBER, BLUE, CLEAR, EARTH, INK, OLIVE, RED, SMOKE, STEEL } from "../Palette";
/** 0 is the blue army on the left, 1 the red army on the right. All art faces right. */
export type Side = 0 | 1;
export interface VehicleArt {
    /** One picture per step of the tracks or wheels. */
    readonly hull: readonly Bitmap[];
    readonly turret?: Bitmap;
    readonly barrel?: Bitmap;
    /** Turret and barrel position relative to the hull picture. */
    readonly turretAt: readonly [number, number];
    readonly barrelAt: readonly [number, number];
    /** Muzzle relative to the hull picture while the gun is at rest. */
    readonly muzzle: readonly [number, number];
    /** Burnt-out picture that stays on the field. */
    readonly wreck: Bitmap;
    /** Pieces that fly off. */
    readonly parts: readonly Bitmap[];
    readonly width: number;
    readonly height: number;
}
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
const RUBBER = INK + 1;
const TRACK = INK + 3;
const TRACK_LIT = STEEL;
function wheel(out: Bitmap, cx: number, cy: number, radius: number, phase: number, paint: Paint): void {
    out.disc(cx, cy, radius, RUBBER);
    out.disc(cx, cy, radius - 1, paint.body);
    out.set(cx, cy, INK + 2);
    // A bolt that walks around the hub makes the turning visible.
    const [bx, by] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[phase % 4];
    out.set(cx + bx, cy + by, paint.shine);
    out.set(cx - bx, cy - by, paint.dark);
}
/** Closed belt around the wheels. Every third link is lit and moves with the phase. */
function belt(out: Bitmap, points: readonly (readonly [number, number])[], phase: number): void {
    let distance = 0;
    for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i];
        const [x1, y1] = points[(i + 1) % points.length];
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let step = 0; step < steps; step++, distance++) {
            const x = Math.round(x0 + ((x1 - x0) * step) / steps);
            const y = Math.round(y0 + ((y1 - y0) * step) / steps);
            out.set(x, y, (distance + 4 - phase) % 4 === 0 ? TRACK_LIT : TRACK);
            out.set(x, y + (y0 === y1 ? (y > 15 ? -1 : 1) : 0), RUBBER);
        }
    }
}
/** Sooty copy: keeps the light and shade of the art, loses its colours. */
function burn(source: Bitmap, paint: Paint): Bitmap {
    return source.clone().each((x, y, color) => {
        const speck = (x * 7 + y * 13 + ((x * y) % 5)) % 17;
        if (speck === 3 && color !== RUBBER) {
            return EARTH + 2;
        }
        if (color === paint.shine || color === paint.markLit || color === AMBER + 4) {
            return speck < 6 ? SMOKE + 3 : SMOKE + 4;
        }
        if (color === paint.lit || color === TRACK_LIT) {
            return speck < 6 ? SMOKE + 2 : SMOKE + 3;
        }
        return color === paint.body || color === paint.mark ? (speck < 5 ? SMOKE + 1 : SMOKE + 2) : speck < 4 ? SMOKE + 1 : SMOKE;
    });
}
function cut(source: Bitmap, x: number, y: number, width: number, height: number): Bitmap {
    const out = new Bitmap(width, height);
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            out.set(px, py, source.get(x + px, y + py));
        }
    }
    return out;
}
function looseParts(paint: Paint): Bitmap[] {
    const tyre = new Bitmap(7, 7);
    wheel(tyre, 3, 3, 3, 0, paint);
    const plate = new Bitmap(9, 5).polygon([0, 1, 8, 0, 9, 4, 2, 5], paint.body);
    plate.rim(0, -1, () => paint.shine);
    const strip = new Bitmap(10, 3);
    for (let i = 0; i < 10; i++) {
        strip.rect(i, i < 3 ? 1 : 0, 1, 2, i % 3 === 0 ? TRACK_LIT : TRACK);
    }
    const hatch = new Bitmap(5, 3).rect(0, 0, 5, 3, paint.dark).rect(1, 0, 3, 1, paint.shine);
    const rod = new Bitmap(8, 2).rect(0, 0, 8, 1, STEEL + 1).rect(0, 1, 8, 1, INK + 3);
    return [tyre, plate, strip, hatch, rod, burn(plate, paint)];
}
/** Fast medium tank with one long gun. */
function mediumTank(side: Side): VehicleArt {
    const paint = PAINT[side];
    const hull = [0, 1, 2, 3].map((phase) => {
        const out = new Bitmap(56, 19);
        out.polygon([5, 8, 50, 8, 54, 12, 50, 17, 7, 17, 2, 12], RUBBER);
        for (const x of [14, 21, 28, 35, 42]) {
            wheel(out, x, 14, 3, phase, paint);
        }
        wheel(out, 7, 12, 3, phase, paint);
        wheel(out, 49, 12, 3, phase, paint);
        belt(out, [[6, 8], [50, 8], [53, 11], [53, 13], [48, 18], [9, 18], [3, 13], [3, 11]], phase);
        // Hull with a sloped nose, then the skirt that hides the upper wheels.
        out.polygon([2, 3, 41, 3, 54, 8, 52, 11, 3, 11], paint.body);
        out.polygon([41, 3, 54, 8, 48, 8, 38, 4], paint.lit);
        out.rect(3, 3, 38, 1, paint.shine).rect(3, 4, 36, 1, paint.lit);
        out.rect(4, 9, 48, 2, paint.dark);
        for (let x = 10; x < 50; x += 8) {
            out.rect(x, 8, 1, 4, INK + 2);
        }
        out.rect(5, 7, 45, 1, paint.lit);
        out.rect(12, 6, 12, 1, paint.mark).rect(12, 5, 12, 1, paint.markLit);
        out.rect(1, 4, 3, 4, INK + 3).set(1, 4, STEEL + 1);
        out.set(52, 7, AMBER + 4).set(51, 7, STEEL + 3);
        out.rect(4, 1, 6, 2, paint.dark).rect(4, 1, 6, 1, paint.lit).rect(11, 1, 3, 2, EARTH + 2);
        return out;
    });
    const turret = new Bitmap(30, 11);
    turret.polygon([3, 10, 1, 6, 6, 3, 19, 2, 26, 5, 27, 9, 24, 11], paint.body);
    turret.polygon([6, 3, 19, 2, 26, 5, 8, 5], paint.lit).rect(7, 2, 12, 1, paint.shine);
    turret.rect(3, 9, 23, 2, paint.dark);
    turret.rect(9, 0, 7, 2, paint.dark).rect(9, 0, 7, 1, paint.shine);
    turret.rect(24, 4, 4, 5, paint.dark).rect(24, 4, 4, 1, paint.lit);
    turret.rect(5, 6, 5, 2, paint.mark).set(5, 6, paint.markLit).set(6, 6, paint.markLit);
    turret.rect(19, 5, 2, 1, INK + 1);
    const barrel = new Bitmap(25, 4);
    barrel.rect(0, 1, 22, 2, paint.body).rect(0, 1, 22, 1, paint.shine).rect(9, 0, 5, 4, paint.dark).rect(9, 0, 5, 1, paint.lit);
    barrel.rect(21, 0, 4, 4, INK + 3).rect(21, 0, 4, 1, STEEL + 1).rect(23, 1, 1, 2, INK);
    return assemble(paint, hull, turret, barrel, [11, -8], [37, -3]);
}
/** Slow heavy tank with twin guns and a round turret. */
function heavyTank(side: Side): VehicleArt {
    const paint = PAINT[side];
    const hull = [0, 1, 2, 3].map((phase) => {
        const out = new Bitmap(64, 23);
        out.polygon([5, 8, 58, 8, 63, 14, 57, 21, 8, 21, 1, 14], RUBBER);
        for (const x of [16, 25, 34, 43]) {
            wheel(out, x, 17, 4, phase, paint);
        }
        wheel(out, 8, 15, 4, phase, paint);
        wheel(out, 54, 15, 4, phase, paint);
        belt(out, [[6, 9], [58, 9], [62, 13], [62, 16], [56, 22], [10, 22], [2, 16], [2, 13]], phase);
        out.polygon([1, 3, 48, 3, 62, 9, 60, 13, 2, 13], paint.body);
        out.polygon([48, 3, 62, 9, 55, 9, 44, 4], paint.lit);
        out.rect(2, 3, 46, 1, paint.shine).rect(2, 4, 43, 1, paint.lit);
        out.rect(3, 11, 56, 2, paint.dark);
        for (let x = 9; x < 58; x += 10) {
            out.rect(x, 9, 1, 6, INK + 2).rect(x + 1, 13, 8, 1, paint.body);
        }
        out.rect(4, 8, 54, 1, paint.lit);
        out.rect(14, 6, 18, 2, paint.mark).rect(14, 6, 18, 1, paint.markLit);
        out.rect(0, 4, 3, 6, INK + 3).rect(0, 4, 3, 1, STEEL + 1);
        out.rect(59, 7, 2, 2, AMBER + 4);
        out.rect(4, 0, 9, 3, EARTH + 1).rect(4, 0, 9, 1, EARTH + 3).rect(8, 0, 1, 3, EARTH);
        return out;
    });
    const turret = new Bitmap(34, 14);
    turret.ellipse(15, 11, 14, 9, paint.body).rect(0, 13, 34, 1, CLEAR);
    turret.each((x, y, color) => (Math.hypot(x - 11, (y - 6) * 1.5) < 5 ? paint.shine : Math.hypot(x - 12, (y - 7) * 1.4) < 8.5 ? paint.lit : y > 9 ? paint.dark : color));
    turret.rect(11, 1, 8, 2, paint.dark).rect(11, 1, 8, 1, paint.shine).rect(21, 0, 1, 3, INK + 3);
    turret.rect(27, 5, 5, 7, paint.dark).rect(27, 5, 5, 1, paint.lit);
    turret.rect(4, 9, 5, 2, paint.mark).rect(5, 8, 3, 1, paint.markLit);
    const barrel = new Bitmap(28, 7);
    for (const y of [0, 4]) {
        barrel.rect(0, y, 25, 2, paint.body).rect(0, y, 25, 1, paint.shine).rect(24, y, 4, 3, INK + 3).rect(24, y, 4, 1, STEEL + 1);
        barrel.rect(10, y, 4, 3, paint.dark);
    }
    return assemble(paint, hull, turret, barrel, [13, -10], [43, -5]);
}
/** Lorry with a rack of rockets on its bed. */
function rocketTruck(side: Side): VehicleArt {
    const paint = PAINT[side];
    const hull = [0, 1, 2, 3].map((phase) => {
        const out = new Bitmap(50, 20);
        out.rect(2, 11, 44, 3, INK + 2);
        for (const x of [8, 17, 40]) {
            out.disc(x, 15, 4, RUBBER);
            wheel(out, x, 15, 3, phase, paint);
        }
        out.polygon([33, 1, 43, 1, 47, 7, 48, 13, 33, 13], paint.body).rect(34, 1, 9, 1, paint.shine);
        out.polygon([39, 3, 43, 3, 45, 7, 39, 7], BLUE + 1).set(40, 4, BLUE + 4).set(41, 4, BLUE + 4);
        out.rect(33, 9, 14, 1, paint.mark).rect(46, 9, 2, 2, AMBER + 4).rect(33, 12, 15, 1, paint.dark);
        out.rect(2, 9, 30, 2, paint.lit).rect(2, 11, 30, 1, paint.dark);
        out.rect(30, 0, 2, 9, INK + 3).set(30, 0, STEEL + 1);
        return out;
    });
    const rack = new Bitmap(32, 18);
    rack.line(7, 13, 7, 17, INK + 3, 2).line(17, 10, 13, 17, INK + 3, 2);
    for (let tube = 0; tube < 3; tube++) {
        for (let i = 0; i < 27; i++) {
            const y = 11 + tube * 3 - Math.round(i * 0.42);
            rack.rect(1 + i, y, 1, 3, i % 9 === 4 ? INK + 3 : paint.body).set(1 + i, y, i % 9 === 4 ? STEEL + 1 : paint.lit);
        }
        rack.rect(28, 1 + tube * 3, 2, 2, RED + 3).set(28, 1 + tube * 3, RED + 5);
    }
    return assemble(paint, hull, rack, undefined, [1, -8], [0, 0]);
}
function assemble(paint: Paint, hull: Bitmap[], turret: Bitmap, barrel: Bitmap | undefined, turretAt: [number, number], barrelAt: [number, number]): VehicleArt {
    const { width, height } = hull[0];
    const charred = burn(hull[0], paint);
    // The burnt hull sags and has lost its upper corner.
    for (let x = 0; x < 9; x++) {
        charred.rect(width - 14 + x, 0, 1, 2 + (x * 5) % 7, CLEAR);
    }
    charred.rect(Math.round(width * 0.35), 0, 9, 5, CLEAR).rect(Math.round(width * 0.35) + 2, 5, 5, 2, SMOKE);
    return {
        hull, turret, barrel, turretAt, barrelAt, width, height,
        muzzle: barrel ? [barrelAt[0] + barrel.width, barrelAt[1] + 2] : [turretAt[0] + turret.width, turretAt[1] + 1],
        wreck: charred,
        parts: [...looseParts(paint), burn(turret, paint), ...(barrel ? [burn(cut(barrel, 4, 0, 15, barrel.height), paint)] : [])],
    };
}
/** Tank for the back lane, about half as big. */
function smallTank(side: Side, heavy: boolean): VehicleArt {
    const paint = PAINT[side];
    const width = heavy ? 29 : 25;
    const hull = [0, 1].map((phase) => {
        const out = new Bitmap(width, 9);
        out.polygon([2, 4, width - 2, 4, width, 6, width - 3, 9, 3, 9, 0, 6], RUBBER);
        for (let x = 4; x < width - 3; x += 4) {
            out.rect(x, 6, 2, 2, paint.body).set(x + phase, 6, paint.lit);
        }
        for (let x = phase; x < width - 4; x += 2) {
            out.set(x + 2, 8, TRACK_LIT);
        }
        out.polygon([1, 1, width - 7, 1, width - 1, 4, width - 2, 5, 1, 5], paint.body);
        out.rect(1, 1, width - 8, 1, paint.shine).rect(2, 4, width - 5, 1, paint.dark).rect(5, 2, 6, 1, paint.mark);
        return out;
    });
    const turret = new Bitmap(heavy ? 14 : 12, 5);
    turret.polygon([1, 5, 0, 3, 3, 1, turret.width - 4, 0, turret.width, 3, turret.width - 1, 5], paint.body);
    turret.rect(3, 1, turret.width - 7, 1, paint.shine).rect(1, 4, turret.width - 2, 1, paint.dark).rect(4, 0, 3, 1, paint.dark);
    const barrel = new Bitmap(11, heavy ? 3 : 1);
    barrel.rect(0, 0, 11, 1, paint.lit).rect(9, 0, 2, 1, INK + 3);
    if (heavy) {
        barrel.rect(0, 2, 11, 1, paint.body).rect(9, 2, 2, 1, INK + 3);
    }
    const charred = burn(hull[0], paint);
    charred.rect(8, 0, 4, 2, CLEAR);
    return {
        hull, turret, barrel, width, height: 9,
        turretAt: [6, -4], barrelAt: [heavy ? 19 : 17, -3],
        muzzle: [heavy ? 30 : 28, -3],
        wreck: charred,
        parts: [new Bitmap(4, 2).rect(0, 0, 4, 1, paint.lit).rect(0, 1, 4, 1, SMOKE), new Bitmap(3, 3).disc(1, 1, 1, RUBBER), burn(turret, paint)],
    };
}
export interface VehicleSet {
    readonly medium: VehicleArt;
    readonly heavy: VehicleArt;
    readonly truck: VehicleArt;
    readonly small: VehicleArt;
    readonly smallHeavy: VehicleArt;
}
export function paintVehicles(side: Side): VehicleSet {
    return {
        medium: mediumTank(side),
        heavy: heavyTank(side),
        truck: rocketTruck(side),
        small: smallTank(side, false),
        smallHeavy: smallTank(side, true),
    };
}

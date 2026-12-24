import { Paving, Surface, type GroundModel } from '@/engine/vfx/core/GroundModel';
import { chanceAt, noiseAt, ramp, type BankTraits, type Trait } from './BankTraits';
import type { BankLine } from './bankLines';
import { bedDepth as depthOf } from './Shallows';
/** World units along the bank from one chance for something to the next. */
const STEP = 26;
/** Kinds of blades, see the shader of the plants. */
export enum Blade {
    Reed = 0,
    /** The brown head of a reed: rides on top of the stem that has the same root. */
    Head,
    Sedge,
    /** Grass that hangs over an edge. */
    Fringe,
}
/** Kinds of solid things, see the shader of the finds. */
export enum Find {
    Stone = 0,
    Wood,
    Pad,
    Flower,
    Floe,
}
/** One blade: root (x, y, z), height, lean at the tip (x, z), width, kind and tone. */
export const BLADE_VALUES = 8;
/** A thing that lies there: middle (x, y, z), size, turn, kind, two random numbers. */
export const FIND_VALUES = 8;
/** Animals of a quiet bank. */
export enum Dweller {
    Dragonfly = 0,
    Frog,
    /** Small fish that keep together. */
    School,
}
/** Where one of them lives: place (x, y, z), kind, direction along the bank (x, z), a random number. */
export const DWELLER_VALUES = 7;
export interface GrowthPlan {
    blades: number[];
    finds: number[];
    dwellers: number[];
}
const trait: Trait = { edge: 0, gravel: 0, green: 0, town: 0 };
/** What grows and lies along the banks of a map. Chosen by the place alone, so that it is the same in every match. */
export function planGrowth(lines: readonly BankLine[], traits: BankTraits, ground: GroundModel): GrowthPlan {
    const blades: number[] = [], finds: number[] = [], dwellers: number[] = [], isCold = ground.isSnowy;
    let salt = 0, atX = 0, atZ = 0;
    const roll = () => chanceAt(Math.round(atX * 8), Math.round(atZ * 8), 1000 + salt++);
    /** Free ground of the map, or water, without a bridge or a building on it. */
    const isFree = (x: number, z: number) => {
        const index = ground.indexAt(x, z);
        return index >= 0 && !ground.hasRoof(x, z) && ground.pavingOf(index) === Paving.None && !ground.isRamp(index) && ground.surfaceOf(index) !== Surface.Hard && ground.surfaceOf(index) !== Surface.Rock;
    };
    const add = (kind: Blade, x: number, z: number, below: number, height: number, leanX: number, leanZ: number, width: number, tone: number) =>
        blades.push(x, ground.mapY(x, z) - below, z, height, leanX, leanZ, width, kind + Math.min(0.999, tone));
    const reeds = (x: number, z: number, way: number, share: number) => {
        const count = 9 + Math.round(roll() * 9), tall = (isCold ? 38 : 50) + 24 * roll() * (0.6 + 0.4 * share);
        for (let i = 0; i < count; i++) {
            const angle = roll() * Math.PI * 2, away = Math.sqrt(roll()) * 27, px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
            const height = tall * (0.62 + 0.45 * roll()), leaning = 0.08 + 0.3 * roll(), to = angle + (roll() - 0.5) * 1.6, lx = Math.cos(to) * leaning, lz = Math.sin(to) * leaning;
            const isHeaded = roll() < 0.26, tone = roll(), below = 2 + depthOf(way);
            add(Blade.Reed, px, pz, below, isHeaded ? height * 1.12 : height, isHeaded ? lx * 0.35 : lx, isHeaded ? lz * 0.35 : lz, isHeaded ? 2.6 : 4.4, tone);
            isHeaded && add(Blade.Head, px, pz, below, height * 1.12, lx * 0.35, lz * 0.35, 5.2, tone);
        }
    };
    const tuft = (kind: Blade, x: number, z: number, outX: number, outZ: number, count: number, height: number, spread: number) => {
        for (let i = 0; i < count; i++) {
            const angle = roll() * Math.PI * 2, away = roll() * spread, leaning = kind === Blade.Fringe ? 0.7 + 0.5 * roll() : 0.35 + 0.5 * roll(), aside = (roll() - 0.5) * 0.7;
            const lx = kind === Blade.Fringe ? outX * leaning - outZ * aside : Math.cos(angle) * leaning, lz = kind === Blade.Fringe ? outZ * leaning + outX * aside : Math.sin(angle) * leaning;
            add(kind, x + Math.cos(angle) * away, z + Math.sin(angle) * away, 1, height * (0.65 + 0.5 * roll()), lx, lz, 4.2, roll());
        }
    };
    const find = (kind: Find, x: number, z: number, below: number, size: number) => finds.push(x, ground.mapY(x, z) - below, z, size, roll() * Math.PI * 2, kind, roll(), roll());
    for (const { count, points, normals, ways } of lines) {
        for (let i = 0, at = 0; i < count - 1; i++) {
            for (; at < ways[i + 1]; at += STEP) {
                const share = (at - ways[i]) / Math.max(1e-3, ways[i + 1] - ways[i]), nx = normals[i * 2], nz = normals[i * 2 + 1];
                const x = atX = points[i * 2] + (points[i * 2 + 2] - points[i * 2]) * share, z = atZ = points[i * 2 + 1] + (points[i * 2 + 3] - points[i * 2 + 1]) * share;
                salt = 0;
                const { edge, gravel, green, town } = traits.at(x - nx * 20, z - nz * 20, trait), calm = 1 - ramp(traits.openAt(x + nx * 90, z + nz * 90), 0.45, 0.9);
                if (town > 0.3 || !isFree(x - nx * 30, z - nz * 30) || !isFree(x + nx * 40, z + nz * 40)) {
                    continue;
                }
                const lush = ramp(noiseAt(x, z, 760, 21), 0.38, 0.62) * green * calm;
                if (roll() < 0.8 * lush) {
                    const way = -14 + 78 * roll() * roll();
                    reeds(x + nx * way + (roll() - 0.5) * 20, z + nz * way + (roll() - 0.5) * 20, way, lush);
                }
                if (edge > 0.45 && roll() < 0.75 * (1 - gravel)) {
                    tuft(Blade.Fringe, x - nx * 4, z - nz * 4, nx, nz, 4 + Math.round(roll() * 4), isCold ? 13 : 18, 13);
                }
                else if (roll() < 0.3 * green + 0.05 * (1 - gravel)) {
                    const way = 16 + 74 * roll();
                    tuft(Blade.Sedge, x - nx * way, z - nz * way, nx, nz, 7 + Math.round(roll() * 6), isCold ? 17 : 26, 11);
                }
                const settle = (kind: Dweller, way: number) => dwellers.push(x + nx * way, ground.mapY(x, z), z + nz * way, kind, -nz, nx, roll());
                if (!isCold && lush > 0.3) {
                    roll() < 0.13 && settle(Dweller.Dragonfly, 30);
                    roll() < 0.16 && settle(Dweller.Frog, 16);
                }
                if (!isCold && calm > 0.4 && roll() < 0.022 && isFree(x + nx * 110, z + nz * 110)) {
                    settle(Dweller.School, 66);
                }
                const rocky = 0.035 + 0.2 * gravel + 0.05 * edge;
                if (roll() < rocky) {
                    const way = -46 + 104 * roll(), size = 7 + 15 * roll() * roll() + 5 * gravel * roll();
                    find(Find.Stone, x + nx * way, z + nz * way, depthOf(way) + size * 0.22, size);
                    if (roll() < 0.55) {
                        const angle = roll() * 6.28, beside = size * (1.1 + 0.8 * roll()), px = x + nx * way + Math.cos(angle) * beside, pz = z + nz * way + Math.sin(angle) * beside;
                        find(Find.Stone, px, pz, depthOf(way) + size * 0.12, size * (0.35 + 0.3 * roll()));
                    }
                }
                if (roll() < 0.011 * (1 - edge)) {
                    find(Find.Wood, x - nx * (22 + 60 * roll()), z - nz * (22 + 60 * roll()), 0, 26 + 26 * roll());
                }
                if (!isCold && calm > 0.6 && roll() < 0.17 * ramp(green, 0.2, 0.6) * ramp(noiseAt(x, z, 900, 23), 0.45, 0.6)) {
                    pads(x, z, nx, nz);
                }
                if (isCold && roll() < 0.13 * (0.35 + 0.65 * calm)) {
                    const way = 40 + 190 * roll();
                    isFree(x + nx * (way + 40), z + nz * (way + 40)) && find(Find.Floe, x + nx * way, z + nz * way, 0, 13 + 22 * roll());
                }
            }
        }
    }
    function pads(x: number, z: number, nx: number, nz: number): void {
        const way = 58 + 70 * roll(), aside = (roll() - 0.5) * 60, count = 4 + Math.round(roll() * 6);
        for (let i = 0; i < count; i++) {
            const angle = roll() * Math.PI * 2, away = Math.sqrt(roll()) * 46, px = x + nx * way - nz * aside + Math.cos(angle) * away, pz = z + nz * way + nx * aside + Math.sin(angle) * away;
            if (isFree(px, pz)) {
                const size = 6.5 + 5 * roll();
                find(Find.Pad, px, pz, 0, size);
                roll() < 0.2 && find(Find.Flower, px + 2, pz + 2, 0, 5.5);
            }
        }
    }
    return { blades, finds, dwellers };
}

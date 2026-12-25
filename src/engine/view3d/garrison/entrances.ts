import type { Vector } from '../model/ModelPack';
import type { HouseShape, Opening } from './openings';
import type { Yard } from './Yard';
/** A part of a model that turns when a door opens. */
export interface Leaf {
    readonly part: number;
    readonly axis: Vector;
    /** Radians when it is wide open. */
    readonly angle: number;
}
/** A door, and the way through it. */
export interface Entrance {
    /** Middle of its threshold. */
    readonly place: Vector;
    /** Out of the house, a level unit vector. */
    readonly nx: number;
    readonly nz: number;
    readonly width: number;
    readonly height: number;
    readonly leaves: readonly Leaf[];
    /** Nothing closes it. */
    readonly isOpen: boolean;
    /** From the place before it to one inside where nobody sees him any more. Heights are above the origin of the house. */
    readonly path: readonly Vector[];
}
/** How far a leaf opens that was cut out of a wall: a little more than square to it, so that nobody bumps into it. */
const WIDE_OPEN = 1.9;
/** World units behind a door in which one turns aside, and how far one goes there to be behind the wall. */
const HALL = 34;
const ASIDE = 62;
/** The same straight ahead, where a model shows its hall. */
const BEYOND = 74;
/** The doors that a model brings along: leaves that know how they turn, and the way through each of them. */
export function readEntrances({ model: { def: { parts, points = {} } }, origins }: HouseShape): Entrance[] {
    const found: Entrance[] = [];
    for (let i = 0; points[`way${i}`]; i++) {
        const way = points[`way${i}`], isLeaf = new RegExp(`^door${i}[a-z]?$`);
        const path = way.at.map((at, k) => at.map((v, axis) => v + origins[(way.parts?.[k] ?? way.part) * 3 + axis]) as Vector);
        const leaves = parts.flatMap(({ name, open }, part) => isLeaf.test(name) && open && 'axis' in open ? [{ part, axis: open.axis, angle: open.angle }] : []);
        if (path.length > 2 && leaves.length) {
            const inside = path[path.length - 1], place = path[path.length - 2], length = Math.hypot(place[0] - inside[0], place[2] - inside[2]) || 1;
            const nx = (place[0] - inside[0]) / length, nz = (place[2] - inside[2]) / length;
            found.push({
                place, nx, nz, width: leaves.length * 40, height: 64, leaves, isOpen: false,
                path: [...path, [inside[0] - nx * BEYOND, inside[1], inside[2] - nz * BEYOND]],
            });
        }
    }
    return found;
}
/**
 * Doors that were found and cut out.
 * @param leaves Their parts, see `HouseShell`
 */
export function createEntrances(doors: readonly Opening[], leaves: readonly (readonly number[])[], yard: Yard): Entrance[] {
    return doors.map(({ x, y, z, nx, nz, width, height, depth, isOpen }, i) => {
        const sill = Math.max(0, y - height / 2), front = Math.max(0, depth), [outX, outZ] = yard.goal(i) ?? [x + nx * (front + 40), z + nz * (front + 40)];
        return {
            place: [x + nx * front, sill, z + nz * front], nx, nz, width, height, isOpen,
            leaves: leaves[i].map((part, n) => ({ part, axis: [0, 1, 0], angle: n ? WIDE_OPEN : -WIDE_OPEN })),
            path: [
                [outX, yard.heightAt(outX, outZ), outZ], [x + nx * front, sill, z + nz * front], [x - nx * HALL, sill, z - nz * HALL],
                [x - nx * HALL + nz * ASIDE, sill, z - nz * HALL - nx * ASIDE],
            ],
        };
    });
}

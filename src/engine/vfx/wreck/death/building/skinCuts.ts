import { Surface } from "../../skin/SkinModel";
import { directions } from "../../solid/directions";
import type { Place, Solid } from "../../solid/Solid";
/** Voxels above the ground from which on something level is a roof and not a yard. */
export const ROOF_HEIGHT = 8;
/** What looks up by more than this is no wall. */
const LEVEL = 0.5;
/** Squares in which a building is looked at from above, in voxels. Its triangles are smaller. */
const SQUARE = 8;
const ROW = 1024;
/** The sides of a building by their numbers: to the front, to the left, to the rear and to the right, and where they are on the map. */
export const SIDES = [[0, -1], [-1, 0], [0, 1], [1, 0]] as const;
/**
 * Finds the roof of a building that was cut out of its model, with everything that stands on it.
 * @param place Centre of the solid in the space of the building
 */
export function findRoof({ places, facings, count, skin }: Solid, place: Place): (voxel: number) => boolean {
    const covered = new Set<number>();
    const squareOf = (voxel: number) => Math.floor((places[voxel * 3] + place.x) / SQUARE) * ROW + Math.floor((places[voxel * 3 + 1] + place.y) / SQUARE);
    const isHigh = (voxel: number) => places[voxel * 3 + 2] + place.z > ROOF_HEIGHT;
    for (let i = 0; i < count; i++) {
        if (isHigh(i)) {
            covered.add(squareOf(i));
        }
    }
    const inner = new Map<number, boolean>();
    const isInner = (square: number): boolean => {
        let known = inner.get(square);
        if (known === undefined) {
            known = [-ROW - 1, -ROW, -ROW + 1, -1, 1, ROW - 1, ROW, ROW + 1].every((step) => covered.has(square + step));
            inner.set(square, known);
        }
        return known;
    };
    // Its walls stand along its edge, so whatever is farther inside and high up is the roof or stands on it.
    return (voxel) => isHigh(voxel) && skin?.surfaces?.[voxel] !== Surface.Broken && (directions[facings[voxel] * 3 + 2] > LEVEL || isInner(squareOf(voxel)));
}
/** Finds the side of a building that a voxel belongs to, as a number of `SIDES`. */
export function findSide({ places, half }: Solid, place: Place, reach: { x: number; y: number }): (voxel: number) => number {
    const front = Math.max(reach.x, half[0] * 0.1), left = Math.max(reach.y, half[1] * 0.1);
    return (voxel) => {
        const x = (places[voxel * 3] + place.x) / front, y = (places[voxel * 3 + 1] + place.y) / left;
        return Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3;
    };
}

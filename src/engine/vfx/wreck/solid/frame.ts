import type { VfxRandom } from "../../core/VfxRandom";
import { encodeDirection } from "./directions";
import { CHAR } from "./paints";
import { Silhouette } from "./Silhouette";
import { createGrain, createPart, range, type Part } from "./Solid";
/** Voxels from one column to the next and from floor to floor. */
const BAY = 21;
const FLOOR = 17;
/** Columns and beams are this thick. */
const THICKNESS = 2;
/** Columns and beams that already fell out. */
const MISSING = 0.12;
/** Directions a beam shows, in turns along its length. */
const SIDES = [encodeDirection(-1, 0, 0), encodeDirection(0, -1, 0), encodeDirection(0, 0, 1)];
/**
 * The columns and beams inside of a building, all that a fire leaves standing. Lengths in voxels: to the front, to the left, up.
 * @param shell What stands around it now, it does not look out anywhere
 */
export function createFrame(length: number, width: number, height: number, shell: Part, random: VfxRandom): Part | undefined {
    const cover = new Silhouette(shell);
    const places: number[] = [];
    const facings: number[] = [];
    const beam = (x: number, y: number, z: number, dx: number, dy: number, dz: number, steps: number) => {
        if (random.chance(MISSING)) {
            return;
        }
        for (let i = 0; i < steps; i++) {
            for (let k = 0; k < THICKNESS * SIDES.length; k++) {
                const aside = Math.floor(k / SIDES.length);
                const front = x + dx * i + (dx ? 0 : aside);
                const left = y + dy * i + (dy ? 0 : aside);
                const up = z + dz * i + (dz ? 0 : -aside);
                if (cover.hides(front, left, up)) {
                    places.push(front, left, up);
                    facings.push(SIDES[k % SIDES.length]);
                }
            }
        }
    };
    const rows = Math.max(1, Math.round(length / BAY));
    const columns = Math.max(1, Math.round(width / BAY));
    const floors = Math.max(1, Math.round(height / FLOOR));
    const stepX = length / rows;
    const stepY = width / columns;
    const stepZ = height / floors;
    for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
            // Whatever stands far inside is hidden by the outer rows anyway.
            if (row > 1 && column > 1 && row < rows && column < columns) {
                continue;
            }
            const x = row * stepX - length / 2;
            const y = column * stepY - width / 2;
            for (let floor = 0; floor < floors; floor++) {
                const z = floor * stepZ;
                beam(x, y, z, 0, 0, 1, stepZ);
                if (row < rows) {
                    beam(x, y, z + stepZ, 1, 0, 0, stepX);
                }
                if (column < columns) {
                    beam(x, y, z + stepZ, 0, 1, 0, stepY);
                }
            }
        }
    }
    const count = facings.length;
    if (!count) {
        return undefined;
    }
    const grain = createGrain(places, random);
    return createPart({ places, facings, paints: grain.map((rough) => CHAR + (rough > 150 ? 2 : 1)), grain, glow: grain.map((rough) => rough < 90 ? 255 - rough : 0), set: shell.solid.set }, range(count));
}

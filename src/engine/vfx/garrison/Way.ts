import type { Point } from "./tools";
/** World units between two places whose height is looked up. */
const STEP = 18;
/** How steep somebody gets up a porch or over a fence: he begins to climb a little before it. */
const STEEPEST = 1.25;
/** x and z, and the height if it is not that of the ground there. */
export type Corner = readonly [x: number, z: number, y?: number];
/** A way through a yard and a door, in the world. */
export class Way {
    readonly length: number;
    /** World units from its beginning to each of its corners. */
    readonly marks: readonly number[];
    private readonly places: number[] = [];
    /** World units from its beginning to each of these places. */
    private readonly at: number[] = [0];
    /** Place where somebody was found last. */
    private last = 0;
    /** @param heightAt Where somebody stands who is outside */
    constructor(corners: readonly Corner[], heightAt: (x: number, z: number) => number) {
        const { places, at } = this;
        const add = (x: number, z: number, y = heightAt(x, z)) => {
            const { length } = places;
            if (length) {
                at.push(at[at.length - 1] + Math.hypot(x - places[length - 3], z - places[length - 1]));
            }
            places.push(x, y, z);
        };
        this.marks = corners.map(([x, z, y], i) => {
            const [fromX, fromZ, fromY] = corners[Math.max(0, i - 1)], steps = Math.ceil(Math.hypot(x - fromX, z - fromZ) / STEP);
            for (let step = 1; step < steps; step++) {
                const share = step / steps, isInside = y !== undefined && fromY !== undefined;
                add(fromX + (x - fromX) * share, fromZ + (z - fromZ) * share, isInside ? fromY + (y - fromY) * share : undefined);
            }
            add(x, z, y);
            return at[at.length - 1];
        });
        const count = at.length;
        for (let i = 1; i < count; i++) {
            places[i * 3 + 1] = Math.max(places[i * 3 + 1], places[i * 3 - 2] - (at[i] - at[i - 1]) * STEEPEST);
        }
        for (let i = count - 2; i >= 0; i--) {
            places[i * 3 + 1] = Math.max(places[i * 3 + 1], places[i * 3 + 4] - (at[i + 1] - at[i]) * STEEPEST);
        }
        this.length = at[count - 1];
    }
    /** @returns Direction there in radians, as in `Figure.face` */
    locate(way: number, target: Point): number {
        const { places, at } = this, end = at.length - 2;
        let i = Math.min(this.last, Math.max(0, end));
        while (i > 0 && at[i] > way) {
            i--;
        }
        while (i < end && at[i + 1] < way) {
            i++;
        }
        this.last = i;
        if (end < 0) {
            [target.x, target.y, target.z] = places;
            return 0;
        }
        const length = at[i + 1] - at[i], share = length > 0 ? Math.min(1, Math.max(0, (way - at[i]) / length)) : 0, a = i * 3;
        target.x = places[a] + (places[a + 3] - places[a]) * share;
        target.y = places[a + 1] + (places[a + 4] - places[a + 1]) * share;
        target.z = places[a + 2] + (places[a + 5] - places[a + 2]) * share;
        return Math.atan2(places[a + 2] - places[a + 5], places[a + 3] - places[a]);
    }
}

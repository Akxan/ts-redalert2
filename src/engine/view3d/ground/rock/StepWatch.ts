import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { CORNERS, SIDES } from './RockRim';
/** World units by which two heights have to differ to be a step. */
const STEP = 1;
/** Number of the first corner among the places of an outline, see `RockRim.outline`. */
const FIRST_CORNER = SIDES.length;
function widen(range: { low: number; high: number }, height: number): void {
    range.low = Math.min(range.low, height);
    range.high = Math.max(range.high, height);
}
/** The four cells that meet at a corner, from the one before it on, and which of their corners it is there. */
const MEETING = [[-1, -1, 3], [0, -1, 0], [0, 0, 1], [-1, 0, 2]] as const;
/** How far the steps around a cell have opened while the ground goes down: 0 as before, 1 as the match has them already. */
export class StepWatch {
    private ground!: GroundModel;
    private rx = 0;
    private ry = 0;
    private readonly heights = [0, 0, 0, 0];
    /** From the lowest to the highest place, as they are shown and as the match has them. */
    private readonly shown = { low: 0, high: 0 };
    private readonly final = { low: 0, high: 0 };
    /** @returns False if everything around the cell lies still, then all of them are open */
    look(ground: GroundModel, index: number): boolean {
        const { width, motion } = ground;
        this.ground = ground;
        this.rx = index % width;
        this.ry = Math.floor(index / width);
        for (let i = 0; i < 9 && motion.isMoving; i++) {
            const x = this.rx + i % 3 - 1, y = this.ry + Math.floor(i / 3) - 1;
            if (x >= 0 && x < width && motion.isMovingAt(x + y * width)) {
                return true;
            }
        }
        return false;
    }
    /**
     * @param place Number of the side of the cell, or that of the corner after them
     * @param u Along x and z within the cell, 0..1
     */
    opened(place: number, u: number, v: number): number {
        const { shown, final } = this;
        shown.low = final.low = Infinity;
        shown.high = final.high = -Infinity;
        if (place < FIRST_CORNER) {
            const { from, to, otherFrom, otherTo, dx, dz } = SIDES[place], [x, z] = CORNERS[from], along = Math.abs(dx ? v - z : u - x);
            this.add(0, 0, from, to, along);
            this.add(dx, dz, otherFrom, otherTo, along);
        }
        else {
            const [x, z] = CORNERS[SIDES[place - FIRST_CORNER].from];
            MEETING.forEach(([dx, dz, corner]) => this.add(x + dx, z + dz, corner, corner, 0));
        }
        const step = final.high - final.low;
        return step < STEP ? 1 : Math.min(1, Math.max(0, (shown.high - shown.low) / step));
    }
    private add(dx: number, dz: number, from: number, to: number, along: number): void {
        const { ground, heights } = this, x = this.rx + dx, y = this.ry + dz, index = x + y * ground.width;
        if (x < 0 || y < 0 || x >= ground.width || y >= ground.height || !ground.contains(index)) {
            return;
        }
        ground.shownCorners(index, heights);
        widen(this.shown, heights[from] + (heights[to] - heights[from]) * along);
        ground.corners(index, heights);
        widen(this.final, heights[from] + (heights[to] - heights[from]) * along);
    }
}

import { PIXEL_RISE } from "../core/SpriteBatch";
import type { BeamColors } from "./beamColors";
import { BEAM_NEARER, hash } from "./beams";
import type { PixelStrokes } from "./PixelStrokes";
import { PIXEL_ASIDE, type Point } from "./ScreenLine";
import type { Stage } from "./Stage";
import { getCraterNearer, getSurfaceY } from "./surface";
/** World units along the ground that look like one pixel sideways. */
const PIXEL_ON_GROUND = 256 / 30 * Math.SQRT1_2;
/** Line between two places that are given in screen pixels to the right of `base` and above it. */
export function strokeBeside(strokes: PixelStrokes, base: Point, right0: number, up0: number, right1: number, up1: number,
    width: number, color: number, coverage: number = 1, nearer: number = BEAM_NEARER, endCoverage: number = coverage,
    endWidth: number = width): void {
    strokes.add(base.x + right0 * PIXEL_ASIDE, base.y + up0 * PIXEL_RISE, base.z - right0 * PIXEL_ASIDE,
        base.x + right1 * PIXEL_ASIDE, base.y + up1 * PIXEL_RISE, base.z - right1 * PIXEL_ASIDE,
        width, color, coverage, nearer, endWidth, endCoverage);
}
/** Pixels between two kinks of a small arc. */
const KINK = 5;
/** Short crackling arc beside `base`. The same seed gives the same shape. */
export function strokeArc(strokes: PixelStrokes, base: Point, right0: number, up0: number, right1: number, up1: number,
    seed: number, colors: BeamColors, coverage: number = 1, nearer: number = BEAM_NEARER): void {
    const length = Math.hypot(right1 - right0, up1 - up0);
    const steps = Math.min(8, Math.max(2, Math.round(length / KINK)));
    const sideX = length ? -(up1 - up0) / length : 0;
    const sideY = length ? (right1 - right0) / length : 0;
    for (let layer = 0; layer < 2; layer++) {
        let right = right0;
        let up = up0;
        for (let step = 1; step <= steps; step++) {
            const t = step / steps;
            const side = step < steps ? (hash(step, seed) - 0.5) * Math.min(12, length * 0.55) : 0;
            const nextRight = right0 + (right1 - right0) * t + sideX * side;
            const nextUp = up0 + (up1 - up0) * t + sideY * side;
            if (layer === 0) {
                strokeBeside(strokes, base, right, up, nextRight, nextUp, 3, colors.dark, coverage * 0.5, nearer);
            }
            else {
                strokeBeside(strokes, base, right, up, nextRight, nextUp, 1, (step & 1) === 0 ? colors.core : colors.light, coverage, nearer);
            }
            right = nextRight;
            up = nextUp;
        }
    }
}
/**
 * Ring that lies on the ground, also in craters and on the water in them.
 * @param radius World units
 * @param gaps 0 to 1, share of the ring that is missing
 */
export function strokeRing({ ctx, floor }: Stage, center: Point, radius: number, width: number, color: number,
    coverage: number, gaps: number, nearer: number): void {
    const steps = Math.min(44, Math.max(8, Math.round((radius / PIXEL_ON_GROUND) * 0.8)));
    let x = center.x + radius;
    let z = center.z;
    let y = getSurfaceY(ctx, x, z, center.y);
    for (let step = 1; step <= steps; step++) {
        const angle = (step / steps) * Math.PI * 2;
        const nextX = center.x + Math.cos(angle) * radius;
        const nextZ = center.z + Math.sin(angle) * radius;
        const nextY = getSurfaceY(ctx, nextX, nextZ, center.y);
        if (hash(step, 1) >= gaps) {
            floor.add(x, y, z, nextX, nextY, nextZ, width, color, coverage,
                nearer + Math.max(getCraterNearer(ctx, x, y, z), getCraterNearer(ctx, nextX, nextY, nextZ)));
        }
        x = nextX;
        y = nextY;
        z = nextZ;
    }
}

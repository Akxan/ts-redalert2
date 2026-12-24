import type { VfxRandom } from "../../core/VfxRandom";
/** A closed line around a centre: factor for the radius per angle from -PI to PI. */
export type Outline = (angle: number) => number;
const STEPS = 128;
const PER_RADIAN = STEPS / (2 * Math.PI);
/** The uneven edge of a hole or a spot. */
export function createOutline(random: VfxRandom, roughness: number): Outline {
    return createLine(random, [2, 3, 4, 5].map((count, n) => ({ count, height: roughness / (n + 1.4) })));
}
/** How far an explosion throws the earth: further in some directions, in lobes of all sizes. */
export function createRays(random: VfxRandom, strength: number): Outline {
    return createLine(random, [3, 5, 8, 13, 21].map((count, n) => ({ count, height: strength / (2 + n * 0.5) })));
}
/** Sum of waves with random places and heights, ready for fast reading. */
function createLine(random: VfxRandom, waves: { count: number; height: number }[]): Outline {
    const factors = new Float32Array(STEPS).fill(1);
    for (const { count, height } of waves) {
        const phase = random.next() * 2 * Math.PI;
        const own = height * random.range(0.5, 1);
        for (let step = 0; step < STEPS; step++) {
            factors[step] += own * Math.sin((count * step) / PER_RADIAN + phase);
        }
    }
    return (angle) => {
        const place = angle * PER_RADIAN;
        const step = Math.floor(place);
        const from = factors[step & (STEPS - 1)];
        return from + (factors[(step + 1) & (STEPS - 1)] - from) * (place - step);
    };
}

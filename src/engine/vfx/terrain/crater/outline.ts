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
/** A factor for every direction, ready for fast reading. */
export function createTable(factor: (angle: number) => number): Outline {
    const factors = new Float32Array(STEPS);
    for (let step = 0; step < STEPS; step++) {
        factors[step] = factor(step / PER_RADIAN);
    }
    return read(factors);
}
/** Sum of waves with random places and heights, ready for fast reading. */
function createLine(random: VfxRandom, waves: { count: number; height: number }[]): Outline {
    const factors = new Float32Array(STEPS).fill(1);
    for (const { count, height } of waves) {
        const phase = random.next() * 2 * Math.PI;
        const own = height * random.range(0.5, 1);
        // Turning a pointer step by step is much faster than a sine for every step.
        const cos = Math.cos(count / PER_RADIAN), sin = Math.sin(count / PER_RADIAN);
        let up = own * Math.sin(phase), along = own * Math.cos(phase);
        for (let step = 0; step < STEPS; step++) {
            factors[step] += up;
            const next = up * cos + along * sin;
            along = along * cos - up * sin;
            up = next;
        }
    }
    return read(factors);
}
function read(factors: Float32Array): Outline {
    return (angle) => {
        const place = angle * PER_RADIAN;
        const step = Math.floor(place);
        const from = factors[step & (STEPS - 1)];
        return from + (factors[(step + 1) & (STEPS - 1)] - from) * (place - step);
    };
}

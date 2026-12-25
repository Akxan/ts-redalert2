import type { HitTools } from "./HitTools";
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** World units of one stroke, how far each kink lies beside the straight way, and the most strokes of one arc. */
const STROKE = 28;
const STRAY = 15;
const MOST_STROKES = 9;
/** Per second, the share of its own length by which a stroke creeps on. */
const PACE = 3;
/** Current jumps over from one place to another: a jagged line that is gone after a moment, and sparks at its end. */
export function strikeArc({ ctx: { random, particles, kit, amount }, types }: HitTools, from: Point, to: Point): void {
    const wayX = to.x - from.x, wayY = to.y - from.y, wayZ = to.z - from.z, strokes = Math.min(MOST_STROKES, Math.max(2, Math.round(Math.hypot(wayX, wayY, wayZ) / STROKE)));
    let { x, y, z } = from;
    for (let i = 1; i <= strokes; i++) {
        const share = i / strokes, stray = i < strokes ? STRAY : 0;
        const nextX = from.x + wayX * share + random.spread(stray), nextY = from.y + wayY * share + random.spread(stray), nextZ = from.z + wayZ * share + random.spread(stray);
        particles.spawn(types.arc, (x + nextX) / 2, (y + nextY) / 2, (z + nextZ) / 2, (nextX - x) * PACE, (nextY - y) * PACE, (nextZ - z) * PACE);
        x = nextX;
        y = nextY;
        z = nextZ;
    }
    kit.burst(types.crackle, amount(3), to.x, to.y, to.z, 150, 170);
    kit.flash((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, 170, "electric", 0.1, 0.7);
}

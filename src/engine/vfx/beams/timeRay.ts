import type { Point } from "../energy/ScreenLine";
import { hash } from "./arcs";
import type { Beams } from "./Beams";
const BLUE = 0x5cb4ff;
const DEEP = 0x3f6fe0;
const PALE = 0xe2f3ff;
const TURNS_PER_UNIT = 1 / 150;
/**
 * The ray that takes things out of time: two threads of light wind around each other and grow apart towards the target, and
 * bits of the target run back along them.
 * @param age Seconds since it began, @param erased Share of the target that is gone
 */
export function strokeTimeRay(beams: Beams, source: Point, target: Point, age: number, erased: number): void {
    const { strokes, detail } = beams;
    if (!strokes) {
        return;
    }
    const dx = target.x - source.x, dy = target.y - source.y, dz = target.z - source.z, length = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1;
    // Two directions at right angles to it.
    const ax = -dz / flat, az = dx / flat, bx = -dx * dy / (flat * length), by = flat / length, bz = -dz * dy / (flat * length);
    const grown = Math.min(1, age / 0.16), pulse = 0.85 + 0.15 * Math.sin(age * 23), steps = Math.max(8, Math.min(46, Math.round(length / 26 * (0.5 + 0.5 * detail))));
    const wide = (t: number) => (9 + 25 * t) * Math.min(1, t * 9) * (1 - 0.55 * Math.max(0, t - 0.86) / 0.14);
    for (let thread = 0; thread < 2; thread++) {
        let px = source.x, py = source.y, pz = source.z;
        for (let i = 1; i <= steps * grown; i++) {
            const t = i / steps, angle = t * length * TURNS_PER_UNIT * Math.PI * 2 - age * 11 + thread * Math.PI, u = Math.cos(angle) * wide(t), v = Math.sin(angle) * wide(t);
            const x = source.x + dx * t + ax * u + bx * v, y = source.y + dy * t + by * v, z = source.z + dz * t + az * u + bz * v;
            // Light runs along the threads towards the target.
            const run = 0.45 + 0.75 * Math.max(0, Math.sin(t * 22 - age * 26 + thread)) ** 6;
            strokes.add(px, py, pz, x, y, z, 1.7, 30, thread ? DEEP : BLUE, run * pulse);
            px = x;
            py = y;
            pz = z;
        }
    }
    strokes.add(source.x, source.y, source.z, source.x + dx * grown, source.y + dy * grown, source.z + dz * grown, 1.4, 150, BLUE, 0.42 * pulse, 0.42 * pulse, 0.8);
    const bits = Math.ceil(14 * detail);
    for (let i = 0; i < bits && grown === 1; i++) {
        const way = (age * (0.55 + 0.35 * hash(i, 4)) + hash(i, 5)) % 1, t = 1 - way * way * 0.9 - 0.05, angle = i * 2.4 + age * 5, r = wide(t) * 0.7, u = Math.cos(angle) * r, v = Math.sin(angle) * r;
        const x = source.x + dx * t + ax * u + bx * v, y = source.y + dy * t + by * v, z = source.z + dz * t + az * u + bz * v;
        strokes.add(x, y, z, x, y, z, 3.4 * (1 - way * 0.6), 26, PALE, 0.9 * Math.min(1, way * 8) * (1 - way));
    }
    strokes.add(source.x, source.y, source.z, source.x, source.y, source.z, 6, 90, PALE, 0.8 * pulse);
    strokes.add(target.x, target.y, target.z, target.x, target.y, target.z, 9 + 9 * erased, 210 + 120 * erased, BLUE, (0.5 + 0.4 * erased) * grown * pulse);
    beams.lamp(source.x, source.y, source.z, 330, BLUE, 0.5 * pulse);
    beams.lamp(source.x + dx * 0.5, source.y + dy * 0.5, source.z + dz * 0.5, 420, BLUE, 0.35 * pulse);
    beams.lamp(target.x, target.y + 40, target.z, 640, BLUE, 0.85 * grown * pulse);
}

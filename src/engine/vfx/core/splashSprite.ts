import { createNoise, type IndexedCanvas } from "./IndexedCanvas";
import type { VfxRandom } from "./VfxRandom";
/** The wall of the crown has fallen back at this time. */
const WALL_END = 0.66;
/** Water shoots up from the middle when the hole closes. */
const JET_START = 0.4;
interface Finger {
    angle: number;
    height: number;
    speed: number;
}
/**
 * A crown of water: a thin wall bursts up around the hole, tears into fingers and drops,
 * and a jet shoots up when the hole closes.
 * @param time 0..1 of its life
 */
export function drawSplash(canvas: IndexedCanvas, time: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const center = canvas.width / 2;
    const reach = center - 2;
    const base = canvas.height - Math.ceil(reach * 0.5) - 2;
    const count = Math.round(4 + reach * 0.13);
    const start = random.range(0, Math.PI * 2);
    const fingers: Finger[] = Array.from({ length: count }, (_, i) => ({
        angle: start + ((i + random.spread(0.3)) / count) * Math.PI * 2,
        height: random.range(0.7, 1.1),
        speed: random.range(0.8, 1.15),
    }));
    const radius = reach * (0.3 + 0.6 * Math.sqrt(time));
    const put = (angle: number, distance: number, up: number, tone: number) =>
        canvas.set(center + Math.cos(angle) * distance, base + Math.sin(angle) * distance * 0.5 - up, tone);
    drawFoamRing(put, radius * 1.12, time, noise);
    const phase = (time + 0.12) / (WALL_END + 0.12);
    if (phase < 1) {
        const tall = reach * 1.05 * Math.sin(Math.PI * Math.pow(phase, 0.8));
        // Far half first, seen from inside.
        drawWall(put, -1, radius, tall, time, fingers, noise);
        drawWall(put, 1, radius, tall, time, fingers, noise);
    }
    drawJet(canvas, center, base, reach, (time - JET_START) / (1 - JET_START));
    for (const { angle, height, speed } of fingers) {
        for (const share of [1, 0.72]) {
            const up = reach * height * share * (4.6 * time * speed - 5.2 * time * time);
            if (time > 0.12 && up > 0) {
                put(angle + share, reach * (0.4 + 0.62 * time * speed) * (0.7 + share * 0.3), up, share === 1 ? 8 : 6);
                put(angle + share, reach * (0.4 + 0.62 * time * speed) * (0.7 + share * 0.3), up + 1, 7);
            }
        }
    }
}
type Put = (angle: number, distance: number, up: number, tone: number) => void;
type Noise = (x: number, y: number) => number;
function drawFoamRing(put: Put, radius: number, time: number, noise: Noise): void {
    const steps = Math.ceil(radius * 9);
    for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const along = angle * radius;
        if (noise(along * 0.45, 20) > time * 0.72) {
            const near = Math.sin(angle) > 0;
            put(angle, radius, 0, near ? 8 : 6);
            if (near && noise(along * 0.6, 50) > 0.35 + time * 0.4) {
                put(angle, radius + 1.3, 0, 7);
            }
        }
    }
}
/** @param side -1 the far half of the wall, 1 the near one */
function drawWall(put: Put, side: number, radius: number, tall: number, time: number, fingers: Finger[], noise: Noise): void {
    const steps = Math.ceil(radius * 6);
    const torn = Math.max(0, time - 0.16) * 1.9;
    for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * side;
        let height = 0.42;
        for (const finger of fingers) {
            const away = Math.abs(Math.atan2(Math.sin(angle - finger.angle), Math.cos(angle - finger.angle)));
            height = Math.max(height, finger.height * (1 - away * 1.5));
        }
        const top = Math.max(1, tall * height);
        const strand = noise(angle * radius * 0.42 + 60, 5);
        for (let up = 0; up <= top; up++) {
            const share = up / top;
            if (strand * 0.7 + noise(angle * radius * 0.5, up * 0.4) * 0.3 < torn * (1.15 - share * 0.5)) {
                continue;
            }
            // The sun is on the left: it lights the near wall from outside and the far one from inside.
            const light = side * -Math.cos(angle);
            const tone = 5.2 + light * 1.4 + (strand - 0.5) * 1.6 + (share > 0.72 ? 1.8 : 0) - (side < 0 ? 0.6 : 0);
            put(angle, radius * (0.84 + 0.3 * share * share), up, Math.max(4, Math.min(8, Math.round(tone))));
        }
    }
}
function drawJet(canvas: IndexedCanvas, center: number, base: number, reach: number, time: number): void {
    if (time <= 0 || time >= 1) {
        return;
    }
    const top = Math.round(reach * 3.4 * time * (1 - time));
    for (let up = 0; up <= top; up++) {
        // It falls apart into drops from the top down.
        if (up > top * (1.7 - time * 1.5) && up % 4 > 1) {
            continue;
        }
        const half = (reach / 11) * (1 - (up / (top + 1)) * 0.7) + (up < 2 ? 1 : 0);
        for (let x = -half; x <= half; x++) {
            canvas.set(center + x, base - up, x < -half * 0.2 ? 8 : x > half * 0.4 ? 5 : 6);
        }
    }
    if (time > 0.3) {
        const drop = base - top - 2 - Math.round(time * 2);
        canvas.set(center, drop, 8);
        canvas.set(center, drop - 1, 7);
    }
}

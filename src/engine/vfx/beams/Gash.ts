import type { Point } from "../energy/ScreenLine";
import { hash } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
const CUTS = 3;
/** Seconds in which a blade runs through the metal, and in which the cut gets cold. */
const RUNS = 0.22;
const GLOWS = 1.2;
/** Something inside cuts its way through a hull: hot lines that run through the metal and glow on. */
export class Gash implements BeamAct {
    private age = 0;
    constructor(private readonly place: Point, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { place: { x, y, z }, seed, age } = this, { strokes } = beams, cool = 1 - (age - RUNS) / GLOWS;
        if (cool <= 0 || !strokes) {
            return false;
        }
        for (let i = 0; i < CUTS; i++) {
            const done = Math.min(1, Math.max(0, age - i * 0.05) / RUNS), angle = hash(i, seed) * Math.PI * 2, tilt = (hash(i, seed + 1) - 0.5) * 1.4, size = 26 + 42 * hash(i, seed + 2);
            const cx = x + (hash(i, seed + 3) - 0.5) * 80, cy = y + (hash(i, seed + 4) - 0.3) * 46, cz = z + (hash(i, seed + 5) - 0.5) * 80;
            const dx = Math.cos(angle) * Math.cos(tilt) * size, dy = Math.sin(tilt) * size, dz = Math.sin(angle) * Math.cos(tilt) * size, end = done * 2 - 1, heat = done < 1 ? 1 : Math.max(0, cool);
            if (done > 0) {
                strokes.add(cx - dx, cy - dy, cz - dz, cx + dx * end, cy + dy * end, cz + dz * end, heat > 0.6 ? 1.6 * heat : 0, 17, heat > 0.55 ? 0xffb04a : 0xff5a22, 0.35 * heat, 0.9 * heat, 0, 70);
            }
            if (done < 1 && done > 0) {
                strokes.add(cx + dx * end, cy + dy * end, cz + dz * end, cx + dx * end, cy + dy * end, cz + dz * end, 3.4, 40, 0xffd08a, 1, undefined, 0, 74);
            }
        }
        beams.lamp(x, y + 30, z, 300, 0xff9a40, age < RUNS + 0.1 ? 0.9 : 0.35 * cool);
        return true;
    }
}

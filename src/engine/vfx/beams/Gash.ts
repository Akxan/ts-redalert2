import type { Anchor } from "../energy/electricity";
import { hash } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
const CUTS = 4;
/** Seconds in which a blade runs through the metal, and in which the cut gets cold. */
const RUNS = 0.22;
const GLOWS = 1.9;
/** World units towards the eye in which the hull does not hide a cut: it goes through to the outside. */
const THROUGH = 230;
/** Something inside cuts its way through a hull: hot lines that run through the metal, glow on and go along with it. */
export class Gash implements BeamAct {
    private age = 0;
    constructor(private readonly anchor: Anchor, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { seed, age } = this, place = this.anchor(), { strokes } = beams, cool = 1 - (age - RUNS) / GLOWS;
        if (cool <= 0 || !strokes || !place) {
            return false;
        }
        const { x, y, z } = place;
        for (let i = 0; i < CUTS; i++) {
            const done = Math.min(1, Math.max(0, age - i * 0.05) / RUNS), angle = hash(i, seed) * Math.PI * 2, tilt = (hash(i, seed + 1) - 0.5) * 1.4, size = 42 + 56 * hash(i, seed + 2);
            const cx = x + (hash(i, seed + 3) - 0.5) * 110, cy = y + (hash(i, seed + 4) - 0.3) * 46, cz = z + (hash(i, seed + 5) - 0.5) * 110;
            const dx = Math.cos(angle) * Math.cos(tilt) * size, dy = Math.sin(tilt) * size, dz = Math.sin(angle) * Math.cos(tilt) * size, end = done * 2 - 1, heat = done < 1 ? 1 : Math.max(0, cool);
            if (done > 0) {
                strokes.add(cx - dx, cy - dy, cz - dz, cx + dx * end, cy + dy * end, cz + dz * end, heat > 0.3 ? 0.6 + 1.8 * heat : 0, 19, heat > 0.55 ? 0xff8a10 : 0xff4400, 0.5 * heat, 1.1 * heat, 0, THROUGH);
            }
            if (done < 1 && done > 0) {
                strokes.add(cx + dx * end, cy + dy * end, cz + dz * end, cx + dx * end, cy + dy * end, cz + dz * end, 4.4, 58, 0xffd08a, 1, undefined, 0, THROUGH);
            }
        }
        beams.lamp(x, y + 30, z, 300, 0xff9a40, age < RUNS + 0.1 ? 0.9 : 0.35 * cool);
        return true;
    }
}

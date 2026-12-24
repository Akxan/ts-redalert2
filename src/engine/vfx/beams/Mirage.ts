import type { Rift } from "../chrono/Rifts";
import type { Anchor } from "../energy/electricity";
import { hash } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
const SECONDS = 0.95;
const SPLINTERS = 18;
/** Share of the light when it comes out: a hull shines in it, leaves do not. */
const ON_STEEL = 0.42;
const lens: Rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 0 };
/** Something hides behind a picture made of light, or comes out of it: the air around it swims, and the picture is written line by line. */
export class Mirage implements BeamAct {
    private age = 0;
    /** @param radius, height Of what it hides, in world units @param appears It comes out: the line runs down instead of up */
    constructor(private readonly anchor: Anchor, private readonly radius: number, private readonly height: number, private readonly appears: boolean, private readonly color: number, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { anchor, radius, height, appears, color, seed, age } = this, t = age / SECONDS, place = anchor(), { strokes, detail, beat } = beams;
        if (!place || t >= 1 || !strokes) {
            return false;
        }
        const { x, y, z } = place, swell = Math.sin(t * Math.PI), middle = y + height * 0.42, written = appears ? 1 - t : t, share = appears ? ON_STEEL : 1;
        Object.assign(lens, { x, y: middle, z, radius: radius * (1.05 + 0.25 * swell), bend: swell * (0.62 + 0.24 * Math.sin(age * 31 + seed)), light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0.35 * swell * Math.sin(age * 17), seed });
        beams.bend(lens);
        beams.waves?.level(x, y, z, radius * 1.4, written * (height + 30), 46, color, share * Math.min(1, swell * 2.2), seed);
        // Lines of the picture that are in the wrong place for a moment.
        const count = Math.round(SPLINTERS * detail * swell);
        for (let i = 0; i < count; i++) {
            const salt = beat * 5 + i * 17 + seed, angle = hash(salt) * Math.PI * 2, far = radius * (0.35 + 0.6 * hash(salt, 1)), up = y + height * hash(salt, 2), size = 14 + 34 * hash(salt, 3);
            const cx = x + Math.cos(angle) * far, cz = z + Math.sin(angle) * far, near = 1 - Math.min(1, Math.abs(up - y - written * height) / (height * 0.45));
            if (near > 0) {
                strokes.add(cx - size, up, cz + size, cx + size, up, cz - size, 0, 11, color, 0.75 * near * swell);
            }
        }
        beams.lamp(x, middle, z, radius * 2.2, color, 0.4 * share * swell);
        return true;
    }
}

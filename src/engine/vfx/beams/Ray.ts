import type { LampSink } from "../core/LampLight";
import type { Point } from "../energy/ScreenLine";
import type { BeamAct, Beams } from "./Beams";
import { hash } from "./arcs";
import { getGlowColor, HotSpot, type BeamHit } from "./HotSpot";
const PIECES = 12;
/** Seconds in which it reaches its target, and in which the air that it has heated cools down. */
const REACHES = 0.045;
const COOLS = 0.85;
const PALE = 0xf2f8ff;
/** Splinters of the light of a crystal, all colours of the rainbow. */
const SPECTRUM = [0xff5a4a, 0xffb040, 0xf6f070, 0x66f08a, 0x5ab8ff, 0xb07aff];
/** A straight beam of light: it is there at once, dust shines in it, it cools from where it came from and leaves a trace in the air. */
export class Ray implements BeamAct {
    private age = 0;
    private readonly glow: number;
    private readonly seed: number;
    /**
     * @param power 1 = splinter, 2 = a single tower or tank, up to 4 when others feed it
     * @param isPrism Light of a crystal: it breaks up into its colours where it hits
     */
    constructor(beams: Beams, private readonly source: Point, private readonly target: Point, color: number, private readonly power: number, private readonly seconds: number,
        hit: BeamHit | undefined, private readonly isPrism: boolean) {
        this.glow = getGlowColor(color);
        this.seed = beams.ctx.random.range(1, 90);
        if (hit?.isMetal) {
            beams.add(new HotSpot(hit.anchor, target, 0.7 + 0.25 * power, power * 0.8));
        }
    }
    play({ strokes, ctx: { wind }, detail }: Beams, dt: number): boolean {
        this.age += dt;
        const { age, seconds, source, target, power, glow, seed } = this, t = age / seconds;
        if (!strokes || age >= seconds + COOLS) {
            return false;
        }
        const reached = Math.min(1, age / REACHES), dx = target.x - source.x, dy = target.y - source.y, dz = target.z - source.z;
        if (t < 1) {
            const burning = 1 - Math.max(0, t - 0.55) / 0.45, pulse = 0.93 + 0.07 * Math.sin(age * 90);
            for (let i = 0; i < PIECES && i / PIECES < reached; i++) {
                const a = i / PIECES, b = Math.min(reached, (i + 1) / PIECES), p0 = coolingAt(t, a), p1 = coolingAt(t, b);
                strokes.add(source.x + dx * a, source.y + dy * a, source.z + dz * a, source.x + dx * b, source.y + dy * b, source.z + dz * b,
                    (1.6 + 2.4 * power) * p0 * pulse, 40 + 13 * power, glow, 1.35 * p0, 1.35 * p1);
            }
            strokes.add(source.x, source.y, source.z, source.x + dx * reached, source.y + dy * reached, source.z + dz * reached, 0, 190 + 60 * power, glow, 0.95 * burning * coolingAt(t, 0.1), 0.95 * burning, 1);
            strokes.add(source.x, source.y, source.z, source.x, source.y, source.z, 6 + 2 * power, 120 + 36 * power, PALE, burning * coolingAt(t, 0));
            if (reached === 1) {
                strokes.add(target.x, target.y, target.z, target.x, target.y, target.z, 8 + 3 * power, 150 + 46 * power, PALE, burning * 1.1);
                if (this.isPrism) {
                    this.split(strokes, burning, detail);
                }
            }
        }
        // Hot air marks its way for a moment longer, until the wind has taken it.
        const rest = (age - seconds * 0.6) / (COOLS + seconds * 0.4);
        if (rest > 0) {
            const drift = Math.max(0, age - seconds) * 0.55;
            for (let i = 0; i < PIECES; i++) {
                const a = i / PIECES, b = (i + 1) / PIECES, lost = Math.min(1, Math.max(0, (hash(i, seed) + 0.75 - rest * 1.75) * 2.2)), rise = 26 * drift * (0.5 + hash(i, seed + 1));
                const x = wind.x * drift * (0.6 + 0.8 * hash(i, seed + 2)), z = wind.z * drift * (0.6 + 0.8 * hash(i, seed + 3));
                strokes.add(source.x + dx * a + x, source.y + dy * a + rise, source.z + dz * a + z, source.x + dx * b + x, source.y + dy * b + rise, source.z + dz * b + z, 0, 30 + 40 * rest, glow, 0.34 * (1 - rest) * lost, 0.34 * (1 - rest) * lost);
            }
        }
        return true;
    }
    shine(lamps: LampSink): void {
        const { source, target, power, age, seconds, glow } = this, t = age / seconds;
        if (t >= 1) {
            return;
        }
        const burning = 1 - Math.max(0, t - 0.55) / 0.45, length = Math.hypot(target.x - source.x, target.z - source.z), count = Math.min(5, 1 + Math.floor(length / 460));
        for (let i = 0; i <= count && i / count <= age / REACHES; i++) {
            const s = i / count, isEnd = i === count;
            lamps.add(source.x + (target.x - source.x) * s, source.y + (target.y - source.y) * s, source.z + (target.z - source.z) * s, isEnd ? 560 + 90 * power : 470 + 50 * power,
                isEnd ? PALE : glow, burning * coolingAt(t, s) * (isEnd ? 0.75 + 0.2 * power : 0.4 + 0.1 * power));
        }
    }
    /** Rays of all colours leave the place that it hits. */
    private split(strokes: Beams["strokes"], burning: number, detail: number): void {
        const { target: { x, y, z }, source, power, seed } = this, count = Math.round((5 + power * 2) * detail);
        for (let i = 0; i < count; i++) {
            // Most of them go on in the direction of the light, and up.
            const angle = Math.atan2(z - source.z, x - source.x) + (hash(i, seed + 5) - 0.5) * 3.6, up = 0.15 + 0.75 * hash(i, seed + 6), far = (90 + 150 * hash(i, seed + 7)) * (0.7 + 0.2 * power) * burning, flat = Math.sqrt(1 - up * up);
            strokes!.add(x, y, z, x + Math.cos(angle) * flat * far, y + up * far, z + Math.sin(angle) * flat * far, 0, 26, SPECTRUM[i % SPECTRUM.length], 0.85 * burning, 0);
        }
    }
}
/** How bright a place on its way is, 0..1: it goes out where it comes from first. @param share Of the way */
function coolingAt(t: number, share: number): number {
    const left = 1 - Math.max(0, t * 1.55 - 0.5 - share * 0.45) / 0.6;
    return left <= 0 ? 0 : Math.min(1, left);
}

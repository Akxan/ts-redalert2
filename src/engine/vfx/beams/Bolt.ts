import type { LampSink } from "../core/LampLight";
import type { Point } from "../energy/ScreenLine";
import { Discharge } from "../glow/Discharge";
import { strokeArc } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
import { getSparkColor, HotSpot, type BeamHit } from "./HotSpot";
/** How often a second it jumps to another way, and how long the last one glows on. */
const JUMPS = 16;
const PALE = 0xdcecff;
/** Electric discharge between two places: it jumps from way to way, the air around it is lit up, and it runs over what it hits. */
export class Bolt implements BeamAct {
    private age = 0;
    private jump = -1;
    private flicker = 1;
    private now = new Discharge();
    private last = new Discharge();
    private readonly glow: number;
    private readonly seed: number;
    /** @param power 1 = soldier, 2 = tank, 3 = coil, 4 = a coil that others feed @param others Who stands so near to the target that it jumps on */
    constructor(beams: Beams, private readonly source: Point, private readonly target: Point, color: number, private readonly power: number, private readonly seconds: number,
        private readonly hit: BeamHit | undefined, private readonly others: readonly (() => Point | undefined)[] = []) {
        this.glow = getSparkColor(color);
        this.seed = beams.ctx.random.range(1, 90);
        if (hit?.isMetal && !hit.isFed) {
            beams.add(new HotSpot(hit.anchor, target, 0.5 + power * 0.15, power * 0.7));
        }
    }
    play(beams: Beams, dt: number): boolean {
        const { ctx: { random }, strokes, marks } = beams, { source, target, power, seconds, glow, hit } = this;
        this.age += dt;
        const t = this.age / seconds, end = 1 + 0.4 / seconds;
        if (!strokes || t >= end) {
            return false;
        }
        // The charge that is left runs over what it has hit.
        const rest = Math.max(0, 1 - Math.max(0, t - 0.5) / (end - 0.5)), size = hit ? Math.max(120, hit.shape.width * 4.6) : 130;
        const at = hit?.anchor(), height = hit ? hit.shape.height * 4 : 0;
        beams.electrify(at?.x ?? target.x, (at?.y ?? target.y - height * 0.5) + height * 0.4, at?.z ?? target.z, size + 26 * power, rest * (0.65 + 0.35 * this.flicker), this.seed);
        if (t >= 1) {
            return true;
        }
        const jump = Math.floor(this.age * JUMPS), detail = beams.detail;
        if (jump !== this.jump) {
            this.jump = jump;
            [this.now, this.last] = [this.last, this.now];
            this.flicker = jump ? 0.62 + 0.5 * random.next() : 1.25;
            this.now.build(random, source, target, { step: 30, sway: 0.085 + 0.015 * power, forks: Math.round((2 + power * 1.6) * detail), twigs: power > 1 && detail > 0.6 ? 2 : 1, lift: 24 + 16 * power });
        }
        const envelope = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38, bright = this.flicker * envelope, fresh = this.age * JUMPS - jump;
        this.now.stroke(strokes, { color: glow, core: 2 + 1.9 * power, power: Math.min(1.5, 1.15 * bright), reach: 170 + 70 * power, near: 34 + 6 * power, dust: 0.6 }, this.seed);
        if (jump) {
            this.last.stroke(strokes, { color: glow, core: 0, power: 0.42 * (1 - fresh) * envelope, reach: 0, near: 26, broken: fresh * 0.8 }, this.seed);
        }
        strokes.add(source.x, source.y, source.z, source.x, source.y, source.z, 5 + 3 * power, 110 + 40 * power, PALE, bright * 0.8);
        strokes.add(target.x, target.y, target.z, target.x, target.y, target.z, 6 + 3 * power, 130 + 40 * power, PALE, bright);
        this.others.forEach((other, i) => {
            const next = other();
            if (next) {
                strokeArc(strokes, target.x, target.y, target.z, next.x, next.y + 45, next.z, 46, jump * 7 + i * 31, glow, bright * 0.9, 2.4, 60);
                beams.electrify(next.x, next.y + 40, next.z, 105, bright * 0.8, this.seed + i);
            }
        });
        if (marks && !hit) {
            marks.add(1, target.x, target.y, target.z, 80 + 24 * power, Math.min(1, t * 6), 1 - t, this.seed);
        }
        return true;
    }
    shine(lamps: LampSink): void {
        const { source, target, power, flicker, seconds, age, glow } = this, t = age / seconds;
        if (t >= 1) {
            return;
        }
        const bright = flicker * (t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38), length = Math.hypot(target.x - source.x, target.z - source.z), count = Math.min(4, 1 + Math.floor(length / 520));
        for (let i = 0; i <= count; i++) {
            const s = i / count, isEnd = i === count;
            lamps.add(source.x + (target.x - source.x) * s, source.y + (target.y - source.y) * s + 40, source.z + (target.z - source.z) * s,
                (isEnd ? 620 : 480) + 130 * power, isEnd ? PALE : glow, bright * (isEnd ? 1.1 : 0.55) * (0.6 + 0.14 * power));
        }
    }
}
/** Who else stands so close to a target that electricity jumps over. */
export function findNeighbours(lists: readonly Iterable<any>[], target: any, place: Point, reach: number, most: number, follow: (object: any) => () => Point | undefined): (() => Point | undefined)[] {
    const found: { far: number; object: any }[] = [];
    for (const list of lists) {
        for (const object of list) {
            if (object !== target && object.isSpawned) {
                const { x, y, z } = object.position.worldPosition, far = Math.hypot(x - place.x, z - place.z);
                if (far < reach && Math.abs(y - place.y) < 220) {
                    found.push({ far, object });
                }
            }
        }
    }
    return found.sort((a, b) => a.far - b.far).slice(0, most).map(({ object }) => follow(object));
}

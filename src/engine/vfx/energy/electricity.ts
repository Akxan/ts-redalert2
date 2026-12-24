import type { VfxContext } from "../core/VfxContext";
import { ELECTRIC, getLightColor, type BeamColors } from "./beamColors";
import { hash, strokeBolt } from "./beams";
import { BoltShape } from "./BoltShape";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { strokeArc, strokeBeside } from "./strokeShapes";
import { getCraterNearer, getSurfaceY, isWet } from "./surface";
import type { ObjectShape } from "./weaponEnergy";
/** Where something is right now, undefined when it is gone. */
export type Anchor = () => Point | undefined;
/** Colour table for sparks of a colour 0xRRGGBB. */
export function getSparkRow({ ctx: { palette } }: Stage, color: number): number {
    const light = getLightColor(color);
    return palette.row(light === "blood" ? "fire" : light);
}
/** Arcs that jump around on something electrified. */
export function strokeCrackle({ front, beat }: Stage, base: Point, { width, height }: ObjectShape, arcs: number,
    colors: BeamColors, salt: number = 0): void {
    for (let i = 0; i < arcs; i++) {
        // Every arc keeps its shape for two beats, half of them change at a time.
        const seed = Math.floor((beat + i) / 2) * 13 + i * 57 + salt;
        const start = hash(seed) * Math.PI * 2;
        const end = start + (hash(seed, 1) < 0.5 ? -1 : 1) * (0.6 + hash(seed, 2) * 1.1);
        const inset = 0.65 + hash(seed, 3) * 0.35;
        const right0 = Math.cos(start) * width * 0.5 * inset;
        const up0 = height * (0.5 + Math.sin(start) * 0.5 * inset);
        const right1 = Math.cos(end) * width * 0.5;
        const up1 = height * (0.5 + Math.sin(end) * 0.5);
        strokeArc(front, base, right0, up0, right1, up1, seed, colors);
        strokeBeside(front, base, right0, up0, right0, up0, 2, colors.core);
    }
}
/** The charge that is left on something after a hit. */
export class Crackle implements Act {
    private age = 0;
    /** @param sparks Name of their colours, if those of the arcs do not tell it */
    constructor(private anchor: Anchor, private shape: ObjectShape, private seconds: number, private arcs: number,
        private colors: BeamColors = ELECTRIC, private sparks?: string) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const base = this.anchor();
        if (!base || this.age >= this.seconds) {
            return false;
        }
        const { ctx, kinds } = stage;
        strokeCrackle(stage, base, this.shape, Math.ceil(this.arcs * (1 - this.age / this.seconds)), this.colors, Math.round(base.x));
        if (ctx.random.chance(dt * 7 * stage.detail)) {
            const right = ctx.random.spread(this.shape.width * 0.35);
            ctx.particles.spawn(kinds.spark, base.x + right * 4, base.y + this.shape.height * 4, base.z - right * 4,
                ctx.random.spread(160), ctx.random.range(100, 300), ctx.random.spread(160), 1, this.sparks ? ctx.palette.row(this.sparks) : getSparkRow(stage, this.colors.bright));
        }
        return true;
    }
}
const CREEP_SECONDS = 0.4;
const CREEP_STEP = 46;
/** World units that it climbs in one step: down into a crater, but not down a cliff or off a bridge. */
const CREEP_CLIMB = 70;
/** Electricity that runs over water and wet ground, as far as it is wet. */
export class Creep implements Act {
    /** Shows it instead, if it can: the current of a match runs farther than this one, see `ConductionModule`. */
    static standIn?: (center: Point, reach: number) => boolean;
    private age = 0;
    private seed: number;
    constructor(private center: Point, private reach: number, private branches: number, private colors: BeamColors = ELECTRIC) {
        this.seed = Math.round(center.x * 3 + center.z);
    }
    play(stage: Stage, dt: number): boolean {
        if (!this.age && Creep.standIn?.(this.center, this.reach)) {
            return false;
        }
        this.age += dt;
        if (this.age >= CREEP_SECONDS) {
            return false;
        }
        const grown = Math.min(1, this.age / 0.12) * this.reach;
        const coverage = this.age < CREEP_SECONDS * 0.6 ? 1 : 0.5;
        for (let branch = 0; branch < this.branches; branch++) {
            this.strokeBranch(stage, branch, grown * (0.6 + 0.4 * hash(branch, this.seed)), coverage);
        }
        return true;
    }
    private strokeBranch({ ctx, floor, beat }: Stage, branch: number, reach: number, coverage: number): void {
        const salt = this.seed + Math.floor(beat / 2) * 17 + branch * 91;
        let angle = ((branch + hash(branch, this.seed + 5) * 0.8) / this.branches) * Math.PI * 2;
        let { x, z } = this.center;
        let y = getSurfaceY(ctx, x, z, this.center.y);
        for (let step = 1; step * CREEP_STEP <= reach; step++) {
            angle += (hash(step, salt) - 0.5) * 1.5;
            const nextX = x + Math.cos(angle) * CREEP_STEP;
            const nextZ = z + Math.sin(angle) * CREEP_STEP;
            const nextY = getSurfaceY(ctx, nextX, nextZ, y);
            if (!isWet(ctx, nextX, nextZ, y) || Math.abs(nextY - y) > CREEP_CLIMB) {
                return;
            }
            const nearer = 4 + Math.max(getCraterNearer(ctx, x, y, z), getCraterNearer(ctx, nextX, nextY, nextZ));
            floor.add(x, y, z, nextX, nextY, nextZ, 3, this.colors.bright, coverage * 0.5, nearer);
            floor.add(x, y, z, nextX, nextY, nextZ, 1, step & 1 ? this.colors.core : this.colors.light, coverage, nearer + 1);
            x = nextX;
            y = nextY;
            z = nextZ;
        }
    }
}
/** Seconds at which the same channel lights up again. */
const RESTRIKES = [0, 0.09, 0.2];
const STRIKE_SECONDS = 0.38;
/** Lightning from a cloud: it flickers a few times in the same channel. */
export class SkyBolt implements Act {
    private age = 0;
    private shape = new BoltShape();
    private strike = -1;
    private bend: number;
    constructor(private source: Point, private target: Point, private power: number, ctx: VfxContext,
        private colors: BeamColors = ELECTRIC) {
        this.bend = ctx.random.spread(1);
    }
    play(stage: Stage, dt: number): boolean {
        const { age } = this;
        this.age += dt;
        if (age >= STRIKE_SECONDS) {
            return false;
        }
        let strike = 0;
        while (strike + 1 < RESTRIKES.length && age >= RESTRIKES[strike + 1]) {
            strike++;
        }
        if (strike !== this.strike) {
            this.strike = strike;
            this.shape.build(stage.ctx.random, this.source, this.target, {
                forks: Math.round((5 - strike) * stage.detail), twigs: strike ? 0 : 1, bend: this.bend, sway: 1.2,
            });
        }
        const glow = age - RESTRIKES[strike];
        const width = this.power - strike;
        if (glow < 0.055) {
            strokeBolt(stage.front, this.shape, this.colors, Math.max(1, width));
        }
        else if (glow < 0.12) {
            strokeBolt(stage.front, this.shape, this.colors, 1, 0.6);
        }
        return true;
    }
}

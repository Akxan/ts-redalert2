import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { BeamColors } from "./beamColors";
import { hash } from "./beams";
import type { Anchor } from "./electricity";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { strokeBeside, strokeRing } from "./strokeShapes";
import { getCraterNearer, getSurfaceY } from "./surface";
import type { ObjectShape } from "./weaponEnergy";
const ARMS = 5;
/** Dashes of light on spiral arms that are drawn into one point, faster and faster. */
export class Implosion implements Act {
    private start?: number;
    /**
     * @param radius World units
     * @param ticks Match time until everything has arrived
     */
    constructor(private center: Point, private radius: number, private ticks: number, private colors: BeamColors) { }
    play({ ctx, front, ticks, detail }: Stage): boolean {
        this.start ??= ticks;
        const progress = (ticks - this.start) / this.ticks;
        if (progress >= 1) {
            return false;
        }
        const { colors } = this;
        const dashes = Math.ceil(9 * detail);
        // It grows out of nothing and ends in its middle.
        const reach = Math.min(1, progress * 5, (1 - progress) * 6);
        const flown = progress * 2 + progress * progress * 3;
        for (let arm = 0; arm < ARMS; arm++) {
            for (let dash = 0; dash < dashes; dash++) {
                const flight = (dash / dashes + flown) % 1;
                const turn = arm / ARMS + hash(dash, arm) * 0.03 + progress * 0.4;
                const color = flight > 0.72 ? colors.core : flight > 0.4 ? colors.light : colors.bright;
                let from = this.at(ctx, turn, Math.max(0, flight - 0.09), reach);
                for (const step of [0.045, 0]) {
                    const to = this.at(ctx, turn, Math.max(0, flight - step), reach);
                    front.add(from.x, from.y, from.z, to.x, to.y, to.z, flight > 0.5 && flight < 0.85 ? 2 : 1, color, flight < 0.15 ? 0.5 : 1,
                        5 + getCraterNearer(ctx, to.x, to.y, to.z));
                    from = to;
                }
            }
        }
        return true;
    }
    private at(ctx: VfxContext, turn: number, flight: number, reach: number): Point {
        const { center } = this;
        const angle = (turn + flight * 0.8) * Math.PI * 2;
        const radius = this.radius * reach * Math.pow(1 - flight, 1.2);
        const x = center.x + Math.cos(angle) * radius;
        const z = center.z + Math.sin(angle) * radius;
        return { x, y: getSurfaceY(ctx, x, z, center.y) + flight * flight * 26 * PIXEL_RISE, z };
    }
}
/** Ring on the ground that runs outwards, or inwards when `to` is smaller than `from`. */
export class RingWave implements Act {
    private age = 0;
    constructor(private center: Point, private from: number, private to: number, private seconds: number,
        private colors: BeamColors, private width: number = 2, private gaps: number = 0.15) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const progress = this.age / this.seconds;
        if (progress >= 1) {
            return false;
        }
        const radius = this.from + (this.to - this.from) * (1 - (1 - progress) * (1 - progress));
        const { colors, center, width, gaps } = this;
        const fade = progress < 0.6 ? 1 : 0.5;
        strokeRing(stage, center, radius, width + 2, colors.dark, 0.5 * fade, gaps, 3);
        strokeRing(stage, center, radius, width, progress < 0.35 ? colors.core : progress < 0.7 ? colors.light : colors.bright,
            fade, gaps + progress * 0.4, 4);
        return true;
    }
}
/** Half a bubble of light that opens over a place. */
export class Shell implements Act {
    private age = 0;
    constructor(private center: Point, private seconds: number, private palette: number) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const progress = this.age / this.seconds;
        if (progress >= 1) {
            return false;
        }
        const { dome } = stage.sprites;
        stage.image(dome, Math.floor(progress * dome.frames), this.palette, this.center, 1, progress < 0.7 ? 1 : 0.6, 40);
        return true;
    }
}
/**
 * Something slips through a gap in time: its outline is drawn together to a thin line of light
 * (`leaves`), or the line opens up again.
 */
export class Slit implements Act {
    private age = 0;
    constructor(private base: Point, private shape: ObjectShape, private leaves: boolean, private colors: BeamColors,
        private seconds: number = 0.42) { }
    play({ front }: Stage, dt: number): boolean {
        this.age += dt;
        const progress = this.age / this.seconds;
        if (progress >= 1) {
            return false;
        }
        const open = this.leaves ? 1 - progress : progress;
        const { base, colors } = this;
        const { width, height } = this.shape;
        const half = width * 0.55 * open * open;
        const tall = height * (1.1 + (1 - open) * 1.3);
        const rows = Math.ceil(tall / 3);
        for (let row = 0; row < rows; row++) {
            const up = row * 3 - 2;
            const round = Math.sqrt(Math.max(0, 1 - ((up - tall / 2) / (tall / 2)) ** 2));
            const reach = half * round + hash(row, Math.floor(progress * 9)) * 2;
            const gone = hash(row, 7) < (this.leaves ? 0 : progress * 0.9);
            if (!gone) {
                strokeBeside(front, base, -reach, up, reach, up, 1, row & 1 ? colors.light : colors.bright, open > 0.5 ? 0.55 : 0.9);
            }
        }
        if (open < 0.6) {
            strokeBeside(front, base, 0, -3, 0, tall, 3, colors.bright, 0.6);
            strokeBeside(front, base, 0, -3, 0, tall, 1, colors.core);
        }
        return true;
    }
}
/** Something is being taken out of time: slices of it are missing or stand beside it. `erased` 0 to 1. */
export function strokeSlices({ front, beat }: Stage, base: Point, { width, height }: ObjectShape, erased: number,
    colors: BeamColors, salt: number): void {
    const rows = Math.min(26, Math.ceil(height / 2.5));
    const step = height / rows;
    for (let row = 0; row < rows; row++) {
        const seed = row + Math.floor((beat + row) / 2) * 29 + salt;
        if (hash(seed) > 0.18 + erased * 0.6) {
            continue;
        }
        const up = (row + 0.5) * step;
        const round = Math.sqrt(Math.max(0.1, 1 - ((up - height * 0.45) / (height * 0.62)) ** 2));
        const shift = (hash(seed, 1) - 0.5) * (6 + erased * 16);
        const reach = width * 0.5 * round * (0.5 + hash(seed, 2) * 0.5);
        strokeBeside(front, base, shift - reach, up, shift + reach, up, 1, hash(seed, 3) > 0.6 ? colors.core : colors.light,
            hash(seed, 4) > 0.5 ? 1 : 0.5);
    }
}
/** Shimmer after a jump through time: it runs down the object and dies away. */
export class Echo implements Act {
    private age = 0;
    constructor(private anchor: Anchor, private shape: ObjectShape, private colors: BeamColors, private seconds: number = 0.8) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const base = this.anchor();
        const progress = this.age / this.seconds;
        if (!base || progress >= 1) {
            return false;
        }
        strokeSlices(stage, base, this.shape, 0.5 * (1 - progress), this.colors, 11);
        return true;
    }
}

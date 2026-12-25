import { AirKind } from "../air/AirField";
import { getFireball } from "../air/blastRadius";
import { HEAT_REACH } from "../air/streams";
import type { Blast, BlastKind } from "../core/VfxSignals";
import type { VfxContext } from "../core/VfxContext";
import { Channel, EVEN, FULL, SNOW_CELL, type SnowField } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** Radii of the fireball up to which snow melts, by the kind of explosion. */
const REACH: Record<BlastKind, number> = { shell: 1.5, fire: 3, building: 1.4, electric: 1.6, toxic: 0, nuke: 1.25 };
/** Seconds until the heat has gone through the snow, and in how many steps that is seen. */
const SECONDS = 0.8;
const STEPS = 6;
const MOST = 32;
/** Seconds between two looks at the same fire, seconds until it has melted the snow beside it, and how far that goes in radii. */
const FIRE_STEP = 0.6;
const FIRE_SECONDS = 14;
const FIRE_REACH = 1.7;
interface Spot {
    x: number;
    z: number;
    reach: number;
    age: number;
    steps: number;
}
const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Heat of explosions and fires: it takes the snow, leaves the ground wet and dark, and a glassy rim when that freezes again. */
export class SnowMelt {
    private readonly spots: Spot[] = Array.from({ length: MOST }, () => ({ x: 0, z: 0, reach: 0, age: SECONDS, steps: STEPS }));
    private next = 0;
    private clock = 0;
    constructor(private readonly ctx: VfxContext, private readonly field: SnowField) { }
    hit(blast: Blast): void {
        const { x, y, z, kind } = blast, reach = getFireball(blast) * REACH[kind];
        // High above the ground it only warms the air.
        if (reach > 20 && y - this.ctx.ground.groundY(x, z) < reach) {
            Object.assign(this.spots[this.next], { x, z, reach, age: 0, steps: 0 });
            this.next = (this.next + 1) % MOST;
        }
    }
    update(dt: number, pack: SnowPack): void {
        if (pack.cover < 0.03 || !dt) {
            return;
        }
        for (const spot of this.spots) {
            if (spot.steps < STEPS) {
                spot.age += dt;
                const steps = Math.min(STEPS, Math.ceil(spot.age / SECONDS * STEPS));
                if (steps > spot.steps) {
                    this.warm(spot.x, spot.z, spot.reach * Math.sqrt(steps / STEPS), (steps - spot.steps) / (STEPS - spot.steps) * 0.9 + 0.1);
                    spot.steps = steps;
                }
            }
        }
        this.clock += dt;
        if (this.clock > FIRE_STEP) {
            this.clock = 0;
            this.ctx.air.forEachSource(this.burn);
        }
    }
    clear(): void {
        this.spots.forEach((spot) => (spot.steps = STEPS));
    }
    private readonly burn = (x: number, z: number, reach: number, strength: number, kind: AirKind, _before: number, y: number): void => {
        if (kind === AirKind.Heat && y - this.ctx.ground.groundY(x, z) < reach) {
            this.warm(x, z, reach / HEAT_REACH * FIRE_REACH, clamp(strength) * FIRE_STEP / FIRE_SECONDS);
        }
    };
    /** @param share Of what the heat can melt there, right now */
    private warm(x: number, z: number, reach: number, share: number): void {
        const { field, field: { width, height, data } } = this, cells = reach / SNOW_CELL, middleX = x / SNOW_CELL - 0.5, middleZ = z / SNOW_CELL - 0.5;
        const lastRow = Math.min(height - 1, Math.floor(middleZ + cells)), lastColumn = Math.min(width - 1, Math.floor(middleX + cells));
        for (let row = Math.max(0, Math.ceil(middleZ - cells)); row <= lastRow; row++) {
            for (let column = Math.max(0, Math.ceil(middleX - cells)); column <= lastColumn; column++) {
                const cell = column + row * width, i = cell * 4;
                // Every place gets a little more or less of it, so the rim is ragged.
                const near = 1.25 - Math.hypot(column - middleX, row - middleZ) / cells * (1.1 + 0.3 * ((cell * 0.618034) % 1));
                if (near > 0) {
                    const goal = EVEN - FULL * clamp(near * 1.7), wet = 255 * clamp(near * 2.2);
                    if (data[i] > goal) {
                        field.nudge(cell, Channel.Level, data[i] + (goal - data[i]) * share);
                    }
                    if (data[i + Channel.Melted] < wet) {
                        field.nudge(cell, Channel.Melted, data[i + Channel.Melted] + (wet - data[i + Channel.Melted]) * Math.min(1, share * 1.5));
                    }
                }
            }
        }
    }
}

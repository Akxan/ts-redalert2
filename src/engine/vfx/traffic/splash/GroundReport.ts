import type { Jolt, Rolling, Underfoot } from "../../core/Underfoot";
import type { Footing } from "../Footing";
import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import { Drive } from "../UnitProfile";
import { GroundNames } from "./underfoot";
/** Seconds between two messages about a unit that drives. */
const ROLL_SECONDS = 0.2;
/** More steps per second than this are only noise. With a larger crowd everybody is reported less often. */
const MAX_STEPS = 48;
/** Pixels around the screen that still count as on it. */
const MARGIN = 24;
const OPEN_WATER = 40;
const WAYS: Partial<Record<Drive, Rolling["way"]>> = {
    [Drive.Tracks]: "tracks",
    [Drive.Wheels]: "wheels",
    [Drive.Hover]: "hover",
    [Drive.Ship]: "hull",
    [Drive.Fins]: "hull",
};
/** Tells others, the sound above all, what steps and wheels touch. */
export class GroundReport {
    private names: GroundNames;
    /** Steps per second at the moment, smoothed. */
    private rate = 0;
    private steps = 0;
    constructor(private kit: TrafficKit) {
        this.names = new GroundNames(kit.ctx);
    }
    /** Call once per frame. */
    update(dt: number): void {
        const keep = Math.exp(-dt * 3);
        this.rate = this.rate * keep + (this.steps / dt) * (1 - keep);
        this.steps = 0;
    }
    /** @param footing Must have read this place last */
    step(mover: Mover, footing: Footing, x: number, z: number): void {
        const { signals, random } = this.kit.ctx;
        if (!this.isOnScreen(x, footing.y, z)) {
            return;
        }
        this.steps++;
        if (this.rate <= MAX_STEPS || random.chance(MAX_STEPS / this.rate)) {
            signals.step.emit({ x, y: footing.y, z, on: this.names.name(footing, x, z), weight: getWeight(mover), speed: mover.speed });
        }
    }
    roll(mover: Mover): void {
        const { clock, traction: { effort, slip }, unit: { id, profile } } = mover;
        const way = WAYS[profile.drive];
        if (!way || !mover.moving || clock.last(ROLL_SECONDS) < clock.first(ROLL_SECONDS)) {
            return;
        }
        const { x, z } = mover;
        const footing = this.kit.footing.read(x, mover.y, z);
        if (this.isOnScreen(x, footing.y, z)) {
            const on = this.getGround(mover, footing);
            this.kit.ctx.signals.roll.emit({
                id, x, y: footing.y, z, on, way, heft: profile.heft, speed: mover.speed, depth: on === "water" ? OPEN_WATER : footing.puddle,
                effort, slip: Math.abs(slip),
            });
        }
    }
    /** @param footing Must have read this place last */
    jolt(mover: Mover, footing: Footing, x: number, z: number, what: Jolt["what"], force: number): void {
        const { id, profile: { heft } } = mover.unit;
        if (this.isOnScreen(x, footing.y, z)) {
            this.kit.ctx.signals.jolt.emit({ id, x, y: footing.y, z, what, on: this.names.name(footing, x, z), heft, force });
        }
    }
    /** What is below the middle of the vehicle, or something wet below one of its tracks, which is what one hears. */
    private getGround({ x, y, z, dirX, dirZ, unit: { profile } }: Mover, footing: Footing): Underfoot {
        const middle = this.names.name(footing, x, z);
        if (footing.flooded) {
            return middle;
        }
        for (const side of [-1, 1]) {
            const px = x + dirX * profile.front * 0.6 - dirZ * profile.side * 0.75 * side;
            const pz = z + dirZ * profile.front * 0.6 + dirX * profile.side * 0.75 * side;
            if (footing.read(px, y, pz).flooded) {
                return this.names.name(footing, px, pz);
            }
        }
        return middle;
    }
    private isOnScreen(x: number, y: number, z: number): boolean {
        return this.kit.ctx.view.contains(x, y, z, MARGIN);
    }
}
function getWeight({ unit: { profile: { drive, heft }, crawling } }: Mover): number {
    return drive === Drive.Legs ? 0.4 + 7.6 * Math.max(0, (heft - 0.2) / 0.8) ** 1.5 : drive === Drive.Paws ? heft : crawling ? 0.5 : 1;
}

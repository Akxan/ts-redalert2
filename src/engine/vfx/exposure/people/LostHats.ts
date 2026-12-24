import type { VfxRandom } from "../../core/VfxRandom";
import { findHelmet } from "../../gore/readCasualty";
import type { ExposureKit } from "../ExposureKit";
/** Times per second that a storm takes the hat of somebody who does not hold it. */
const RATE = 0.028;
/** Pressure of the wind it needs. */
const FIRM = 0.5;
/** Seconds until the next one may fly, it has to stay something special. */
const PAUSE_SECONDS = 5;
/** Seconds until somebody has found another one. */
const BARE_SECONDS = 45;
/** World units per second. */
const SPEED = 300;
const RISE = [75, 190] as const;
/** Knows who has lost his helmet in the wind. */
export class LostHats {
    private readonly bareUntil = new Map<number, number>();
    private pause = 0;
    constructor(private readonly kit: ExposureKit) { }
    /** Whether he wears something that can fly away. */
    isWorn(id: number, unit: any): boolean {
        return !this.isBare(id) && !!this.kit.helmet && findHelmet(unit) !== undefined;
    }
    isBare(id: number): boolean {
        return (this.bareUntil.get(id) ?? 0) > this.kit.elements.time;
    }
    update(dt: number): void {
        this.pause -= dt;
        const { time } = this.kit.elements;
        this.bareUntil.forEach((until, id) => {
            if (until <= time) {
                this.bareUntil.delete(id);
            }
        });
    }
    /** Whether such a wind could take one now. */
    isInDanger(pressure: number): boolean {
        return this.pause <= 0 && pressure >= FIRM;
    }
    tryToTake(dt: number, unit: any, pressure: number, random: VfxRandom): boolean {
        if (!this.isInDanger(pressure) || !random.chance((pressure - FIRM) * 2 * RATE * dt)) {
            return false;
        }
        this.pause = PAUSE_SECONDS;
        this.bareUntil.set(unit.id, this.kit.elements.time + BARE_SECONDS * random.range(0.6, 1.4));
        return true;
    }
    /** @param windX Direction and pressure of the wind */
    blowAway(x: number, y: number, z: number, windX: number, windZ: number, unit: any): void {
        const { helmet, ctx: { bodies, random } } = this.kit;
        if (helmet) {
            const speed = SPEED * random.range(0.8, 1.2);
            bodies.spawn(helmet, x, y, z, windX * speed + random.spread(30), random.range(...RISE), windZ * speed + random.spread(30), findHelmet(unit));
        }
    }
    clear(): void {
        this.bareUntil.clear();
    }
}

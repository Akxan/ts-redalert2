import { MOSSY_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
import type { Moment } from './Skin';
/** Seconds of the match until bare metal has rusted as far as it does without rain. */
const RUST_TIME = 1500;
const DRY_RUST = 0.45;
/** Seconds of a flash that show a hit, and the percent of health it has to cost to be the brightest: bullets only leave their marks. */
const FLASH_TIME = 0.14;
const HARDEST_HIT = 35;
/** Share of the health a hit has to cost to shake off all that lies loose. */
const SHATTERING = 45;
/** Signs of age and of the fight that all things show in the same way. */
export class Wear {
    private born?: number;
    private lastHealth = 100;
    private flash = 0;
    /** Goes up with everything that has hit it, and down when it is repaired. */
    private soot = 0;
    /** What has grown over it since it lies in ruins, 0..1. */
    private moss = 0;
    /** @param age Seconds it has stood there before the match began */
    constructor(private readonly age = 0) { }
    /** @param health 0..100 @param cover What lies on it, a hit shakes some of it off */
    update(figure: Figure, health: number, { time, dt }: Moment, cover?: Cover): void {
        this.born ??= time - this.age;
        const lost = Math.max(0, this.lastHealth - health);
        if (lost > 0) {
            cover?.shake(Math.min(0.9, lost / SHATTERING));
        }
        this.flash = Math.max(0, this.flash - dt / FLASH_TIME, Math.min(1, lost / HARDEST_HIT));
        this.lastHealth = health;
        const scars = Math.min(1, Math.max(0, (92 - health) / 80));
        this.soot += (scars - this.soot) * Math.min(1, dt * 2);
        figure.soot = this.soot;
        figure.rust = Math.min(1, DRY_RUST * (1 - Math.exp(-(time - this.born) / RUST_TIME)) + this.soot * 0.25);
        figure.flash = this.flash * 0.5;
        if (figure.state === 'ruin') {
            // Wind and rain take the soot away, and in the joints of old rubble moss grows while the grass around it comes back.
            this.moss = Math.min(1, this.moss + dt / MOSSY_SECONDS);
            figure.soot *= 1 - 0.8 * this.moss;
            figure.rust = Math.max(figure.rust, this.moss);
        }
    }
}
/** Fire that a model of a rocket brings along. */
const FIRE = /^flame/;
/** The effects paint a better one behind everything that flies. */
export function hideFire({ pose, model: { def: { parts } } }: Figure): void {
    parts.forEach(({ name }, part) => {
        if (FIRE.test(name)) {
            pose.show(part, false);
        }
    });
}

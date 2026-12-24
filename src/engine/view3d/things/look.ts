import { scorched, type Burn } from '@/engine/vfx/core/scorched';
import { MOSSY_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
import type { Moment } from './Skin';
/** Steps of rust that the shader can tell apart. What grows for an hour must not be handed over in every frame. */
const RUST_STEPS = 255;
/** Seconds of the match until bare metal has rusted as far as it does without rain. */
export const RUST_TIME = 1500;
export const DRY_RUST = 0.45;
/** Seconds of a flash that show a hit, and the percent of health it has to cost to be the brightest: bullets only leave their marks. */
const FLASH_TIME = 0.14;
const HARDEST_HIT = 35;
/** How much less a hit shakes off something large: 0 = not at all, 1 = as much less as it has more tiles. */
const REACHED = 0.75;
/** Share of the health a hit has to cost to shake off all that lies loose. */
const SHATTERING = 45;
/** Seconds in which the heat of one of the strongest explosions blackens something, and after which a third of that is left. */
const SINGEING = 1.2;
const FADING = 900;
/** Percent of its health that have to come back until it is clean again. */
const CLEANING = 70;
/** Steps in which that goes away, each of them is work for the graphics card. */
const STEPS = 48;
/** Signs of age and of the fight that all things show in the same way. */
export class Wear {
    private born?: number;
    private lastHealth = 100;
    private flash = 0;
    /** Tiles that it stands on: a shell only reaches a part of something large. */
    tiles = 1;
    /** Goes up with everything that has hit it, and down when it is repaired. */
    private soot = 0;
    /** Since when it lies in ruins. */
    private fellAt?: number;
    /** @param age Seconds it has stood there before the match began */
    constructor(public age = 0) { }
    /** @param health 0..100 @param cover What lies on it, a hit shakes some of it off */
    update(figure: Figure, health: number, { time, dt }: Moment, cover?: Cover): void {
        this.born ??= time - this.age;
        const lost = Math.max(0, this.lastHealth - health);
        if (lost > 0) {
            cover?.shake(Math.min(0.9, lost / SHATTERING / Math.pow(this.tiles, REACHED)));
        }
        this.flash = Math.max(0, this.flash - dt / FLASH_TIME, Math.min(1, lost / HARDEST_HIT));
        this.lastHealth = health;
        const scars = Math.min(1, Math.max(0, (92 - health) / 80));
        this.soot += (scars - this.soot) * Math.min(1, dt * 2);
        figure.soot = this.soot;
        figure.rust = Math.round(Math.min(1, DRY_RUST * (1 - Math.exp(-(time - this.born) / RUST_TIME)) + this.soot * 0.25) * RUST_STEPS) / RUST_STEPS;
        figure.flash = this.flash * 0.5;
        if (figure.state === 'ruin') {
            // Wind and rain take the soot away, and in the joints of old rubble moss grows while the grass around it comes back.
            this.fellAt ??= time;
            const moss = Math.min(1, (time - this.fellAt) / MOSSY_SECONDS);
            figure.soot *= 1 - 0.8 * moss;
            figure.rust = Math.max(figure.rust, moss);
        }
    }
    /** Goes on where another one is by now. */
    take({ born, lastHealth, soot, fellAt }: Wear): void {
        this.born = born;
        this.lastHealth = lastHealth;
        this.soot = soot;
        this.fellAt = fellAt;
    }
}
/** Whoever shows a burn. The next picture of the same thing goes on where the last one was. */
const shown = new WeakMap<Burn, Scorch>();
/** The side that one of the strongest explosions has burnt on a thing that has outlasted it. Rain and wind wash it off, new leaves grow. */
export class Scorch {
    private burn?: Burn;
    private seen = 0;
    /** The way to the fire as the thing sees it, it may turn. */
    private from = 0;
    private heat = 0;
    private left = 0;
    private lastHealth = Infinity;
    constructor(private readonly thing: object) { }
    /** Call it after everything else that sets soot. @param angle Of the figure, if it can turn */
    update(figure: Figure, dt: number, health = 0, angle = 0): void {
        if (this.seen !== scorched.version) {
            this.seen = scorched.version;
            const burn = scorched.burns.get(this.thing);
            if (burn && burn !== this.burn) {
                const last = shown.get(burn);
                Object.assign(this, { burn, from: last ? last.from : burn.from + angle, heat: last?.heat ?? 0, left: last?.left ?? 1 });
                shown.set(burn, this);
            }
        }
        const { burn } = this, healed = Math.max(0, health - this.lastHealth);
        this.lastHealth = health;
        if (!burn) {
            return;
        }
        this.heat = Math.min(1, this.heat + dt / SINGEING);
        this.left *= Math.max(0, 1 - healed / CLEANING) * Math.exp(-dt / FADING);
        const share = Math.round(this.heat * this.left * STEPS) / STEPS;
        // It comes on top of what the damage has left, or nobody would see it on a house that was hit hard.
        figure.soot = 1 - (1 - Math.min(1, figure.soot)) * (1 - burn.soot * share);
        figure.seared = burn.side * share;
        figure.searedFrom = this.from - angle;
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

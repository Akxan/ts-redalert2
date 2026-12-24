import { ArmorType } from '../type/ArmorType';
import { InfDeathType } from '../gameobject/infantry/InfDeathType';
import type { WarheadRules } from '../rules/WarheadRules';
/** Work that brings a piece of a cliff down: four medium tanks need 25 seconds for it. */
export const CLIFF_STRENGTH = 1000;
/** Work for every further step of a slope. The first two only crush the loose rubble. */
const CRUSH_STRENGTH = 500;
/** Work of explosions that tear away everything around: a nuclear one, and the charge of a whole truck. */
const NUCLEAR_POWER = 6000, TRUCK_POWER = 3000;
/** Cells that such a charge reaches at least, and those that a smaller one does. */
const TRUCK_RADIUS = 5, CHARGE_RADIUS = 2;
/** Damage above this counts twice, because heavy shells go deep. Three or four of them do what a tank needs a minute for. */
const HEAVY_DAMAGE = 150;
/** Rock carries a blow on: with this much work it reaches one cell more than what is not made of rock. A shell of a tank stays where it hits. */
const WIDE_POWER = 500;
/** Damage of a charge that is made to bring a whole building down. */
const MAX_DAMAGE = 600;
/** Bullets chip rock and crack it, up to this share of what it stands. They never break it, but then a small shell does. */
const BULLET_SHARE = 0.75;
/** Work of a bullet, as a share of its damage. Half a dozen riflemen need half a minute until a boulder has all the cracks that they can make. */
const BULLET_POWER = 0.2;
/** Share of their damage that shells do at least. Those of a tank destroyer go through steel, but hardly harm a wall. */
const MIN_SHARE = 0.4;
/** Columns on both sides of the middle one that break off, for blasts that reach at least this far or are at least this strong. */
const WIDTHS = [{ radius: 5, power: Infinity, half: 4 }, { radius: 1.5, power: 200, half: 2 }, { radius: 0, power: 0, half: 1 }];
export interface RockBlast {
    /** Work done to rock right where it goes off. */
    readonly power: number;
    /** Share of it that is left at the end of its reach. */
    readonly falloff: number;
    /** Cells. */
    readonly radius: number;
    /** Everything around is torn away, not only what was aimed at. */
    readonly isTotal: boolean;
    /** Bullets and splinters only crack rock. */
    readonly isGunfire?: boolean;
}
/**
 * What a warhead does to rock. What breaks walls breaks it, and the stronger it is the more. Bullets only crack it. Fire, electricity and light do nothing.
 * @param charges Warheads of charges that people put down. The rules do not say that they break walls
 */
export function getRockBlast({ wall, wallAbsoluteDestroyer, bullets, infDeath, verses, percentAtMax, cellSpread, name }: WarheadRules, damage: number, spread: number,
    charges: readonly string[]): RockBlast | undefined {
    if (wallAbsoluteDestroyer) {
        return { power: NUCLEAR_POWER, falloff: 0, radius: Math.max(1, spread), isTotal: true };
    }
    // Only big explosions burn people so far around.
    const isCharge = infDeath === InfDeathType.Fire && cellSpread >= CHARGE_RADIUS;
    if (isCharge && spread >= TRUCK_RADIUS) {
        return { power: TRUCK_POWER, falloff: 0, radius: spread, isTotal: true };
    }
    const breaksRock = isCharge || (wall && infDeath !== InfDeathType.Electro) || charges.includes(name);
    const power = breaksRock ? Math.floor(Math.min(MAX_DAMAGE, damage) * Math.max(MIN_SHARE, verses.get(ArmorType.Concrete) ?? 1, Math.min(1, cellSpread))) : 0;
    if (power > 0) {
        const work = power + Math.max(0, power - HEAVY_DAMAGE);
        return { power: work, falloff: percentAtMax, radius: spread + Math.min(1, work / WIDE_POWER), isTotal: false };
    }
    // Flak bursts into splinters.
    const isGunfire = !breaksRock && (bullets || (infDeath === InfDeathType.ExplodeAlt && cellSpread >= 1));
    return isGunfire && damage > 0 ? { power: Math.max(1, Math.floor(damage * BULLET_POWER)), falloff: 0, radius: 0, isTotal: false, isGunfire } : undefined;
}
/** Power that is left at a distance in cells. */
export function getPowerAt({ power, falloff, radius }: RockBlast, distance: number): number {
    if (distance > 0 && distance > radius) {
        return 0;
    }
    return Math.floor(power * (radius ? 1 - (1 - falloff) * distance / radius : 1));
}
/** Work that has been done to rock after one more blow. */
export function addWork(before: number, power: number, strength: number, isGunfire?: boolean): number {
    return isGunfire ? Math.max(before, Math.min(Math.floor(strength * BULLET_SHARE), before + power)) : before + power;
}
/** Work for the next step of a cut. */
export function getStepWork(progress: number): number {
    return progress < 2 ? CRUSH_STRENGTH : CLIFF_STRENGTH;
}
export function getHalfWidth({ radius, power }: RockBlast): number {
    return WIDTHS.find((width) => radius >= width.radius || power >= width.power).half;
}

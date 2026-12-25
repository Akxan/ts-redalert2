import { MarkKind } from "../HitState";
import { HitSource } from "../HitSource";
import { Force } from "../hitTable";
import { isMasonry, isMetal, isWooden, type Matter } from "../matter";
/** One mark that a hit leaves. Its size is a share of the usual one for the weapon, its heat one of what the weapon has. */
export interface Trace {
    readonly kind: MarkKind;
    readonly size: number;
    readonly heat: number;
}
const { Bleach, Graze, Speck, Pit, Groove, Scorch, Blister, Arc, Scrape, Dent, Ripple, Crack, Acid, Melt, Hole, Gap } = MarkKind;
const trace = (kind: MarkKind, size = 1, heat = 1): Trace => ({ kind, size, heat });
const NOTHING: readonly Trace[] = [];
/** Sine of the angle between a shot and a plate below which it glances off, for bullets and for the shells of cannons. */
const FLAT_BULLET = 0.4;
const FLAT_SHELL = 0.34;
const BULLETS: ReadonlySet<HitSource> = new Set([HitSource.Rifle, HitSource.MachineGun, HitSource.Sniper, HitSource.Flak, HitSource.Autocannon]);
/** How much a bullet breaks compared to that of a rifle. */
const CALIBER: Partial<Record<HitSource, number>> = { [HitSource.Sniper]: 1.15, [HitSource.Flak]: 0.95, [HitSource.Autocannon]: 1.35, [HitSource.MachineGun]: 1.05 };
export function isBullet(source: HitSource): boolean {
    return BULLETS.has(source);
}
/**
 * Whether a shot slides along the surface instead of getting into it. Explosives do not care, and soft things let everything in.
 * @param steepness 1 = straight into the surface, 0 = along it
 */
export function glancesOff(source: HitSource, matter: Matter, steepness: number): boolean {
    const isHard = matter === "armour" || matter === "sheet" || matter === "track" || matter === "concrete";
    return isHard && steepness < (source === HitSource.Shell ? FLAT_SHELL : isBullet(source) ? FLAT_BULLET : 0);
}
/** What a weapon leaves in a material: the first table of this kind that knows where it was hit. */
export function chooseTraces(source: HitSource, level: Force, matter: Matter, isFlat: boolean): readonly Trace[] {
    if (matter === "track" || matter === "leaf") {
        // Links move on and leaves fall: nothing stays there.
        return NOTHING;
    }
    if (isBullet(source)) {
        return pepper(source, level, matter, isFlat);
    }
    switch (source) {
        case HitSource.Flame:
            return matter === "armour" || matter === "sheet" ? [trace(Blister)] : matter === "cloth" ? [trace(Scorch, 0.7), trace(Hole, 0.6)]
                : matter === "glass" ? [trace(Scorch, 0.8), trace(Pit)] : [trace(Scorch)];
        case HitSource.Tesla:
            return matter === "glass" ? [trace(level === Force.Graze ? Pit : Hole)] : isWooden(matter) || matter === "cloth" ? [trace(Scorch, 0.5), trace(Arc)]
                : level === Force.Heavy ? [trace(Scorch, 0.45), trace(Arc, 1.15)] : [trace(Arc)];
        case HitSource.Beam:
            return matter === "glass" ? [trace(Hole), trace(Melt, 0.6)] : matter === "cloth" || isWooden(matter) ? [trace(Scorch, 0.6), trace(Melt)]
                : level === Force.Heavy ? [trace(Scorch, 0.5), trace(Melt), trace(Hole, 0.8)] : [trace(Scorch, 0.35), trace(Melt)];
        case HitSource.Radiation:
            return [trace(Bleach)];
        case HitSource.Acid:
            return [trace(Acid)];
        case HitSource.Sound:
            return matter === "glass" ? [trace(Hole, 1.2)] : matter === "armour" || matter === "sheet" ? [trace(Ripple, matter === "sheet" ? 1.25 : 0.9)]
                : matter === "cloth" ? NOTHING : level === Force.Heavy ? [trace(Crack, 1.2), trace(Gap, 0.7)] : [trace(Crack, 1.1)];
        case HitSource.Bite:
            return matter === "glass" ? [trace(Hole, 0.7)] : [trace(Scrape, level === Force.Graze ? 0.7 : 1), ...level === Force.Heavy ? [trace(Dent)] : []];
        case HitSource.Saw:
            return matter === "glass" ? [trace(Hole, 0.7)] : level === Force.Heavy ? [trace(Groove, 0.9), trace(Gap, 0.7)] : [trace(Groove, 0.8), trace(Scrape, 0.6, 0.6)];
        case HitSource.Contact:
            return matter === "glass" ? [trace(Hole, 0.8)] : [trace(Scrape, 1.2), ...level === Force.Graze ? [] : [trace(Dent, 0.9)]];
        case HitSource.Shell:
            return pound(level, matter, isFlat);
        default:
            return burst(source, level, matter);
    }
}
/** What a weapon leaves that can do nothing to its target: a little lead, a bright scratch. */
export function chooseScratches(source: HitSource, matter: Matter, isFlat: boolean): readonly Trace[] {
    if (matter === "track" || matter === "leaf" || matter === "rubber" || !isBullet(source) && source !== HitSource.Shell) {
        return NOTHING;
    }
    const isShell = source === HitSource.Shell;
    return isFlat ? [trace(Groove, isShell ? 0.7 : 0.3, 0.3)] : isMetal(matter) ? [trace(Speck, isShell ? 1.5 : 0.75)] : [trace(Graze, isShell ? 1.4 : 0.8)];
}
/** Bullets: specks and scratches on armour, holes in thin sheets, stars in glass, craters in a wall. */
function pepper(source: HitSource, level: Force, matter: Matter, isFlat: boolean): readonly Trace[] {
    const size = CALIBER[source] ?? 1, isCannon = source === HitSource.Autocannon, isBig = isCannon || source === HitSource.Sniper;
    if (isFlat) {
        return [trace(Groove, 0.4 * size, 0.5)];
    }
    switch (matter) {
        case "armour":
            return level === Force.Heavy && isCannon ? [trace(Hole, 0.45)] : level === Force.Heavy || (isBig && level === Force.Solid) ? [trace(Speck, size), trace(Pit, 0.85 * size)]
                : [trace(Speck, (level === Force.Graze ? 0.8 : 1) * size)];
        case "sheet":
            return level === Force.Heavy && isCannon ? [trace(Hole, 0.42)] : [trace(Pit, (isCannon ? 1.1 : 0.85) * size)];
        case "glass":
            return [trace(level === Force.Heavy || (isCannon && level === Force.Solid) ? Hole : Pit, 0.9 * size, 0)];
        case "cloth":
        case "rubber":
            return [trace(Hole, 0.5 * size)];
        default:
            return [level === Force.Graze ? trace(Graze, size) : level === Force.Heavy && isBig ? trace(Dent, size) : trace(Pit, (level === Force.Heavy ? 1.2 : 0.9) * size)];
    }
}
/** The solid shell of a tank: glances off or goes through, and breaks what is brittle. */
function pound(level: Force, matter: Matter, isFlat: boolean): readonly Trace[] {
    if (isFlat) {
        return [trace(Groove, level === Force.Graze ? 0.8 : 1.15)];
    }
    if (matter === "glass" || matter === "cloth" || matter === "rubber") {
        return [trace(Scorch, 0.4), trace(Hole, matter === "glass" ? 1.25 : 1)];
    }
    if (level === Force.Graze) {
        return matter === "armour" ? [trace(Speck, 1.5), trace(Dent)] : [trace(Dent, 1.1)];
    }
    if (isMasonry(matter)) {
        return level === Force.Heavy ? [trace(Scorch, 0.55), trace(Crack, 1.2), trace(Gap)] : [trace(Crack), trace(Hole)];
    }
    return [trace(Scorch, level === Force.Heavy ? 0.6 : 0.4), trace(matter === "sheet" && level === Force.Heavy ? Gap : Hole)];
}
/** Whatever explodes: soot all around, and a hole where it was strong enough. */
function burst(source: HitSource, level: Force, matter: Matter): readonly Trace[] {
    const isPointed = source === HitSource.Rocket, isWet = source === HitSource.Torpedo, soot = isWet ? 0.35 : isPointed ? 1.15 : 1;
    if (matter === "glass") {
        return [trace(Hole, 1.3)];
    }
    if (matter === "cloth" || matter === "rubber") {
        return [trace(Scorch, 0.8 * soot), trace(Hole, 0.9)];
    }
    if (level === Force.Graze) {
        return [trace(Scorch, 0.75 * soot)];
    }
    const isStrong = level === Force.Heavy;
    if (isMasonry(matter) || matter === "earth") {
        return [trace(Scorch, soot), ...isStrong ? [trace(Crack, 1.2)] : [], trace(isStrong && !isPointed ? Gap : isStrong || isPointed ? Hole : Dent)];
    }
    // A shaped charge makes a small deep hole in armour, all others push the plate in or tear it off.
    return [trace(Scorch, soot), isPointed && matter === "armour" ? trace(Hole, isStrong ? 1 : 0.85) : isStrong ? trace(Gap) : trace(source === HitSource.Blast || matter === "armour" ? Dent : Hole)];
}

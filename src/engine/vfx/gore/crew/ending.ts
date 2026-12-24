import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import type { WarheadData, WeaponData } from "../../combat/weaponClass";
/** What becomes of the people in a vehicle. */
export enum Ending {
    /** Ammunition or fuel goes off among them. */
    Torn = 0,
    /** Shot through the walls, nothing goes off. */
    Riddled = 1,
    Burnt = 2,
    /** Electricity: burnt without a fire. */
    Shocked = 3,
    /** Pressed flat together with the vehicle. */
    Crushed = 4,
    /** An aircraft hits the ground. */
    Crashed = 5,
    Sunk = 6
}
export interface Plan {
    ending: Ending;
    /** Seconds in which the vehicle still can go off. */
    patience: number;
    /** What is left of the vehicle stays where it was, so that somebody can hang out of it. */
    stays: boolean;
}
const plan = (ending: Ending, patience: number, stays: boolean): Plan => ({ ending, patience, stays });
/** Names of the ways in which a vehicle falls apart, as the signal `ruin` tells them. */
const FATES = new Map<string, Plan>(Object.entries({
    burst: plan(Ending.Torn, 0.3, true),
    fireball: plan(Ending.Torn, 0.3, false),
    breakApart: plan(Ending.Torn, 0.3, false),
    turnOver: plan(Ending.Torn, 0.3, false),
    cookOff: plan(Ending.Torn, 2.2, true),
    cut: plan(Ending.Burnt, 2, false),
    loseTrack: plan(Ending.Riddled, 2.6, true),
    loseWheels: plan(Ending.Riddled, 2.6, true),
    fallApart: plan(Ending.Riddled, 1.5, false),
    riddled: plan(Ending.Riddled, 1.8, true),
    burnOut: plan(Ending.Burnt, 3, true),
    melt: plan(Ending.Burnt, 3.4, false),
    shortCircuit: plan(Ending.Shocked, 1.8, true),
}));
/** Aircraft that come down in one piece and go off a moment later. All others hit the ground too hard for that. */
const LANDINGS = ["glide", "hardLanding"];
const LANDED = plan(Ending.Torn, 2.8, false);
/** Burning weapons that are this strong explode first. */
const FIRE_BOMB = 100;
/** Without that signal the weapon decides. */
export function planByWeapon(weapon: { rules?: Partial<WeaponData["rules"]>; warhead?: { rules?: WarheadData } } | undefined): Plan {
    const rules = weapon?.rules ?? {};
    const warhead = weapon?.warhead?.rules ?? {};
    if (rules.isElectricBolt || warhead.electricAssault || warhead.infDeath === InfDeathType.Electro) {
        return plan(Ending.Shocked, 1.8, true);
    }
    if (rules.isLaser || (warhead.infDeath === InfDeathType.Fire && !((rules.damage ?? 0) >= FIRE_BOMB))) {
        return plan(Ending.Burnt, 3, true);
    }
    if (warhead.bullets || warhead.parasite || rules.isRadBeam || rules.isSonic || warhead.radiation || warhead.sonic) {
        return plan(Ending.Riddled, 2, true);
    }
    return plan(Ending.Torn, 2.2, true);
}
export function planByFate(fate: string): Plan | undefined {
    return FATES.get(fate);
}
/** What is ahead of those who survived the way down. */
export function planByLanding(fate: string): Plan | undefined {
    return LANDINGS.includes(fate) ? LANDED : undefined;
}

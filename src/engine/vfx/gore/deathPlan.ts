import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { Limb } from "./figureCutter";
export enum Place {
    Ground = 0,
    /** The match takes beaches for water: it shows neither a fall nor a body there. */
    Shore = 1,
    Water = 2,
    /** Hanging on a parachute or on a bridge that breaks. */
    Air = 3,
    /** In a vehicle or building that blows up. */
    Inside = 4
}
export enum Remains {
    None = 0,
    /** What the match shows last stays where it is. */
    Kept = 1,
    /** Falls over like elsewhere, although the match shows nothing. */
    Toppled = 2,
    /** The whole body falls or is thrown. */
    Thrown = 3,
    Burnt = 4,
    Headless = 5,
    Melted = 6,
    Crushed = 7
}
export interface Circumstances {
    cause: InfDeathType;
    way: DeathType;
    place: Place;
    /** The match has its special death animations only for humans, others just fall over. */
    human: boolean;
    machine: boolean;
    /** A rocketeer that hits the ground after a long fall. */
    crashed: boolean;
}
export interface DeathPlan {
    /** Parts that are torn off. */
    limbs: readonly Limb[];
    /** Small bits. */
    gibs: number;
    drops: number;
    /** Height of the wound above the ground in world units. */
    height: number;
    /** Speed of everything that is thrown, world units per second. */
    force: number;
    /** 1 = the pool of a usual body. */
    blood: number;
    /** Seconds until all of it has run out. */
    bleeding: number;
    /** Seconds until the body is on the ground. */
    fall: number;
    remains: Remains;
    /** Probability that helmet and weapon fly off. */
    gear: number;
    /** What was torn off trails smoke. */
    hot: boolean;
    /** Seconds of small flames, sparks and green fumes on the body. */
    flames: number;
    sparks: number;
    fumes: number;
}
/** Heights of wounds above the ground. */
export const CHEST = 85;
export const SWIMMING = 35;
export const PRONE = 28;
const NECK = 125;
const FLOOR = 14;
export const NOTHING: DeathPlan = {
    limbs: [], gibs: 0, drops: 0, height: CHEST, force: 0, blood: 0, bleeding: 0, fall: 0, remains: Remains.None, gear: 0,
    hot: false, flames: 0, sparks: 0, fumes: 0,
};
/** What is different about machines. */
const BLOODLESS: Partial<DeathPlan> = { limbs: [], gibs: 0, drops: 0, blood: 0, sparks: 1 };
/** The most striking parts come first, weak devices leave out the rest. */
const WHOLE_BODY = [Limb.Torso, Limb.Head, Limb.RightLeg, Limb.LeftArm, Limb.LeftLeg, Limb.RightArm];
const SHOT: DeathPlan = {
    ...NOTHING, gibs: 1, drops: 9, force: 260, blood: 1, bleeding: 2.4, fall: 0.6, remains: Remains.Kept, gear: 0.6,
};
const PLANS: Partial<Record<InfDeathType, DeathPlan>> = {
    [InfDeathType.Gunfire]: SHOT,
    // The match lets a complete body fall here, so only little may come off.
    [InfDeathType.Explode]: {
        ...SHOT, limbs: [Limb.RightArm, Limb.LeftLeg], gibs: 4, drops: 14, force: 420, bleeding: 1.6, gear: 1, hot: true,
    },
    [InfDeathType.ExplodeAlt]: {
        ...SHOT, limbs: WHOLE_BODY, gibs: 8, drops: 18, force: 540, blood: 0.9, bleeding: 0.5, fall: 0, gear: 1, hot: true,
        remains: Remains.None,
    },
    [InfDeathType.Fire]: { ...NOTHING, force: 140, fall: 1.4, remains: Remains.Burnt, gear: 0.3, flames: 5 },
    [InfDeathType.Electro]: { ...NOTHING, force: 220, fall: 1.1, remains: Remains.Burnt, gear: 0.8, sparks: 1.4 },
    [InfDeathType.HeadExplode]: {
        ...SHOT, gibs: 6, drops: 16, height: NECK, force: 330, blood: 0.8, bleeding: 1.8, fall: 0.9, remains: Remains.Headless, gear: 1,
    },
    [InfDeathType.Nuke]: { ...NOTHING, force: 120, fall: 1.3, remains: Remains.Melted, gear: 0.4, fumes: 3.5 },
};
/** The tracks burst the body: limbs and blood shoot out to all sides, the rest stays flat on the ground. */
const RUN_OVER: DeathPlan = {
    ...SHOT, limbs: [Limb.LeftArm, Limb.RightLeg, Limb.Head, Limb.RightArm], gibs: 9, drops: 26, height: FLOOR, force: 340, blood: 1.3,
    bleeding: 0.5, fall: 0, remains: Remains.Crushed, gear: 0.7,
};
const DROPPED_DEAD: DeathPlan = { ...SHOT, gibs: 0, drops: 0, force: 90, blood: 0.6, remains: Remains.Toppled };
const CRASHED: DeathPlan = {
    ...SHOT, limbs: [Limb.LeftArm, Limb.RightLeg], gibs: 5, drops: 16, force: 340, bleeding: 0.9, fall: 0, gear: 1, hot: true,
};
/** Decides what is left of somebody. Undefined when there is nothing to see. */
export function planDeath(circumstances: Circumstances, gore: boolean): DeathPlan | undefined {
    const plan = choosePlan(circumstances);
    if (!plan || gore) {
        return plan;
    }
    return { ...NOTHING, force: plan.force, fall: plan.fall, gear: plan.gear };
}
function choosePlan({ cause, way, place, human, machine, crashed }: Circumstances): DeathPlan | undefined {
    if (way === DeathType.Temporal || way === DeathType.None) {
        return undefined;
    }
    if (way === DeathType.Crush) {
        return machine ? { ...RUN_OVER, ...BLOODLESS } : human ? RUN_OVER : { ...RUN_OVER, limbs: [Limb.LeftLeg], gibs: 6 };
    }
    if (crashed) {
        return CRASHED;
    }
    let plan = PLANS[cause] ?? DROPPED_DEAD;
    plan = { ...plan, ...adaptToPlace(plan, place) };
    if (!human) {
        plan = { ...plan, ...simplify(plan, place) };
    }
    return machine ? { ...plan, ...BLOODLESS } : plan;
}
/** Fills in for the match where it shows nothing. */
function adaptToPlace(plan: DeathPlan, place: Place): Partial<DeathPlan> {
    const { remains } = plan;
    const isWhole = remains === Remains.Kept || remains === Remains.Toppled;
    switch (place) {
        case Place.Air:
            return { remains: remains === Remains.None ? remains : Remains.Thrown, fall: 0, flames: 0 };
        case Place.Water:
            // Without a wound they simply drown.
            return {
                remains: isWhole ? Remains.Thrown : Remains.None, fall: 0, flames: 0, blood: plan.drops ? plan.blood : 0,
                height: SWIMMING,
            };
        case Place.Shore:
            return { remains: isWhole ? Remains.Toppled : remains };
        case Place.Inside:
            return { ...DROPPED_DEAD, remains: Remains.Thrown, force: 380, fall: 0, flames: 2.2 };
        default:
            return {};
    }
}
/** An animal keeps its body whatever hit it, because the match shows it falling over. */
function simplify({ limbs, gibs, blood, remains }: DeathPlan, place: Place): Partial<DeathPlan> {
    const special = remains === Remains.Burnt || remains === Remains.Thrown;
    const shown = place === Place.Ground ? Remains.Kept : place === Place.Shore ? Remains.Toppled : Remains.Thrown;
    return {
        limbs: limbs.length ? [Limb.LeftLeg] : [], gibs: Math.min(gibs, 4), blood: blood * 0.7,
        fall: remains === Remains.Thrown ? 0 : 0.6, remains: special ? remains : shown,
    };
}

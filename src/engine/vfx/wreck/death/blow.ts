import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import type { WarheadData, WeaponData } from "../../combat/weaponClass";
import { Ring, type GroundZero } from "../../core/GroundZeros";
/** What killed something, as far as it changes the way it breaks. */
export type Cause = "shell" | "bomb" | "bullets" | "laser" | "tesla" | "fire" | "toxic" | "sonic" | "claws" | "nuke";
export interface Blow {
    cause: Cause;
    /** Direction in which the attack pushes, of length 1. */
    dirX: number;
    dirZ: number;
    /** Damage of the weapon compared to the hit points of its target, 0 to 1. */
    force: number;
    /** One of the strongest explosions takes it, and this close to the centre it was. The push leads away from there. */
    zero?: GroundZero;
    ring?: Ring;
}
/** The explosion that leaves nothing of something standing, if it was one of those. */
export function getRazing({ blow }: { blow?: Pick<Blow, "zero" | "ring"> }): GroundZero | undefined {
    return (blow?.ring ?? Ring.None) >= Ring.Flat ? blow!.zero : undefined;
}
/** Shells and bombs this strong throw a tank over. */
const HEAVY_DAMAGE = 190;
const NUCLEAR_DAMAGE = 500;
export function findCause(weapon: { rules?: Partial<WeaponData["rules"]>; warhead?: { rules?: WarheadData } } | undefined, isFromAbove: boolean): Cause {
    const rules = weapon?.rules ?? {};
    const warhead = weapon?.warhead?.rules ?? {};
    const damage = rules.damage ?? 0;
    if (warhead.infDeath === InfDeathType.Nuke && damage >= NUCLEAR_DAMAGE) {
        return "nuke";
    }
    if (rules.isLaser) {
        return "laser";
    }
    if (rules.isElectricBolt || warhead.electricAssault || warhead.infDeath === InfDeathType.Electro) {
        return "tesla";
    }
    if (rules.isRadBeam || warhead.radiation) {
        return "toxic";
    }
    if (rules.isSonic || warhead.sonic) {
        return "sonic";
    }
    if (warhead.parasite) {
        return "claws";
    }
    if (warhead.infDeath === InfDeathType.Fire && damage < HEAVY_DAMAGE) {
        return "fire";
    }
    if (damage >= HEAVY_DAMAGE || warhead.ivanBomb || isFromAbove) {
        return "bomb";
    }
    return warhead.bullets ? "bullets" : "shell";
}

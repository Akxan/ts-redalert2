import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import type { BlastKind } from "../core/VfxSignals";
import { isOfTheDead, type WarheadData } from "./weaponClass";
export interface BlastClass {
    power: number;
    kind: BlastKind;
}
const NUCLEAR_ANIM = "NUKEANIM";
/** Small mushroom clouds: demolition truck, terrorist, elite V3. */
const SMALL_NUCLEAR_ANIMS = ["MININUKE", "DEMTEXP"];
/** Power of a nuclear missile, and the damage it does. A reactor that blows up uses the same warhead with less of it. */
export const NUKE_POWER = 12;
const NUKE_DAMAGE = 600;
/**
 * Power and look of an explosion, 1 = a tank that blows up.
 * Undefined for warheads that do not explode, such as bullets.
 */
export function classifyBlast(warhead: WarheadData, damage: number, flak: boolean = false): BlastClass | undefined {
    if (warhead.bullets || warhead.temporal || warhead.sonic || warhead.mindControl || warhead.psychicDamage ||
        warhead.electricAssault || warhead.parasite || isOfTheDead(warhead) || !(damage > 1)) {
        return undefined;
    }
    const anims = (warhead.animList ?? []).map((name) => name.toUpperCase());
    if (anims.includes(NUCLEAR_ANIM)) {
        return { power: NUKE_POWER * Math.min(1, Math.pow(damage / NUKE_DAMAGE, 0.55)), kind: "nuke" };
    }
    const spread = Math.min(6, warhead.cellSpread ?? 0);
    const power = 0.04 * Math.pow(Math.min(damage, 1500), 0.55) * (1 + 0.45 * spread);
    if (SMALL_NUCLEAR_ANIMS.some((name) => anims.includes(name))) {
        return { power: Math.min(6, power * 1.4), kind: "nuke" };
    }
    return { power: Math.min(4, Math.max(0.15, flak ? power * 0.65 : power)), kind: getKind(warhead) };
}
function getKind(warhead: WarheadData): BlastKind {
    if (warhead.radiation || warhead.name?.toLowerCase() === "gas") {
        return "toxic";
    }
    switch (warhead.infDeath) {
        case InfDeathType.Fire:
            return "fire";
        case InfDeathType.Electro:
            return "electric";
        default:
            return "shell";
    }
}
/** Damage of an explosion without a known weapon. Long lists of animations have one for every 25 points. */
export function estimateDamage({ animList = [] }: WarheadData, anim: string | undefined): number {
    if (animList.some((name) => name.toUpperCase() === NUCLEAR_ANIM)) {
        return NUKE_DAMAGE;
    }
    if (animList.length < 3) {
        return 300;
    }
    const index = anim ? animList.lastIndexOf(anim) : -1;
    return index < 0 ? 120 : index * 25 + 20;
}
/** Radius of the crater in world units, a tile is 256 wide. 0 = the ground stays as it is. */
export function getCraterRadius(power: number, kind: BlastKind): number {
    switch (kind) {
        case "nuke":
            return Math.min(740, 205 * Math.sqrt(power));
        case "shell":
        case "building":
            return power < 0.28 ? 0 : Math.min(260, 128 * Math.sqrt(power));
        default:
            return 0;
    }
}
/** How deep it is compared to its radius: a grenade leaves a hollow, a bomb a pit. */
export function getCraterDepth(radius: number): number {
    return radius * Math.min(0.42, 0.06 + radius / 470);
}
/** Radius of the burnt ground in world units. */
export function getScorchRadius(power: number, kind: BlastKind): number {
    const share = { shell: 175, building: 170, fire: 230, electric: 120, toxic: 0, nuke: 330 }[kind];
    return Math.min(1200, share * Math.sqrt(power));
}

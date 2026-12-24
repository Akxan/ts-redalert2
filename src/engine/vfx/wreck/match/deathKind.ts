import { DeathType } from "@/game/gameobject/common/DeathType";
import type { MatchBridge, MatchObject } from "./matchTypes";
/** How something comes to its end, as far as pieces of it are concerned. */
export enum DeathKind {
    /** Erased, eaten, never seen or something for another effect: no pieces. */
    None = 0,
    Vehicle = 1,
    /** A hull that fills with water without an explosion. */
    Sinking = 2,
    Missile = 3,
    Building = 4,
    /** Walls, lamps, benches: too small for a collapse. */
    SmallThing = 5,
    Bridge = 6,
    Tree = 7
}
/** Buildings with fewer hit points than this are street furniture. */
const SMALL_STRENGTH = 250;
/** Damage from which on the weapon of a falling aircraft makes an explosion of its own. */
const EXPLOSIVE_DAMAGE = 40;
export function classifyDeath(object: MatchObject): DeathKind {
    const { rules = {}, deathType } = object;
    // Passengers die inside of something, and an erased or eaten unit leaves nothing.
    if (!object.isSpawned || deathType === DeathType.Temporal || deathType === DeathType.None) {
        return DeathKind.None;
    }
    if (object.isVehicle() || object.isAircraft()) {
        if (rules.organic || deathType === DeathType.Crush) {
            return DeathKind.None;
        }
        return rules.missileSpawn ? DeathKind.Missile : deathType === DeathType.Sink ? DeathKind.Sinking : DeathKind.Vehicle;
    }
    if (object.isBuilding()) {
        return rules.isLightpost || rules.invisibleInGame ? DeathKind.None : isSmallThing(object) ? DeathKind.SmallThing : DeathKind.Building;
    }
    if (object.isOverlay()) {
        return rules.wall ? DeathKind.SmallThing : (object as MatchBridge).isBridge() ? DeathKind.Bridge : DeathKind.None;
    }
    return object.isTerrain() ? DeathKind.Tree : DeathKind.None;
}
/** True if a weapon of its own goes off at its death and makes the explosion. */
export function blowsItselfUp({ explodes, isCrashing, rules, armedTrait }: MatchObject): boolean {
    if (isCrashing) {
        const weapon = armedTrait?.deathWeapon;
        return (weapon?.rules?.damage ?? 0) > EXPLOSIVE_DAMAGE && !weapon?.warhead?.rules?.bullets;
    }
    return !!explodes && !!rules?.deathWeapon;
}
function isSmallThing({ rules = {}, art, explodes }: MatchObject): boolean {
    const { width = 1, height = 1 } = art?.foundation ?? {};
    return !!rules.wall || (width * height <= 2 && (rules.strength ?? 0) < SMALL_STRENGTH && !explodes);
}

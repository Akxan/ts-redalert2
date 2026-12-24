import type { SuperWeaponType } from "@/game/type/SuperWeaponType";
/** Whether a building is the machine for a superweapon. One that has just been placed does not have the weapon itself yet, so its rules are asked. */
export function makesWeapon(thing: any, type: SuperWeaponType, rules: any): boolean {
    const name = thing.isBuilding?.() && thing.rules.superWeapon;
    return !!name && rules.getSuperWeapon(name).type === type;
}

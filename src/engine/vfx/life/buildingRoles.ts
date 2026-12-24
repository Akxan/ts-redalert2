import { FactoryType } from "@/game/rules/TechnoRules";
import type { BuildingRules } from "./matchTypes";
/** What comes out of the roof while a building works. */
export enum Exhaust {
    None = 0,
    Smoke = 1,
    Steam = 2,
    Arcs = 3
}
export interface BuildingRole {
    exhaust: Exhaust;
    /** How thick the smoke is, 1 = that of a power plant. */
    output: number;
    isPlant: boolean;
    /** Lights along the edge, for landing aircraft. */
    hasRunway: boolean;
    /** A gate that vehicles come out of. */
    hasGate: boolean;
    /** Harbour lights, one per side. */
    isHarbour: boolean;
    /** May carry a warning light if it is tall. */
    canBeTall: boolean;
}
const ALLIED = 0;
const SOVIET = 1;
/** A Soviet plant above this power is the nuclear one with its cooling tower. */
const NUCLEAR_POWER = 1000;
const NO_ROLE: BuildingRole = { exhaust: Exhaust.None, output: 0, isPlant: false, hasRunway: false, hasGate: false, isHarbour: false, canBeTall: false };
export function getBuildingRole(rules: BuildingRules): BuildingRole {
    if (rules.wall || rules.gate || rules.isLightpost || rules.invisibleInGame) {
        return NO_ROLE;
    }
    return {
        exhaust: getExhaust(rules),
        output: isPlant(rules) || rules.refinery ? 1 : 0.5,
        isPlant: isPlant(rules),
        hasRunway: !!rules.helipad || rules.factory === FactoryType.AircraftType,
        hasGate: rules.factory === FactoryType.UnitType,
        isHarbour: rules.factory === FactoryType.NavalUnitType,
        canBeTall: !rules.isBaseDefense,
    };
}
/** False for walls, defences and the like: there is nothing to see while they work. */
export function isLively(rules: BuildingRules): boolean {
    const { exhaust, hasRunway, hasGate, isHarbour, canBeTall } = getBuildingRole(rules);
    return exhaust !== Exhaust.None || hasRunway || hasGate || isHarbour || canBeTall;
}
function isPlant({ power = 0, isBaseDefense }: BuildingRules): boolean {
    return power > 0 && !isBaseDefense;
}
function getExhaust(rules: BuildingRules): Exhaust {
    if (isPlant(rules)) {
        const isTesla = rules.aiBasePlanningSide === SOVIET && rules.power! < NUCLEAR_POWER;
        return isTesla ? Exhaust.Arcs : rules.aiBasePlanningSide === ALLIED || rules.aiBasePlanningSide === SOVIET ? Exhaust.Steam : Exhaust.None;
    }
    const isWorkshop = rules.factory === FactoryType.UnitType || rules.factory === FactoryType.NavalUnitType;
    return rules.refinery || rules.orePurifier || rules.constructionYard || isWorkshop ? Exhaust.Smoke : Exhaust.None;
}

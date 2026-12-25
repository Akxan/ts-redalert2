import type { BuildStatus } from "@/game/gameobject/Building";
import type { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import type { FactoryType } from "@/game/rules/TechnoRules";
import type { Point } from "./Facade";
/** What this module reads from the objects of a match. Everything optional may be missing in the data of a mod. */
export interface LifePlayer {
    color?: { asHex(): number };
    credits?: number;
    isObserver?: boolean;
    powerTrait?: { isLowPower(): boolean; getBlackoutDuration(): number };
}
export interface LifeObject {
    isSpawned: boolean;
    position: { worldPosition: Point };
    owner?: LifePlayer;
    cloakableTrait?: { isCloaked(): boolean };
    submergibleTrait?: { isSubmerged(): boolean };
    disguiseTrait?: { isDisguised(): boolean };
}
export interface LifeUnit extends LifeObject {
    isInfantry(): boolean;
}
/** The rules that tell what a building is for. */
export interface BuildingRules {
    power?: number;
    /** 0 = Allied, 1 = Soviet */
    aiBasePlanningSide?: number;
    refinery?: boolean;
    orePurifier?: boolean;
    constructionYard?: boolean;
    factory?: FactoryType;
    helipad?: boolean;
    isBaseDefense?: boolean;
    canBeOccupied?: boolean;
    wall?: boolean;
    gate?: boolean;
    isLightpost?: boolean;
    invisibleInGame?: boolean;
    radar?: boolean;
}
export interface LifeBuilding extends LifeObject {
    owner: LifePlayer;
    rules: BuildingRules;
    art: {
        imageName: string;
        useTheaterExtension: boolean;
        foundation: { width: number; height: number };
        /** In levels of 15 pixels. */
        height?: number;
        paletteType: number;
        customPaletteName?: string;
        /** The section of the art file, for everything the game reads only when it needs it. */
        art?: { getString(key: string): string; getNumber(key: string): number };
    };
    buildStatus?: BuildStatus;
    healthTrait?: { level: HealthLevel };
    poweredTrait?: { isPoweredOn(): boolean };
    garrisonTrait?: { isOccupied(): boolean };
    factoryTrait?: { status: number };
    warpedOutTrait?: { isActive(): boolean };
}

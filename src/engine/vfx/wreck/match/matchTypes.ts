import type { ArmorType } from "@/game/type/ArmorType";
import type { LocomotorType } from "@/game/type/LocomotorType";
import type { SpeedType } from "@/game/type/SpeedType";
import type { DeathType } from "@/game/gameobject/common/DeathType";
import type { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import type { WarheadData, WeaponData } from "../../combat/weaponClass";
import type { ObjectLook, OwnerColor } from "../art/ArtSource";
import type { ArtSection } from "../art/layers";
export interface Point {
    x: number;
    y: number;
    z: number;
}
/** The parts of match objects that the wrecks look at. Whatever is optional can be missing. */
export interface MatchObject {
    name?: string;
    isSpawned?: boolean;
    isDestroyed?: boolean;
    isCrashing?: boolean;
    deathType?: DeathType;
    /** Degrees. */
    direction?: number;
    /** Of aircraft, in degrees. */
    pitch?: number;
    roll?: number;
    position: { readonly worldPosition: Readonly<Point> };
    art?: Omit<ObjectLook, "rotors" | "section"> & {
        foundation?: { width: number; height: number };
        /** Levels of the map. */
        height?: number;
        turretOffset?: number;
        rotors?: { name: string; axis: Readonly<Point> }[];
        /** Of vehicles that are pictures. */
        facings?: number;
        startStandFrame?: number;
        standingFrames?: number;
        /** The section of the ini file. */
        art?: ArtSection;
    };
    rules?: {
        armor?: ArmorType;
        constructionYard?: boolean;
        crate?: boolean;
        deathWeapon?: string;
        debrisTypes?: string[];
        explosion?: string[];
        invisibleInGame?: boolean;
        isLightpost?: boolean;
        leaveRubble?: boolean;
        locomotor?: LocomotorType;
        maxDebris?: number;
        missileSpawn?: boolean;
        organic?: boolean;
        power?: number;
        refinery?: boolean;
        spawnsTiberium?: boolean;
        speedType?: SpeedType;
        storage?: number;
        strength?: number;
        techLevel?: number;
        tiberium?: boolean;
        turretAnim?: string;
        turretAnimIsVoxel?: boolean;
        wall?: boolean;
    };
    owner?: { color?: OwnerColor };
    healthTrait?: { health: number; level: HealthLevel };
    armedTrait?: { primaryWeapon?: { rules?: Partial<WeaponData["rules"]> }; deathWeapon?: { rules?: { damage?: number }; warhead?: { rules?: { bullets?: boolean } } } };
    /** Of whatever falls when it is shot. */
    crashableTrait?: { attackerInfo?: Attacker };
    harvesterTrait?: { ore: number; gems: number };
    moveTrait?: { velocity?: Readonly<Point> };
    turretTrait?: { facing: number };
    /** Which neighbours it is connected to, as in `wallTypes`. */
    wallTrait?: { readonly wallType?: number };
    /** Vehicles can change their explosives with their rank. */
    explodes?: boolean;
    turretNo?: number;
    isBuilding(): boolean;
    isVehicle(): boolean;
    isAircraft(): boolean;
    isTerrain(): boolean;
    isOverlay(): boolean;
}
export interface MatchBridge extends MatchObject {
    overlayId: number;
    isBridge(): boolean;
    /** Runs along the x axis of the map. */
    isXBridge(): boolean;
    isHighBridge(): boolean;
    getFoundation(): { width: number; height: number };
}
export interface Attacker {
    obj?: MatchObject;
    weapon?: { rules?: Partial<WeaponData["rules"]>; warhead?: { rules?: WarheadData } };
}

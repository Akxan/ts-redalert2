import type { ArmorType } from "@/game/type/ArmorType";
import type { SpeedType } from "@/game/type/SpeedType";
import type { DeathType } from "@/game/gameobject/common/DeathType";
import type { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import type { ObjectLook, OwnerColor } from "../art/ArtSource";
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
    position: { readonly worldPosition: Readonly<Point> };
    art?: ObjectLook & {
        foundation?: { width: number; height: number };
        /** Levels of the map. */
        height?: number;
        turretOffset?: number;
        rotors?: unknown[];
        /** The section of the ini file. */
        art?: { getString(key: string): string | undefined };
    };
    rules?: {
        armor?: ArmorType;
        crate?: boolean;
        deathWeapon?: string;
        debrisTypes?: string[];
        invisibleInGame?: boolean;
        isLightpost?: boolean;
        leaveRubble?: boolean;
        maxDebris?: number;
        missileSpawn?: boolean;
        organic?: boolean;
        power?: number;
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
    armedTrait?: { deathWeapon?: { rules?: { damage?: number }; warhead?: { rules?: { bullets?: boolean } } } };
    harvesterTrait?: { ore: number; gems: number };
    moveTrait?: { velocity?: Readonly<Point> };
    turretTrait?: { facing: number };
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
    weapon?: { warhead?: { rules?: { infDeath?: number } } };
}

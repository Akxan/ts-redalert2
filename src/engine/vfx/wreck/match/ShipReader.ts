import { ObjectType } from "@/engine/type/ObjectType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { classifyWeapon, isEnergyWeapon, WeaponClass, type WeaponData } from "../../combat/weaponClass";
import type { GroundModel } from "../../core/GroundModel";
import type { VfxWorld } from "../../core/VfxContext";
import type { Look } from "../../gore/SoldierArt";
import { CrewReader } from "../../sea/Crew";
import type { ShipDeath, ShipWreck } from "../death/ShipWreck";
import type { VehicleDeath } from "../death/VehicleWreck";
import { Blow, Vessel } from "../death/ship/vessel";
import type { Attacker, MatchObject } from "./matchTypes";
interface ShipRules {
    naval?: boolean;
    /** Dolphins and squids. */
    organic?: boolean;
    underwater?: boolean;
    locomotor?: LocomotorType;
    speedType?: SpeedType;
    passengers?: number;
    spawns?: string;
    spawnsNumber?: number;
}
type Ship = MatchObject & { rules?: ShipRules; armedTrait?: { getWeapons?(): unknown[] } };
/** From so many aircraft on it is a carrier. */
const CARRIER_PLANES = 2;
/** Finds out everything about a ship that matters for the way it goes down. */
export class ShipReader {
    private crews: CrewReader;
    constructor(private world: VfxWorld, ground: GroundModel) {
        this.crews = new CrewReader(world, ground);
    }
    describe<T extends VehicleDeath>(death: T, ship: Ship, attacker: Attacker | undefined): T & ShipDeath {
        const planes = this.countPlanes(ship);
        return {
            ...death, planes, vessel: getVessel(ship, planes), strike: getBlow(attacker), crew: this.readCrew(ship),
            drawn: this.world.renderableManager?.getRenderableByGameObject(ship), from: attacker?.obj?.position.worldPosition,
        };
    }
    /** Undefined for owners without soldiers of their own. */
    readCrew({ owner }: MatchObject): Look | undefined {
        return this.crews.read(owner);
    }
    /** The first ship on the screen, so that everything is ready for its end. */
    showTo(wreck: ShipWreck): void {
        const ship = wreck.isReady ? undefined : this.world.scan.vehicles.find(({ rules }) => rules?.naval && !rules.organic);
        if (ship) {
            wreck.prepare(this.world.renderableManager?.getRenderableByGameObject(ship));
        }
    }
    private countPlanes({ rules: { spawns, spawnsNumber = 0 } = {} }: Ship): number {
        const { rules } = this.world.game ?? {};
        return spawns && rules?.hasObject(spawns, ObjectType.Aircraft) && !rules.getObject(spawns, ObjectType.Aircraft).missileSpawn ? spawnsNumber : 0;
    }
}
function getVessel(ship: Ship, planes: number): Vessel {
    const { underwater, locomotor, speedType, passengers } = ship.rules ?? {};
    return ship.isAircraft() || locomotor === LocomotorType.Jumpjet ? Vessel.Aircraft
        : underwater ? Vessel.Submarine
            : speedType === SpeedType.Hover || passengers ? Vessel.Lander
                : planes >= CARRIER_PLANES ? Vessel.Carrier
                    : ship.armedTrait ? Vessel.Warship : Vessel.Liner;
}
function getBlow({ obj, weapon }: Attacker = {}): Blow {
    const data = weapon as WeaponData | undefined;
    if (!data?.rules) {
        return Blow.Light;
    }
    if (isEnergyWeapon(data)) {
        return data.rules.isSonic ? Blow.Shake : Blow.Heat;
    }
    switch (classifyWeapon(data, obj as unknown as Parameters<typeof classifyWeapon>[1])) {
        case WeaponClass.Torpedo:
            return Blow.Torpedo;
        case WeaponClass.Bomb:
            return Blow.Bomb;
        case WeaponClass.TankGun:
        case WeaponClass.NavalGun:
        case WeaponClass.Artillery:
        case WeaponClass.Rocket:
            return data.warhead?.rules?.infDeath === InfDeathType.Fire ? Blow.Heat : Blow.Shell;
        case WeaponClass.Flame:
            return Blow.Heat;
        case undefined:
            return data.warhead?.rules?.sonic ? Blow.Shake : Blow.Light;
        default:
            return Blow.Light;
    }
}

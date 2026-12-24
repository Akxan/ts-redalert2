import { BridgeOverlayTypes, OverlayBridgeType } from "@/game/map/BridgeOverlayTypes";
import { ArmorType } from "@/game/type/ArmorType";
import { SpeedType } from "@/game/type/SpeedType";
import type { ObjectLook } from "../art/ArtSource";
import type { Stance, VehicleLook } from "../art/WreckArt";
import type { Footprint } from "../art/footprint";
import type { DeckDeath } from "../death/BridgeBreak";
import type { BuildingDeath } from "../death/BuildingCollapse";
import type { Purpose } from "../death/building/fates";
import type { SmallDeath } from "../death/SmallBreak";
import type { TreeDeath } from "../death/TreeBreak";
import { findCause, type Blow } from "../death/blow";
import type { Build, Load } from "../death/machine/fates";
import type { Undercarriage, VehicleDeath } from "../death/VehicleWreck";
import type { Fabric } from "../sprites/rubbleSprites";
import { blowsItselfUp } from "./deathKind";
import type { Attacker, MatchBridge, MatchObject, Point } from "./matchTypes";
import type { Direction } from "./TreePush";
const TILE = 256;
const DEGREE = Math.PI / 180;
/** Ticks per second at the usual match speed. */
const TICKS_PER_SECOND = 30;
/** Hit points of a usual tank. */
const USUAL_STRENGTH = 300;
const SANDBAGS = "GASAND";
/** Civilian vehicles with fewer hit points are thrown around by every shell. */
const CAR_STRENGTH = 220;
const FUEL_TRUCKS = /TRUCK|FUEL|TANKER/i;
const FUEL_STORES = /OIL|FUEL|GAS\d|TANK/i;
/** Only reactors make so much power. */
const REACTOR_POWER = 1000;
/** Tiles that the largest house of a family covers. */
const HOUSE_TILES = 9;
const ONE_TILE = { width: 1, height: 1 };
type PlacedObject = Pick<MatchObject, "position" | "isTerrain" | "isOverlay"> & {
    art?: { foundation?: { width: number; height: number }; height?: number };
};
/** Copies what is needed to find a picture. Getters of the original would not survive a spread. */
export function getLook({ art }: MatchObject): ObjectLook | undefined {
    return art && {
        imageName: art.imageName, isVoxel: art.isVoxel, noHva: art.noHva, useTheaterExtension: art.useTheaterExtension,
        paletteType: art.paletteType, customPaletteName: art.customPaletteName, remapable: art.remapable, section: art.art,
    };
}
export function getVehicleLook(vehicle: MatchObject): VehicleLook | undefined {
    const look: VehicleLook | undefined = getLook(vehicle);
    const rotors = vehicle.art?.rotors;
    if (look && rotors?.length) {
        look.rotors = rotors.map(({ name, axis: { x, y, z } }) => ({ name, axis: [x, y, z] }));
    }
    if (look?.isVoxel === false) {
        look.stance = getStance(vehicle);
    }
    return look && vehicle.turretTrait ? {
        ...look, turretName: `${look.imageName}tur${vehicle.turretNo || ""}`, barrelName: look.imageName + "barl",
        turretOffset: vehicle.art?.turretOffset,
    } : look;
}
/** The picture in which a vehicle stands, chosen as the match does it. */
function getStance({ art, direction = 0 }: MatchObject): Stance {
    const { facings = 8, startStandFrame = 0, standingFrames = 1 } = art ?? {};
    return {
        start: startStandFrame, frames: standingFrames, directions: facings,
        direction: Math.round((((direction - 45 + 360) % 360) / 360) * facings) % facings,
    };
}
/** Model of the gun on top of a building, if it has one. */
function getGunLook(building: MatchObject): VehicleLook | undefined {
    const { turretAnim, turretAnimIsVoxel } = building.rules ?? {};
    const look = getLook(building);
    const name = turretAnim?.toLowerCase();
    return look && name && turretAnimIsVoxel
        ? { ...look, imageName: name, isVoxel: true, turretName: name, barrelName: name.includes("tur") ? name.replace("tur", "barl") : undefined }
        : undefined;
}
/** Compared to a tank. */
export function getVehicleSize({ rules = {}, art }: MatchObject): number {
    const size = Math.min(2, Math.max(0.6, Math.pow((rules.strength || USUAL_STRENGTH) / USUAL_STRENGTH, 0.4)));
    // The few that are images are small creatures and robots.
    return art?.isVoxel === false ? size * 0.7 : size;
}
/** World units per second along the ground. */
export function getVelocity({ moveTrait }: MatchObject): { vx: number; vz: number } {
    const { x = 0, z = 0 } = moveTrait?.velocity ?? {};
    return { vx: x * TICKS_PER_SECOND, vz: z * TICKS_PER_SECOND };
}
/** @param velocity Of an aircraft that crashed, the match does not tell it */
export function describeVehicle(vehicle: MatchObject, velocity = getVelocity(vehicle)): VehicleDeath {
    const { position, direction = 0, turretTrait, owner, harvesterTrait: { ore = 0, gems = 0 } = {}, rules = {}, art } = vehicle;
    const { x, y, z } = position.worldPosition;
    return {
        x, y, z, direction, turretDirection: turretTrait?.facing, vx: velocity.vx, vz: velocity.vz,
        size: getVehicleSize(vehicle), undercarriage: getUndercarriage(vehicle), look: getVehicleLook(vehicle), color: owner?.color,
        hasBlast: !blowsItselfUp(vehicle), type: vehicle.name, build: getBuild(vehicle), load: getLoad(vehicle), hasOwnWheels: hasTyres(vehicle) && !!rules.maxDebris,
        ore: Math.min(1, (ore + gems) / (rules.storage || 1)), gems: gems / (ore + gems || 1),
        blades: art?.rotors?.length ? 2 + art.rotors.length : 0,
    };
}
/**
 * How something was hit.
 * @param turn Angle for attacks from nowhere
 */
export function describeBlow(object: MatchObject, attacker: Attacker | undefined, turn: number): Blow {
    const damage = attacker?.weapon?.rules?.damage ?? 0;
    return {
        ...getPush(object, attacker, turn), cause: findCause(attacker?.weapon, !!attacker?.obj?.isAircraft()),
        force: Math.min(1, damage / (object.rules?.strength || USUAL_STRENGTH)),
    };
}
function getBuild(vehicle: MatchObject): Build {
    const { strength = USUAL_STRENGTH, techLevel = -1 } = vehicle.rules ?? {};
    const undercarriage = getUndercarriage(vehicle);
    return undercarriage === "tracks" ? "tank" : undercarriage === "none" ? "hover" : strength <= CAR_STRENGTH && techLevel < 0 ? "car" : "truck";
}
function getLoad(vehicle: MatchObject): Load {
    const { harvesterTrait, name = "", armedTrait } = vehicle;
    const weapon = armedTrait?.primaryWeapon?.rules;
    if (harvesterTrait) {
        return "ore";
    }
    if (blowsItselfUp(vehicle)) {
        return "explosives";
    }
    return weapon?.isElectricBolt ? "charge" : weapon ? "ammunition" : FUEL_TRUCKS.test(name) ? "fuel" : "none";
}
/** Middle of an object on the ground. The match keeps trees, walls and bridges at the north corner of their tile. */
export function getPlace(object: PlacedObject, foundation = ONE_TILE): Point {
    const { x, y, z } = object.position.worldPosition;
    return object.isTerrain() || object.isOverlay()
        ? { x: x + (foundation.width * TILE) / 2, y, z: z + (foundation.height * TILE) / 2 }
        : { x, y, z };
}
export function describeFootprint(object: PlacedObject, foundation = object.art?.foundation ?? ONE_TILE): Footprint {
    const { x, y, z } = getPlace(object, foundation);
    const width = foundation.width * TILE;
    const depth = foundation.height * TILE;
    return { x: x - width / 2, y, z: z - depth / 2, width, depth, levels: object.art?.height || 1 };
}
export function describeBuilding(building: MatchObject): BuildingDeath {
    const { rules = {}, owner } = building;
    return {
        ...describeFootprint(building), look: getLook(building), color: owner?.color, fabric: getFabric(building),
        isPowered: !!rules.power, leavesRuin: !!rules.leaveRubble, hasBlast: !blowsItselfUp(building),
        gun: getGunLook(building), gunDirection: building.turretTrait?.facing, type: building.name, purpose: getPurpose(building),
    };
}
function getPurpose({ name = "", rules = {}, art, armedTrait }: MatchObject): Purpose {
    const { power = 0, techLevel = -1, refinery, constructionYard } = rules;
    const { width, height } = art?.foundation ?? ONE_TILE;
    const weapon = armedTrait?.primaryWeapon?.rules;
    if (power > 0) {
        return power >= REACTOR_POWER ? "reactor" : "power";
    }
    if (refinery || FUEL_STORES.test(name)) {
        return "tanks";
    }
    if ((weapon?.isElectricBolt || weapon?.isLaser) && width * height <= 4) {
        return "coil";
    }
    return techLevel < 0 && !constructionYard && width * height <= HOUSE_TILES ? "house" : "hall";
}
export function describeSmallThing(object: MatchObject): SmallDeath {
    return {
        ...describeFootprint(object), look: getLook(object), color: object.owner?.color,
        fabric: object.name === SANDBAGS ? "sand" : getFabric(object), links: object.wallTrait?.wallType,
    };
}
export function describeBridge(bridge: MatchBridge): DeckDeath {
    return {
        ...describeFootprint(bridge, bridge.getFoundation()), look: getLook(bridge), isHigh: bridge.isHighBridge(), isAlongX: bridge.isXBridge(),
        fabric: BridgeOverlayTypes.getOverlayBridgeType(bridge.overlayId) === OverlayBridgeType.Wood ? "wood" : "concrete",
    };
}
export function describeTree(tree: MatchObject, push: Direction): TreeDeath {
    const name = tree.name?.toUpperCase() ?? "";
    return {
        ...getPlace(tree), ...push, look: getLook(tree),
        kind: /TREE|TIBTRE/.test(name) ? "tree" : /POLE|BOXES/.test(name) ? "pole" : "sign",
    };
}
/**
 * Direction in which the attack pushes something over.
 * @param turn Angle for attacks from nowhere
 */
export function getPush(object: MatchObject, attacker: Attacker | undefined, turn: number): Direction {
    const place = getPlace(object);
    const from = attacker?.obj?.position.worldPosition;
    const x = from ? place.x - from.x : 0;
    const z = from ? place.z - from.z : 0;
    const distance = Math.hypot(x, z);
    return distance > 1 ? { dirX: x / distance, dirZ: z / distance } : { dirX: Math.cos(turn), dirZ: Math.sin(turn) };
}
/** Direction in which a vehicle drives. */
export function getHeading(vehicle: MatchObject): Direction {
    const angle = (vehicle.direction ?? 0) * DEGREE;
    return { dirX: -Math.sin(angle), dirZ: -Math.cos(angle) };
}
function getUndercarriage(vehicle: MatchObject): Undercarriage {
    const { rules: { speedType } = {}, art } = vehicle;
    if (vehicle.isAircraft() || art?.isVoxel === false) {
        return "none";
    }
    return speedType === SpeedType.Wheel || hasTyres(vehicle) ? "wheels" : speedType === SpeedType.Track ? "tracks" : "none";
}
function hasTyres({ rules }: MatchObject): boolean {
    return !!rules?.debrisTypes?.includes("TIRE");
}
/** The armour of a power plant says wood too, but only what nobody can build looks like it. */
export function getFabric({ rules = {} }: MatchObject): Fabric {
    const { armor, techLevel = -1, power } = rules;
    return armor === ArmorType.Wood && techLevel < 0 && !power ? "wood" : armor === ArmorType.Steel ? "steel" : "concrete";
}

import * as THREE from "three";
import { moveInSight, SIGHT_WAY, type GroundModel } from "./GroundModel";
interface Point {
    x: number;
    y: number;
    z: number;
}
interface MatchObject {
    readonly position: { readonly worldPosition: Readonly<Point> };
    /** In degrees, both the way a vehicle looks and its turret. */
    readonly direction?: number;
    readonly turretTrait?: { readonly facing: number };
    isBuilding(): boolean;
}
/** What the game draws for a unit. */
interface DrawnUnit {
    getPosition(): Readonly<Point>;
    /** Movement that only exists on the screen. */
    readonly poseObj?: THREE.Object3D;
    /** Of a turret. Its crew keeps it level while the hull leans. */
    readonly barrel?: THREE.Object3D;
}
interface Drawings {
    getRenderableByGameObject(object: MatchObject): DrawnUnit | undefined;
    locateGround?(place: Readonly<Point>): Readonly<Point> | undefined;
    locateMuzzle?(shooter: MatchObject, muzzle: Point, isMissile: boolean): boolean;
}
/** Where to look up what is drawn. */
export interface DrawnWorld {
    readonly renderableManager?: Drawings;
}
const offset = new THREE.Vector3();
/**
 * Takes a point of a unit from its place in the match to the one on the screen: units glide from
 * tick to tick, sink into craters, sway and lean. Points of buildings stay where they are.
 */
export function toDrawn(world: DrawnWorld, unit: MatchObject, point: Point): void {
    const drawn = findDrawn(world, unit);
    if (!drawn) {
        return;
    }
    const { x, y, z } = unit.position.worldPosition;
    offset.set(point.x - x, point.y - y, point.z - z);
    if (drawn.poseObj) {
        offset.applyMatrix4(drawn.poseObj.matrix);
    }
    const place = drawn.getPosition();
    point.x = place.x + offset.x;
    point.y = place.y + offset.y;
    point.z = place.z + offset.z;
}
/**
 * The same for the muzzle of a gun, which its crew may have raised. A model has it where its barrel ends.
 * @param isMissile It hangs below a wing or stands on a launcher
 * @returns Whether the place is on a model
 */
export function toDrawnMuzzle(world: DrawnWorld, unit: MatchObject, muzzle: Point, isMissile = false): boolean {
    const barrel = findDrawn(world, unit)?.barrel;
    if (barrel?.rotation.x) {
        const { position, rotation } = barrel;
        const { x, y, z } = unit.position.worldPosition;
        const facing = ((unit.turretTrait?.facing ?? unit.direction ?? 0) * Math.PI) / 180;
        const dirX = Math.sin(facing);
        const dirZ = Math.cos(facing);
        const sin = Math.sin(rotation.x);
        const cos = Math.cos(rotation.x);
        const up = muzzle.y - y;
        const back = (muzzle.x - x) * dirX + (muzzle.z - z) * dirZ;
        const moved = up * sin + back * (cos - 1) + position.x * Math.sin(rotation.y) + position.z * Math.cos(rotation.y);
        muzzle.x += dirX * moved;
        muzzle.y = y + up * cos - back * sin + position.y;
        muzzle.z += dirZ * moved;
    }
    toDrawn(world, unit, muzzle);
    return !!world.renderableManager?.locateMuzzle?.(unit, muzzle, isMissile);
}
/** The same for a place on the ground or right above it, which may be in a crater. */
export function toDrawnGround({ renderableManager }: DrawnWorld, place: Point): void {
    const seen = renderableManager?.locateGround?.(place);
    if (seen) {
        place.x = seen.x;
        place.y = seen.y;
        place.z = seen.z;
    }
}
/**
 * Takes a point of a unit to its place in the world, for whatever flies off it. On the screen this is where `toDrawn` finds it. But in
 * a crater a unit is drawn nearer to the viewer instead of lower, and what falls from there would land on the edge and not at the bottom.
 */
export function toWorldPlace(world: DrawnWorld, ground: Pick<GroundModel, "shownY">, unit: MatchObject, point: Point): void {
    toDrawn(world, unit, point);
    const { x, y, z } = unit.position.worldPosition;
    const depth = y - ground.shownY(x, z, y);
    const pose = depth > 0 ? findDrawn(world, unit)?.poseObj?.position : undefined;
    if (pose) {
        moveInSight(point, -Math.min(depth + pose.y, Math.max(0, (pose.x + pose.z) / 2 / SIGHT_WAY)));
    }
}
/** Where a unit is on the screen. */
export function getDrawnPlace(world: DrawnWorld, unit: MatchObject): Point {
    const place = getMatchPlace(unit, 0);
    toDrawn(world, unit, place);
    return place;
}
/** Where a place above the feet of a unit is in the world, see `toWorldPlace`. */
export function getWorldPlace(world: DrawnWorld, ground: Pick<GroundModel, "shownY">, unit: MatchObject, height: number = 0): Point {
    const place = getMatchPlace(unit, height);
    toWorldPlace(world, ground, unit, place);
    return place;
}
function getMatchPlace({ position: { worldPosition: { x, y, z } } }: MatchObject, height: number): Point {
    return { x, y: y + height, z };
}
/** Buildings stay where they are. */
function findDrawn({ renderableManager }: DrawnWorld, unit: MatchObject): DrawnUnit | undefined {
    return unit.isBuilding() ? undefined : renderableManager?.getRenderableByGameObject(unit);
}

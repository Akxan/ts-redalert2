import type { GroundModel } from "../core/GroundModel";
import { Drive, UnitProfiles, type UnitType } from "../traffic/UnitProfile";
/** The parts of a unit of the match that are read. */
export interface Swimmer extends UnitType {
    readonly id: number;
    readonly isSpawned: boolean;
    readonly position: { readonly worldPosition: { readonly x: number; readonly y: number; readonly z: number } };
}
/** Something that swims through the water at the moment. */
export interface Hull {
    x: number;
    z: number;
    /** Direction and speed of its way, 0 as long as it lies still. */
    dirX: number;
    dirZ: number;
    speed: number;
    /** Half its length and half its width in world units. */
    readonly length: number;
    readonly width: number;
    /** False once it was not on the screen any more. */
    isHere: boolean;
}
const MAX_HULLS = 32;
/** Seconds in which a new speed is taken over: the match moves its units in steps. */
const HABIT_SECONDS = 0.2;
/** Further than this in one step and it was moved by something else. */
const LEAP = 400;
/** Follows the ships on the screen, for everything that they push aside. */
export class Hulls {
    readonly list = new Map<number, Hull>();
    constructor(private ground: GroundModel, private profiles: UnitProfiles = new UnitProfiles()) { }
    watch(units: readonly Swimmer[], dt: number): void {
        const { list, ground } = this;
        for (const hull of list.values()) {
            hull.isHere = false;
        }
        for (const unit of units) {
            const { x, y, z } = unit.position.worldPosition;
            const hull = list.get(unit.id);
            if (unit.isSpawned && ground.isWater(x, z, y) && (hull || list.size < MAX_HULLS)) {
                if (hull) {
                    move(hull, x, z, dt);
                }
                else {
                    this.add(unit, x, z);
                }
            }
        }
        for (const [id, hull] of list) {
            if (!hull.isHere) {
                list.delete(id);
            }
        }
    }
    private add(unit: Swimmer, x: number, z: number): void {
        const { drive, front, rear, side } = this.profiles.get(unit);
        if (drive === Drive.Ship || drive === Drive.Hover || drive === Drive.Fins) {
            this.list.set(unit.id, { x, z, dirX: 0, dirZ: 0, speed: 0, length: (front + rear) / 2, width: side, isHere: true });
        }
    }
}
function move(hull: Hull, x: number, z: number, dt: number): void {
    const dx = x - hull.x;
    const dz = z - hull.z;
    const way = Math.hypot(dx, dz);
    hull.x = x;
    hull.z = z;
    hull.isHere = true;
    const speed = way < LEAP && dt > 0 ? way / dt : 0;
    hull.speed += (speed - hull.speed) * (1 - Math.exp(-dt / HABIT_SECONDS));
    if (way > 0 && way < LEAP) {
        hull.dirX = dx / way;
        hull.dirZ = dz / way;
    }
}

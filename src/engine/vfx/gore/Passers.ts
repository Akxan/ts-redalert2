import type { SolidPlace } from "../core/BodyPool";
import type { SceneScan } from "../core/SceneScan";
import type { VfxContext } from "../core/VfxContext";
import { Drive, UnitProfiles, type UnitProfile, type UnitType } from "../traffic/UnitProfile";
import { Pose, type Corpse } from "./Corpse";
import { Draught } from "./doll/Draught";
/** The parts of a unit that are read. */
interface Unit extends UnitType {
    readonly isSpawned: boolean;
    readonly position: { readonly worldPosition: Readonly<{ x: number; y: number; z: number }> };
    readonly rules: UnitType["rules"] & { crusher?: boolean };
}
/** They have a bow that pushes somebody away. Tanks press him flat instead. */
const PUSHING = [Drive.Tracks, Drive.Wheels, Drive.Hover];
/** World units per second. Slower ones push nobody. */
const CREEP = 20;
/** Share per second in which the speed of a unit follows its steps from tick to tick. */
const STEADY = 12;
/** World units: who moves on by more than this in one frame was somewhere else in the meantime. */
const JUMP = 90;
/** World units from the middle of a body to its hands and feet. */
const REACH = 60;
/** What goes past the dead: a car or a hovercraft pushes them out of its way, and moving air tears at them. */
export class Passers {
    private readonly profiles = new UnitProfiles();
    private readonly places = new WeakMap<Unit, SolidPlace>();
    private readonly draught: Draught;
    constructor(ctx: VfxContext) {
        this.draught = new Draught(ctx);
    }
    update(dt: number, { vehicles }: Pick<SceneScan, "vehicles">, corpses: readonly Corpse[]): void {
        this.draught.update(dt, corpses);
        for (const unit of corpses.length ? vehicles as Unit[] : []) {
            if (unit.isSpawned && unit.rules && unit.isInfantry) {
                const place = this.follow(unit, dt), profile = this.profiles.get(unit);
                if (PUSHING.includes(profile.drive) && !unit.rules.crusher && Math.hypot(place.vx, place.vz) > CREEP) {
                    this.push(place, profile, corpses);
                }
            }
        }
    }
    /** Where it is, and how fast. */
    private follow(unit: Unit, dt: number): SolidPlace {
        const { x, y, z } = unit.position.worldPosition;
        let place = this.places.get(unit);
        if (!place || Math.hypot(x - place.x, z - place.z) > JUMP) {
            this.places.set(unit, (place = { x, y, z, dirX: 1, dirZ: 0, vx: 0, vz: 0 }));
        }
        const share = 1 - Math.exp(-dt * STEADY);
        place.vx += ((x - place.x) / dt - place.vx) * share;
        place.vz += ((z - place.z) / dt - place.vz) * share;
        place.x = x;
        place.y = y;
        place.z = z;
        const speed = Math.hypot(place.vx, place.vz);
        if (speed > CREEP) {
            place.dirX = place.vx / speed;
            place.dirZ = place.vz / speed;
        }
        return place;
    }
    private push(place: SolidPlace, profile: UnitProfile, corpses: readonly Corpse[]): void {
        const reach = Math.hypot(Math.max(profile.front, profile.rear), profile.side) + REACH;
        for (const corpse of corpses) {
            const { doll, x, y, z } = corpse;
            if (corpse.pose === Pose.Lying && !corpse.flat && doll && Math.abs(y - place.y) < profile.top &&
                Math.hypot(x - place.x, z - place.z) < reach && doll.isInWay(place, profile)) {
                const limp = doll.letGo();
                corpse.isLimp ||= !!limp;
                limp?.meet(place, profile);
            }
        }
    }
}

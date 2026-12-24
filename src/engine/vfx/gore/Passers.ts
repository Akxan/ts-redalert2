import type { SolidPlace } from "../core/BodyPool";
import type { SceneScan } from "../core/SceneScan";
import type { VfxContext } from "../core/VfxContext";
import { landAir, type Flow } from "../terrain/paint/LandAir";
import { Drive, UnitProfiles, type UnitProfile, type UnitType } from "../traffic/UnitProfile";
import { Pose, type Corpse } from "./Corpse";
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
/** Height in world units from which a rotor does not reach the ground any more, as in `Downdraft`. */
const ROTOR_REACH = 800;
/** Its wind on the ground right below it, in world units per second: a storm. A fast one leaves its wind behind. */
const STORM = 1650;
const TOO_FAST = 1000;
/** Compared to the length of a helicopter: where the wind is strongest, and where it is over. */
const RING = 0.8;
const END = 3;
/** Slower air does not even move a hand. */
const BREEZE = 900;
/** Gusts per second, and how much they add. */
const GUSTS = 5;
const GUST = 0.45;
/** Share of the speed of the air that lifts what it gets hold of. */
const LIFT = 0.12;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Units that pass the dead: a car or a hovercraft pushes them out of its way, and the wind of a rotor tears at them. */
export class Passers {
    private readonly profiles = new UnitProfiles();
    private readonly places = new WeakMap<Unit, SolidPlace>();
    private time = 0;
    constructor(private readonly ctx: VfxContext) { }
    update(dt: number, { vehicles, aircraft }: Pick<SceneScan, "vehicles" | "aircraft">, corpses: readonly Corpse[]): void {
        this.time += dt;
        if (landAir.isBlowing) {
            corpses.forEach((corpse) => this.flutter(corpse, dt));
        }
        for (const units of corpses.length ? [vehicles, aircraft] as Unit[][] : []) {
            for (const unit of units) {
                if (!unit.isSpawned || !unit.rules || !unit.isInfantry) {
                    continue;
                }
                const place = this.follow(unit, dt), profile = this.profiles.get(unit);
                if (profile.drive === Drive.Rotor) {
                    if (!landAir.isUsed) {
                        this.blow(place, profile, corpses, dt);
                    }
                }
                else if (PUSHING.includes(profile.drive) && !unit.rules.crusher && Math.hypot(place.vx, place.vz) > CREEP) {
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
    /** In the 3D view he lies in the same air as the grass around him. */
    private flutter(corpse: Corpse, dt: number): void {
        const { doll, x, y, z } = corpse;
        if (!doll || doll.isFlat || corpse.pose === Pose.Sinking) {
            return;
        }
        flow.x = flow.y = flow.z = 0;
        if (landAir.blow(x, y, z, flow)) {
            const gust = 1 + GUST * Math.sin(this.time * GUSTS * 2 + x) * Math.sin(this.time * GUSTS * 1.3 + z), speed = Math.hypot(flow.x, flow.z) * gust;
            if (speed >= BREEZE || doll.limp) {
                const limp = doll.letGo();
                corpse.isLimp ||= !!limp;
                limp?.blow(flow.x * gust, speed * LIFT, flow.z * gust, dt);
            }
        }
    }
    /** The air hits the ground below the rotor and runs away to all sides. */
    private blow({ x, y, z, vx, vz }: SolidPlace, { front }: UnitProfile, corpses: readonly Corpse[], dt: number): void {
        const height = y - this.ctx.ground.floorY(x, z, y);
        // Ten metres up, where it hovers, a large one still blows at 27 m/s on the ground.
        const strength = Math.max(0, 1 - (height / ROTOR_REACH) ** 4) * (1 - 0.6 * Math.min(1, Math.hypot(vx, vz) / TOO_FAST));
        if (height < 1 || STORM * strength < BREEZE) {
            return;
        }
        for (const corpse of corpses) {
            const { doll } = corpse, dx = corpse.x - x, dz = corpse.z - z, distance = Math.hypot(dx, dz) || 1, way = distance / front;
            if (way > END || !doll || doll.isFlat || corpse.pose === Pose.Sinking || corpse.y > y) {
                continue;
            }
            const gust = 1 + GUST * Math.sin(this.time * GUSTS * 2 + corpse.x) * Math.sin(this.time * GUSTS * 1.3 + corpse.z);
            const speed = STORM * strength * gust * (way < RING ? 0.35 + 0.65 * way / RING : (END - way) / (END - RING));
            if (speed < BREEZE && !doll.limp) {
                continue;
            }
            const limp = doll.letGo();
            corpse.isLimp ||= !!limp;
            limp?.blow((dx / distance) * speed, speed * LIFT, (dz / distance) * speed, dt);
        }
    }
}

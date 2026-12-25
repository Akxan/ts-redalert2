import { METER } from "@/engine/view3d/things/proportions";
import { airField, type Flow } from "../../air/AirField";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { WeatherPose } from "../../core/WeatherPose";
import { Drive } from "../../traffic/UnitProfile";
import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "../machines/Craft";
import { AIRSHIP, FlyingHull, HELICOPTER, PLANE } from "./FlyingHull";
import { GroundHull } from "./GroundHull";
import { senses } from "./Senses";
/** World units ahead of the nose of a plane where its pilot meets the air: what is behind it is its own. */
const AHEAD = 90;
/** Lengths of its body above the ground below which a helicopter meets its own air again. */
const LOW = 1.5;
/** World units above its roof where the stream of a rotor is still as fast as it was. */
const ROOF = 120;
/** World units per second at which a landing helicopter comes down on its springs. */
const TOUCHDOWN = -34;
/** Share of its height without its aerials, and how much higher than wide it is at most. */
const SLIMMER = 0.8;
const SLIM = 1.3;
/** The golden angle: neighbours never sway in step. */
const GOLDEN = 2.399;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Lets a vehicle or aircraft that is shown as a model feel the air: on its springs while it stands, and in the hands of its pilot while it flies. */
export class MachineAir {
    private ground?: GroundHull;
    private flight?: FlyingHull;
    private wasFlying = false;
    constructor(private readonly kit: ExposureKit, private readonly craft: Craft) { }
    /** Whether its springs are at rest and nobody sees it blow there. The quick question, before a longer pause. */
    canRest(x: number, z: number): boolean {
        return !this.wasFlying && (!this.ground || this.ground.isAtRest) && (!this.flight || this.flight.isAtRest) && senses.isStill(x, z);
    }
    step(pose: WeatherPose, isFlying: boolean): void {
        const { craft } = this, { dt, time, steady } = this.kit.elements, { x, z, mover: { dirX, dirZ } } = craft, isStill = senses.isStill(x, z);
        pose.leanX = pose.leanZ = pose.wayX = pose.wayZ = pose.lift = pose.turn = pose.duck = 0;
        if (isFlying) {
            const flight = (this.flight ??= createFlight(craft));
            if (!isStill || !flight.isAtRest) {
                flight.step(dt, time, this.feelAloft(), airField.shockAt(x, craft.y, z), craft.whirl, this.findLow(), dirX, dirZ, steady);
            }
        }
        else {
            const ground = (this.ground ??= this.createHull());
            if (this.wasFlying) {
                ground.kick(TOUCHDOWN);
            }
            if (!isStill || !ground.isAtRest) {
                const { y, whirl, profile: { top } } = craft, wash = isStill ? 0 : senses.washAt(x, z);
                // Where the stream of a rotor meets the roof it stands still and presses, how hard is felt above it.
                const down = wash > 0 ? airField.at(x, y + top + ROOF, z, flow).y : 0;
                airField.at(x, y + top * 0.5, z, flow);
                flow.y = Math.min(flow.y, down);
                ground.step(dt, time, flow, whirl, wash, dirX, dirZ, steady);
            }
            this.flight?.settle(dt);
        }
        this.wasFlying = isFlying;
        if (this.ground && !this.ground.isAtRest) {
            if (isFlying) {
                // It is off the ground: its springs come to rest.
                flow.x = flow.y = flow.z = 0;
                this.ground.step(dt, time, flow, 0, 0, dirX, dirZ, true);
            }
            this.ground.write(pose, dirX, dirZ);
        }
        if (this.flight && !this.flight.isAtRest) {
            this.flight.add(pose);
        }
    }
    /** Where its blades or its nose are. */
    private feelAloft(): Flow {
        const { x, y, z, mover: { dirX, dirZ }, profile: { drive, front, top } } = this.craft;
        const ahead = drive === Drive.Rotor || drive === Drive.None ? 0 : front + AHEAD;
        return airField.at(x + dirX * ahead, y + top, z + dirZ * ahead, flow);
    }
    private findLow(): number {
        const { x, y, z, profile: { drive, front, rear } } = this.craft;
        const height = drive === Drive.Rotor ? y - this.kit.ctx.ground.groundY(x, z) : 0;
        return height > 0 ? Math.max(0, 1 - height / ((front + rear) * LOW)) : 0;
    }
    private createHull(): GroundHull {
        const { unit, id, profile: { drive, front, rear, side, top } } = this.craft, { models } = this.kit.ctx as { models?: ModelPlaces };
        const figure = models?.find(unit), scale = (figure?.scale ?? 1) / METER, bounds = figure?.model.def.bounds;
        const length = (bounds ? bounds[3] - bounds[0] : front + rear) * scale, width = (bounds ? bounds[5] - bounds[2] : side * 2) * scale;
        const height = Math.min(width * SLIM, (bounds ? bounds[4] : top) * scale * SLIMMER);
        return new GroundHull({ length, width, height, drive, strength: Number(unit.rules?.strength) || 200, isArmed: !!unit.primaryWeapon }, id * GOLDEN);
    }
}
function createFlight({ profile: { drive, heft }, id }: Craft): FlyingHull {
    return new FlyingHull(drive === Drive.Rotor || drive === Drive.Jetpack ? HELICOPTER : drive === Drive.None ? AIRSHIP : PLANE, heft, id * GOLDEN);
}

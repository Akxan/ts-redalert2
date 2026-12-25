import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { ModelPlaces } from "../../core/ModelPlaces";
import { VfxRandom } from "../../core/VfxRandom";
import type { WeatherPose } from "../../core/WeatherPose";
import { getLimbs } from "../../hits/people/Limbs";
import type { ExposureKit } from "../ExposureKit";
import type { Traits } from "../people/Traits";
import { AirBody } from "./AirBody";
import { BeastBody } from "./BeastBody";
import { STILL, type Duty, type Feeling, type LivingBody } from "./Feeling";
import { senses } from "./Senses";
/** Those whose skirts and coats are wide enough to be held. */
const SKIRTS = new Set(["CIV1", "CIVSF", "CIVBF"]);
/** World units at which one hears a helicopter, seconds between two moments in which somebody may look for it, and how many do. */
const HEARD = 1500;
const CURIOSITY = [1.5, 8] as const;
const CURIOUS = 0.55;
const GLANCE = [1.1, 3.4] as const;
/** World units from the ground to the eyes. */
const EYES = 88;
/** Lets one person or animal feel the air as long as a model shows him: what the match has him do goes in, and what the air makes of it goes to his model. */
export class PersonAir {
    private body?: LivingBody;
    private readonly feeling: Feeling = { ...STILL };
    private readonly duty: Duty = { isFree: false, isMoving: false, isShooting: false, isProne: false, isTaken: false, hasHat: false, hasSkirt: false, isCivilian: false };
    private readonly random: VfxRandom;
    private readonly models: ModelPlaces;
    private curiosity: number;
    /** @param unit Infantry of the match, only read, @param drawn its entity in the scene */
    constructor(private readonly unit: any, private readonly drawn: any, private readonly kit: ExposureKit, private readonly traits: Traits) {
        this.models = (kit.ctx as { models?: ModelPlaces }).models!;
        this.random = VfxRandom.fromName("air" + (Number(unit.id) || 0));
        this.curiosity = this.random.range(...CURIOSITY);
        this.duty.isCivilian = !!unit.rules?.civilian;
    }
    /**
     * @param pose What his model gets to know of it
     * @param isUpright On his feet: neither lying, dug in, swimming nor in the air
     * @returns False as long as a picture shows him, and for what swims
     */
    update(pose: WeatherPose, hasHat: boolean, isUpright: boolean): boolean {
        const { unit, drawn, kit, duty, feeling } = this, figure = this.models.find(unit), body = figure && (this.body ??= drawn.airBody = this.create(figure.model));
        if (!body) {
            this.leave();
            return false;
        }
        const { x, y, z } = drawn.getPosition(), { dt } = kit.elements;
        const isStill = senses.isStill(x, z);
        if (!isStill && isUpright) {
            this.listen(body, dt, x, y, z);
        }
        if (!isStill || !body.isAsleep) {
            const { movement } = drawn;
            duty.isFree = isUpright && !unit.isFiring;
            duty.isMoving = isUpright && !!unit.isMoving;
            duty.isShooting = isUpright && !!unit.isFiring;
            duty.isProne = !isUpright;
            duty.isTaken = !!movement && (movement.clip !== undefined || !!movement.layer?.act || !!movement.layer?.isTumbling);
            duty.hasHat = hasHat;
            duty.hasSkirt = SKIRTS.has(figure.model.name);
            body.update(dt, isStill ? STILL : senses.feel(x, y, z, feeling), duty, figure.angle);
        }
        pose.leanX = pose.leanZ = pose.duck = 0;
        pose.wayX = body.wayX;
        pose.wayZ = body.wayZ;
        return true;
    }
    /** Whether the air leaves him alone. The quick question, before a longer pause. */
    canRest(x: number, z: number): boolean {
        return !this.body || this.body.isAsleep && senses.isStill(x, z);
    }
    leave(): void {
        this.body = this.drawn.airBody = undefined;
    }
    /** Undefined for what has neither arms nor four legs. */
    private create(model: LoadedModel): LivingBody | undefined {
        const { drawn, random, traits } = this, { isHuman, legs } = getLimbs(model);
        return isHuman ? new AirBody(drawn, random, traits) : legs.length === 4 ? new BeastBody(model.name, drawn, random, traits) : undefined;
    }
    /** Who has nothing else to do looks up at a helicopter that comes close. */
    private listen(body: LivingBody, dt: number, x: number, y: number, z: number): void {
        const { random } = this;
        this.curiosity -= dt;
        if (this.curiosity <= 0) {
            this.curiosity = random.range(...CURIOSITY);
            const rotor = this.unit.isMoving || this.unit.isFiring ? undefined : senses.findRotor(x, z, HEARD);
            if (rotor && random.chance(CURIOUS)) {
                body.look(rotor.x - x, rotor.z - z, rotor.y - y - EYES, random.range(...GLANCE));
            }
        }
    }
}

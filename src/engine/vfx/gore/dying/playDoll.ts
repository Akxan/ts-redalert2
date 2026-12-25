import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import { SequenceType } from "@/game/art/SequenceType";
import type { GroundModel } from "../../core/GroundModel";
import type { Doll } from "../doll/Doll";
import { measureSlope } from "../footing";
import { FLAT, TILTED } from "../tipping";
import { Gesture, Lay } from "./postures";
import { PIXEL_ASIDE } from "./screen";
import { Form, type Victim } from "./Victim";
/** Slower than this nobody makes steps, in world units per second. */
const RESTING = 12;
/** What is left of the height of a picture that shows somebody on his knees. */
const KNEELING = 0.44;
/** Pixels of somebody that are below the surface while he treads water, and the world units for each more of them. */
const CHIN = 13;
const DEEPER = 5;
/** World units that a body on the water is below its surface. */
const DRAUGHT = 14;
/** Seconds in which ashes fall together. */
const CRUMBLING = 0.6;
const LEVEL = { x: 0, y: 0 };
const slope = { x: 0, y: 0 };
/** Movements of the models for those that the scripts ask for. */
const CLIPS: Partial<Record<SequenceType, string>> = {
    [SequenceType.Walk]: "Walk", [SequenceType.Cheer]: "Cheer", [SequenceType.Crawl]: "Prone", [SequenceType.Tread]: "Tread",
};
/** Lets the 3D figure of somebody who dies do what the script has made of him. */
export function playDoll(victim: Victim, doll: Doll, ground: GroundModel): void {
    const { act: { gesture }, form, headX, headZ, isAfloat, isAirborne, contacts } = victim;
    doll.hold();
    doll.jerk(victim.shakeX * PIXEL_ASIDE);
    doll.shine(victim.glow);
    doll.rot(victim.rot, victim.taint);
    doll.showBones(victim.showsBones || form === Form.Bones, form === Form.Bones);
    if (victim.isCharred) {
        doll.char();
    }
    if (form === Form.Ash) {
        doll.char(true);
    }
    if (!doll.isFlat && (form === Form.Flat || form === Form.Ash)) {
        doll.flatten(form === Form.Ash ? CRUMBLING : undefined);
    }
    const isFlying = isAirborne && !contacts;
    if (doll.isLoose && (doll.limp || !isFlying) && victim.act.type !== SequenceType.Crawl) {
        // Nobody has to tell him how he falls and lies.
        measureSlope(ground, victim, slope);
        doll.lie(victim, slope);
        doll.submerge(isAfloat ? WATER_DROP + DRAUGHT : 0, isAfloat);
        return;
    }
    if (isFlying) {
        const { wayX, wayZ, vx, vz } = victim, isMoving = Math.hypot(vx, vz) > RESTING, x = isMoving ? vx : wayX, z = isMoving ? vz : wayZ;
        // Turns are given clockwise on the screen of the old view.
        doll.fly(victim, x, z, victim.turn * (x < z ? -1 : 1), gesture);
        return;
    }
    if (isAfloat) {
        doll.lie(victim, LEVEL);
        doll.submerge(WATER_DROP + DRAUGHT);
        return;
    }
    if (victim.isUpright && form === Form.Body) {
        stand(victim, doll);
        return;
    }
    measureSlope(ground, victim, slope);
    const head = Math.atan2(-headZ, headX);
    if (victim.act.roll !== undefined) {
        doll.rollAlong(victim, slope, head, victim.act.roll);
    }
    else if (victim.act.type === SequenceType.Crawl) {
        doll.crawl(victim, slope, head);
    }
    else if (victim.isUpright) {
        // Bones fall down where he stood.
        doll.lie(victim, slope);
    }
    else {
        doll.lie(victim, slope, head, SIDES[victim.lay]);
    }
}
/** Whether somebody lies on his belly. Curled up it may be both. */
const SIDES: Partial<Record<Lay, boolean>> = { [Lay.Back]: false, [Lay.Flung]: false, [Lay.Belly]: true, [Lay.Crawling]: true };
function stand(victim: Victim, doll: Doll): void {
    const { act: { type, frame, gesture, clip: own, share }, tilt, stretch, look } = victim;
    if (tilt > TILTED) {
        doll.topple(victim, victim.leanX, victim.leanZ, (tilt - TILTED) / (FLAT - TILTED));
        return;
    }
    if (own) {
        doll.stand(victim, victim.angle, own, share, gesture);
        return;
    }
    const isFall = type === SequenceType.Die1 || type === SequenceType.Die2, count = victim.count(type);
    if (isFall && doll.fallAs(victim, SequenceType[type], count > 1 ? frame / (count - 1) : 1)) {
        return;
    }
    const isDown = type === SequenceType.Down;
    if (look.animal && isDown) {
        doll.stand(victim, victim.angle, "Down", count > 1 ? frame / (count - 1) : 1);
        return;
    }
    const isKneeling = isDown || gesture === Gesture.Kneel;
    const crouch = isKneeling ? 1 : Math.min(1, (1 - stretch) / (1 - KNEELING));
    const clip = type === SequenceType.Walk && victim.speed < RESTING ? "Ready" : CLIPS[type] ?? "Ready";
    doll.stand(victim, victim.angle, clip, undefined, isKneeling && gesture === Gesture.Kneel ? Gesture.None : gesture, crouch);
    if (type === SequenceType.Tread) {
        doll.submerge(WATER_DROP + (victim.depth - CHIN) * DEEPER);
    }
}

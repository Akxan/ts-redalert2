import * as THREE from "three";
import { SequenceType } from "@/game/art/SequenceType";
import type { Movement } from "./movement";
import { Pose, type Posture } from "./posture";
interface Sequence {
    readonly startFrame: number;
    readonly frameCount: number;
    /** Pictures from one direction to the next, 0 = there is only one. */
    readonly facingMult: number;
}
/** The parts of a drawn soldier that are used. */
export interface DrawnSoldier {
    /** His place with everything that motion adds to it. */
    readonly poseObj?: THREE.Object3D;
    /** His picture inside of it. It stands nearer to the viewer than he does. */
    readonly mainObject?: THREE.Object3D;
    readonly objectArt?: { readonly sequences?: ReadonlyMap<SequenceType, Sequence> };
    readonly shpRenderable?: { readonly frameCount: number; setFrame(frame: number): void };
    /** What a model of him does in the next frame, instead of what the match lets him do. */
    movement?: Movement;
    computeFacingNumber(direction: number): number;
}
/** Pictures that show a pose, the first one that a soldier has is taken. */
const SEQUENCES: Record<Pose, readonly SequenceType[]> = {
    [Pose.Own]: [SequenceType.Ready],
    [Pose.Down]: [SequenceType.Down, SequenceType.Prone],
    [Pose.Lie]: [SequenceType.Prone, SequenceType.Crawl],
    [Pose.Up]: [SequenceType.Up, SequenceType.Down],
    [Pose.Crawl]: [SequenceType.Crawl, SequenceType.Prone],
    [Pose.Walk]: [SequenceType.Walk],
    [Pose.FallBack]: [SequenceType.Die1, SequenceType.Die2],
    [Pose.FallForward]: [SequenceType.Die2, SequenceType.Die1],
    [Pose.Arms]: [SequenceType.Cheer, SequenceType.Paradrop],
};
/** A fall with fewer pictures than this is only a stand-in. */
const REAL_FALL = 6;
const ORIGIN = new THREE.Vector3();
const shift = new THREE.Matrix4();
/** Takes points beside the feet of somebody to where they are drawn: his picture is moved, and it bends around his feet. */
export function getFigure(poseObj: THREE.Object3D, { mainObject }: DrawnSoldier, target: THREE.Matrix4): THREE.Matrix4 {
    const { x, y, z } = mainObject?.position ?? ORIGIN;
    poseObj.updateWorldMatrix(true, false);
    return target.copy(poseObj.matrixWorld).multiply(shift.makeTranslation(x, y, z)).premultiply(shift.makeTranslation(-x, -y, -z));
}
/**
 * Shows a posture with the pictures that the game has of a soldier, for this frame only: the match sets its own
 * picture again in the next one.
 * @param direction Degrees that he faces in the match
 */
export function showPosture(drawn: DrawnSoldier, { pose, progress, heading }: Posture, direction: number): void {
    const { objectArt, shpRenderable } = drawn;
    if (!shpRenderable || (pose === Pose.Own && heading === undefined)) {
        return;
    }
    const sequence = findSequence(objectArt?.sequences, pose);
    if (sequence) {
        const { startFrame, frameCount, facingMult } = sequence;
        const step = Math.min(frameCount - 1, Math.max(0, Math.floor(progress * frameCount)));
        const angle = (((heading ?? direction) % 360) + 360) % 360;
        const frame = startFrame + facingMult * drawn.computeFacingNumber(angle) + step;
        if (frame < shpRenderable.frameCount) {
            shpRenderable.setFrame(frame);
        }
    }
}
function findSequence(sequences: ReadonlyMap<SequenceType, Sequence> | undefined, pose: Pose): Sequence | undefined {
    const isFall = pose === Pose.FallBack || pose === Pose.FallForward;
    for (const type of SEQUENCES[pose]) {
        const sequence = sequences?.get(type);
        if (sequence && sequence.frameCount > 0 && (!isFall || sequence.frameCount >= REAL_FALL)) {
            return sequence;
        }
    }
    return isFall ? findSequence(sequences, Pose.Lie) : undefined;
}

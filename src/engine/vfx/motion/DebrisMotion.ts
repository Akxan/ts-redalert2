import type * as THREE from "three";
import { clearPose, setLean } from "./Motion";
import type { MotionStage } from "./MotionStage";
/** Radians a piece wobbles around its axis, and radians per second. */
const WOBBLE = 0.24;
const PACE = 11;
const MAX_PIECES = 48;
interface Piece {
    readonly object: any;
    pose?: THREE.Object3D;
}
/** Flying parts of vehicles that the match throws around: they wobble instead of turning like a wheel. */
export class DebrisMotion {
    private readonly pieces: Piece[] = [];
    /** @param getDrawn Finds the entity in the scene that shows a piece */
    constructor(private readonly getDrawn: (object: any) => any) { }
    /** @param object Game object, only read */
    add(object: any): void {
        if (this.pieces.length < MAX_PIECES) {
            this.pieces.push({ object });
        }
    }
    update(stage: MotionStage): void {
        const { pieces } = this;
        if (!stage.detailed) {
            this.reset();
            return;
        }
        for (let i = pieces.length - 1; i >= 0; i--) {
            const piece = pieces[i];
            const drawn = piece.object.isSpawned ? this.getDrawn(piece.object) : undefined;
            // Pieces that are pictures have frames for every side and cannot be leant.
            if (!drawn?.vxlBuilder) {
                pieces[i] = pieces[pieces.length - 1];
                pieces.pop();
                continue;
            }
            piece.pose = drawn.poseObj;
            const time = stage.time * PACE + (piece.object.id ?? 0);
            setLean(drawn.poseObj.quaternion, Math.sin(time) * WOBBLE, Math.sin(time * 0.77) * WOBBLE);
            drawn.poseObj.updateMatrix();
        }
    }
    reset(): void {
        for (const { pose } of this.pieces.splice(0)) {
            if (pose) {
                clearPose(pose);
            }
        }
    }
}

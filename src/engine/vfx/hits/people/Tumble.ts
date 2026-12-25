import type { Figure } from "@/engine/view3d/model/Figure";
import type { GroundModel } from "../../core/GroundModel";
import type { VfxRandom } from "../../core/VfxRandom";
import { Ragdoll } from "../../gore/doll/Ragdoll";
import { FRAME } from "../../gore/doll/Skeleton";
import { multiply, relate, rotate, rotateBack } from "../../gore/doll/turns";
import { Rest } from "./Act";
import type { Limbs } from "./Limbs";
/** World units per second along the ground and up: of the weakest blast that throws somebody, and how much more of the hardest one. */
const AWAY = [95, 125] as const;
const UP = [85, 95] as const;
/** Rounds in radians per second: over his head or his heels, and to a side. */
const OVER = [3.6, 5.8] as const;
const ASIDE = 3;
/** Arms and legs do not fly all the same way. */
const LIMBS = 230;
/** Nobody alive is limp: pull of his muscles per radian, see `Ragdoll.stiffen`, and seconds until it is gone. */
const TENSE = 46;
const TENSE_SECONDS = 0.9;
/** Seconds that he lies there after his fall, and after which he pulls himself together whatever still moves. */
const LYING = [0.22, 0.6] as const;
const LONGEST = 2.4;
/** World units per second at which he does not roll on much further. */
const SLOW = 90;
/** Share of a direction that points up or down from which on somebody lies on his back or on his belly, and not on a side. */
const FLAT = 0.55;
/** World units: that far he may fly, and by so much the ground may rise or fall there. */
const FLIGHT = 210;
const LEVEL = 34;
/** Somebody whom a blast has taken off his feet. He flies, falls and rolls like any heavy thing until he is master of his limbs again. */
export class Tumble {
    /** How he lies: for the way in which he gets up. */
    rest = Rest.Back;
    /** Radians to the left by which he has to turn if he gets up the way he lies, seen by himself. */
    turn = 0;
    /** He lies on his left side. */
    isOnLeft = false;
    private readonly ragdoll: Ragdoll;
    private readonly frames: Float32Array;
    private lying: number;
    /** Is there room for it where the blast would throw him? */
    static hasRoom(ground: GroundModel, { x, y, z }: Figure["place"], dx: number, dz: number): boolean {
        const thereX = x + dx * FLIGHT, thereZ = z + dz * FLIGHT;
        return Math.abs(ground.floorY(thereX, thereZ, y) - ground.floorY(x, z, y)) < LEVEL && !ground.isAwash(thereX, thereZ, y) && ground.roofY(thereX, thereZ) < y + LEVEL;
    }
    /**
     * @param seen Where his parts are, seen from his place
     * @param dx, dz Way of the blast, a unit vector
     * @param force 0 to 1
     */
    constructor(private readonly limbs: Limbs, { place, scale, turn: { x, y, z, w } }: Figure, seen: Float32Array, dx: number, dz: number, force: number, ground: GroundModel, random: VfxRandom) {
        const { skeleton, count } = limbs, frames = this.frames = skeleton.createFrames();
        setWhole(x, y, z, w);
        for (let at = 0; at < count * FRAME; at += FRAME) {
            rotate(whole, 0, seen[at], seen[at + 1], seen[at + 2], frames, at);
            multiply(whole, 0, seen, at + 3, frames, at + 3);
        }
        const ragdoll = this.ragdoll = new Ragdoll(skeleton, { frames, isMissing: new Uint8Array(count), scale, x: place.x, y: place.y, z: place.z }, ground);
        const away = (AWAY[0] + AWAY[1] * force) * random.range(0.85, 1.15), over = random.range(...OVER) * (0.8 + 0.4 * force);
        ragdoll.takeOff();
        ragdoll.push(dx * away, (UP[0] + UP[1] * force) * random.range(0.85, 1.15), dz * away);
        // The pressure takes his chest along before his feet: he goes over backwards, seen from the blast.
        ragdoll.twirl(dz * over + random.spread(0.5), random.spread(ASIDE), -dx * over + random.spread(0.5), ragdoll.middle);
        for (let i = random.int(4, 7); i > 0; i--) {
            ragdoll.kick(random.int(3, 12), random.spread(LIMBS), random.range(0, LIMBS), random.spread(LIMBS));
        }
        ragdoll.stiffen(TENSE, TENSE_SECONDS);
        this.lying = random.range(...LYING);
    }
    /** Where he is. */
    get middle(): Readonly<{ x: number; z: number }> {
        return this.ragdoll.middle;
    }
    /** @param isInHurry The match wants him somewhere else, @returns False as soon as he can get up */
    update(dt: number, isInHurry: boolean): boolean {
        const { ragdoll } = this, isMoving = ragdoll.update(dt);
        if (ragdoll.hasLanded && ragdoll.isDown && (ragdoll.haste < SLOW || isInHurry)) {
            this.lying -= isInHurry ? dt * 3 : dt;
        }
        return isMoving && this.lying > 0 && ragdoll.age < LONGEST;
    }
    /** How he holds himself, for the model. */
    read({ place, scale, turn: { x, y, z, w } }: Figure, turns: Float32Array, shift: Float32Array): void {
        const { ragdoll, frames, limbs: { count, parents, chest, head, hips, skeleton: { pivots } } } = this;
        ragdoll.write(place, scale, frames);
        setWhole(x, y, z, w);
        for (let part = 0; part < count; part++) {
            const parent = parents[part];
            relate(parent < 0 ? whole : frames, parent < 0 ? 0 : parent * FRAME + 3, frames, part * FRAME + 3, turns, part * 4);
        }
        rotateBack(whole, 0, frames[0], frames[1], frames[2], way, 0);
        for (let i = 0; i < 3; i++) {
            shift[i] = way[i] - pivots[i];
        }
        // His breast looks along x while he stands.
        rotate(frames, chest * FRAME + 3, 1, 0, 0, breast, 0);
        rotateBack(whole, 0, breast[0], breast[1], breast[2], breast, 0);
        rotateBack(whole, 0, frames[head * FRAME] - frames[hips * FRAME], 0, frames[head * FRAME + 2] - frames[hips * FRAME + 2], way, 0);
        this.rest = breast[1] > FLAT ? Rest.Back : breast[1] < -FLAT ? Rest.Belly : Rest.Aside;
        const side = this.rest === Rest.Aside ? 0 : this.rest === Rest.Belly ? 1 : -1, ahead = side ? way[0] * side : breast[0], right = side ? way[2] * side : breast[2];
        this.turn = Math.atan2(-right, ahead);
        // Seen by somebody who looks to where his breast points, his head is on the left.
        this.isOnLeft = breast[0] * way[2] - breast[2] * way[0] < 0;
    }
}
function setWhole(x: number, y: number, z: number, w: number): void {
    whole[0] = x;
    whole[1] = y;
    whole[2] = z;
    whole[3] = w;
}
const whole = new Float64Array(4), way = new Float64Array(3), breast = new Float64Array(3);

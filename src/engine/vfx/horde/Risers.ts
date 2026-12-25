import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import type { Movement } from "../hits/body/movement";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import type { WakeCall } from "../core/VfxSignals";
import type { MotionModule } from "../motion/MotionModule";
import { coverInDirt } from "../traffic/Dirt";
import { Grave } from "./Grave";
/** Ticks of the match in one second at the usual speed. */
export const TICKS_PER_SECOND = 15;
/** Seconds that somebody needs to dig himself out, and to get up from where he has died, if the match does not say how long he has to stand still. */
const RISING = 84 / TICKS_PER_SECOND, WAKING = 56 / TICKS_PER_SECOND;
/** Whoever has to go on earlier hurries: seconds for all that is left. */
const HURRY = 0.45;
/** How much earth sticks to those who come out of it, and how wet it is. */
const EARTHY = 0.85, DAMP = 0.6;
/** Shares of getting up between which he comes from where his body lay to where the match has him, and up to which he looks to where he lay. */
const LEAVING = [0.5, 1] as const, TURNED = 0.72;
const DEGREES = 180 / Math.PI;
interface Riser {
    readonly unit: any;
    readonly seconds: number;
    readonly size: number;
    /** Out of the earth, not from where he has died. */
    readonly isBuried: boolean;
    /** The one object that his model reads in every frame. */
    readonly movement: { clip: string; share: number; heading?: number; layer?: Movement["layer"] };
    /** Where his body lay, from his place in the match. */
    readonly lain?: { readonly x: number; readonly z: number };
    share: number;
    isOpen: boolean;
}
/** Everybody who is on his way out of the ground or gets up from the dead right now. */
export class Risers {
    private readonly risers = new Map<object, Riser>();
    private readonly grave: Grave;
    /** @param motion Moves him from where he lay to where he is, left out where nobody does */
    constructor(private readonly ctx: VfxContext, private readonly world: VfxWorld, private readonly motion?: Pick<MotionModule, "stand">) {
        this.grave = new Grave(ctx);
    }
    get count(): number {
        return this.risers.size;
    }
    has(unit: object): boolean {
        return this.risers.has(unit);
    }
    /** @param isBuried False if he lies on the ground already, @param size Compared to a man, @param body Where he lay and to where his head pointed */
    add(unit: any, isBuried: boolean, size = 1, body?: WakeCall["body"]): void {
        const { x, z } = unit.position.worldPosition;
        this.risers.set(unit, {
            unit, size, isBuried, share: 0, isOpen: false, seconds: findWait(unit) ?? (isBuried ? RISING : WAKING), lain: body && { x: body.x - x, z: body.z - z },
            // He lies on his back with his head behind him.
            movement: { clip: isBuried ? "Rise" : "Wake", share: 0, heading: body?.head === undefined ? undefined : body.head * DEGREES + 90 },
        });
        if (isBuried) {
            coverInDirt(unit, EARTHY, DAMP);
        }
    }
    update(dt: number): void {
        const { risers, world, grave, ctx } = this;
        grave.update(dt);
        for (const riser of risers.values()) {
            const { unit, movement, isBuried, size, lain } = riser;
            if (!unit.isSpawned || unit.isDestroyed) {
                risers.delete(unit);
                this.motion?.stand(unit, 0, 0, 0);
                continue;
            }
            riser.share += dt / (unit.isMoving ? HURRY : riser.seconds);
            if (riser.share >= 1) {
                risers.delete(unit);
                lain && this.motion?.stand(unit, 0, 0, 0);
                continue;
            }
            const drawn = world.renderableManager?.getRenderableByGameObject(unit);
            if (drawn) {
                movement.share = riser.share;
                if (riser.share > TURNED) {
                    movement.heading = undefined;
                }
                // Blows still shake him.
                movement.layer = drawn.movement?.layer;
                drawn.movement = movement;
            }
            if (lain) {
                const way = Math.min(1, Math.max(0, (riser.share - LEAVING[0]) / (LEAVING[1] - LEAVING[0]))), left = 1 - way * way * (3 - 2 * way);
                this.motion?.stand(unit, lain.x * left, lain.z * left, 0);
            }
            const { x, y, z } = unit.position.worldPosition;
            if (isBuried && world.isRevealed(x, z) && ctx.view.contains(x, y, z, 80)) {
                if (!riser.isOpen) {
                    riser.isOpen = true;
                    grave.open(x, y, z, size);
                }
                grave.stir(x, y, z, size, riser.share, dt);
            }
        }
    }
    clear(): void {
        this.risers.clear();
    }
}
/** How long the match lets somebody stand still from now on, in seconds. Nobody may be seen digging when he can walk already. */
function findWait(unit: any): number | undefined {
    const task = unit.unitOrderTrait?.getCurrentTask?.();
    return task instanceof WaitTicksTask ? Math.max(1, task["ticks"]) / TICKS_PER_SECOND : undefined;
}

import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import type { Movement } from "../hits/body/movement";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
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
interface Riser {
    readonly unit: any;
    readonly seconds: number;
    readonly size: number;
    /** Out of the earth, not from where he has died. */
    readonly isBuried: boolean;
    /** The one object that his model reads in every frame. */
    readonly movement: { clip: string; share: number; layer?: Movement["layer"] };
    share: number;
    isOpen: boolean;
}
/** Everybody who is on his way out of the ground or gets up from the dead right now. */
export class Risers {
    private readonly risers = new Map<object, Riser>();
    private readonly grave: Grave;
    constructor(private readonly ctx: VfxContext, private readonly world: VfxWorld) {
        this.grave = new Grave(ctx);
    }
    get count(): number {
        return this.risers.size;
    }
    has(unit: object): boolean {
        return this.risers.has(unit);
    }
    /** @param isBuried False if he lies on the ground already, @param size Compared to a man */
    add(unit: any, isBuried: boolean, size = 1): void {
        this.risers.set(unit, {
            unit, size, isBuried, share: 0, isOpen: false, seconds: findWait(unit) ?? (isBuried ? RISING : WAKING), movement: { clip: isBuried ? "Rise" : "Wake", share: 0 },
        });
        if (isBuried) {
            coverInDirt(unit, EARTHY, DAMP);
        }
    }
    update(dt: number): void {
        const { risers, world, grave, ctx } = this;
        grave.update(dt);
        for (const riser of risers.values()) {
            const { unit, movement, isBuried, size } = riser;
            if (!unit.isSpawned || unit.isDestroyed) {
                risers.delete(unit);
                continue;
            }
            riser.share += dt / (unit.isMoving ? HURRY : riser.seconds);
            if (riser.share >= 1) {
                risers.delete(unit);
                continue;
            }
            const drawn = world.renderableManager?.getRenderableByGameObject(unit);
            if (drawn) {
                movement.share = riser.share;
                // Blows still shake him.
                movement.layer = drawn.movement?.layer;
                drawn.movement = movement;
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

import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import type { VfxContext } from "../core/VfxContext";
import { Budget } from "./Budget";
import { isMachine, type Soldier } from "./readCasualty";
import type { Stains } from "./Stains";
const BADLY_HURT = 33;
const SECONDS = 0.25;
/** Who is badly hurt loses single drops on the way. */
export class Wounded {
    private clock = 0;
    /** For all of them together, so that enough drops are left for new wounds. */
    private drops = new Budget(12, 1.2);
    constructor(private ctx: VfxContext, private stains: Stains) { }
    /** @param soldiers The visible ones */
    update(dt: number, soldiers: readonly Soldier[]): void {
        this.drops.refill(dt);
        this.clock += dt;
        if (this.clock < SECONDS) {
            return;
        }
        this.clock = 0;
        const { ground, random } = this.ctx;
        for (const soldier of soldiers) {
            const isHurt = soldier.isSpawned && soldier.isMoving && soldier.zone === ZoneType.Ground &&
                (soldier.healthTrait?.health ?? 100) < BADLY_HURT;
            if (isHurt && random.chance(0.5) && !isMachine(soldier) && this.drops.take()) {
                const { x, y, z } = soldier.position.worldPosition;
                this.stains.drop(x, ground.floorY(x, z, y), z, random.next() * 0.4);
            }
        }
    }
}

import type { VfxContext } from "../core/VfxContext";
import type { Soldier } from "./readCasualty";
const MAX_FALLING = 8;
const PER_SECOND = 18;
/** Smoke behind a soldier whose jet pack was shot. */
export class CrashTrail {
    private falling: Soldier[] = [];
    constructor(private ctx: VfxContext) { }
    start(soldier: Soldier): void {
        if (this.falling.length < MAX_FALLING) {
            this.falling.push(soldier);
        }
    }
    update(dt: number): void {
        const { kit, particles, random } = this.ctx;
        this.falling = this.falling.filter(({ isSpawned, isCrashing }) => isSpawned && isCrashing);
        for (const { position: { worldPosition: { x, y, z } } } of this.falling) {
            if (random.chance(dt * PER_SECOND)) {
                particles.spawn(random.chance(0.3) ? kit.flame : kit.wisp, x, y + 60, z, random.spread(30), 20, random.spread(30));
            }
        }
    }
}

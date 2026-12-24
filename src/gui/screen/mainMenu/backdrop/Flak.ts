import type { Effects } from "./Effects";
import { Grit } from "./Particles";
import { LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { World } from "./World";
/** Anti-aircraft fire over the distant city: strings of light that climb into the sky and burst up there. */
export class Flak {
    private x = 0;
    private lean = 0;
    private shots = 0;
    private clock: number;
    constructor(private readonly world: World, private readonly fx: Effects) {
        this.clock = world.random.range(1, 6);
    }
    update(dt: number): void {
        this.clock -= dt;
        if (this.clock > 0) {
            return;
        }
        const { random, stage, darkness } = this.world;
        if (this.shots <= 0) {
            this.x = random.range(0.08, 0.92) * stage.width;
            this.lean = random.range(-0.5, 0.5);
            this.shots = random.int(6, 14);
            this.world.tell("flak", LaneId.City, this.x, this.shots);
        }
        this.lean += random.range(-0.02, 0.02);
        this.fx.particles.add(Grit.Flak, LaneId.City, this.x, stage.horizon - 5, Math.sin(this.lean) * 112, -Math.cos(this.lean) * 112, random.range(1, 1.5), stage.horizon);
        this.shots--;
        if (this.shots > 0) {
            this.clock = 0.1;
            return;
        }
        // By day it is only a rare sight.
        this.clock = random.range(3, 11) * (2 - darkness);
        const reach = random.range(80, 118);
        for (let i = random.int(1, 3); i > 0; i--) {
            const x = this.x + Math.sin(this.lean) * reach + random.range(-20, 20);
            const y = stage.horizon - Math.cos(this.lean) * reach + random.range(-12, 12);
            this.world.tell("flakBurst", LaneId.City, x);
            this.fx.lights.flash(LaneId.City, x, y, 16, 0.6, 0.18);
            this.fx.puffs.add(PuffKind.Fire, LaneId.City, x, y, 0, 0, 1, 3, 0.3);
            this.fx.puffs.add(PuffKind.Soot, LaneId.City, x, y, 0, -1, 2, 4.5, 2.6, 0.12);
        }
    }
}

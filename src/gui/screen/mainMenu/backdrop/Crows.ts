import { Bank, INK, SMOKE } from "./Palette";
import type { SceneSurvey } from "./SceneSurvey";
import { DISTANCES, LaneId } from "./Stage";
import type { World } from "./World";
const FLOCK = 9;
/** Wing tips above, level with and below the body. */
const WINGS = [-1, 0, 1, 0] as const;
/** Crows over the ruins. They circle in quiet moments and scatter when something big goes off. */
export class Crows {
    private readonly radius = new Float32Array(FLOCK);
    private readonly pace = new Float32Array(FLOCK);
    private readonly angle = new Float32Array(FLOCK);
    private x: number;
    private y: number;
    private count = 0;
    /** 0 circling .. 1 gone */
    private fright = 1;
    private wait: number;
    constructor(private readonly world: World) {
        const { random, stage } = world;
        for (let i = 0; i < FLOCK; i++) {
            this.radius[i] = random.range(9, 30);
            this.pace[i] = random.range(0.5, 1) * (i % 4 === 0 ? -1 : 1);
            this.angle[i] = random.range(0, Math.PI * 2);
        }
        this.x = stage.width / 2;
        this.y = stage.horizon / 2;
        this.wait = random.range(0, 14);
    }
    /** @param drama how much is going on, 0..1. @param rough rain, snow or dust in the air, 0..1 */
    update(dt: number, drama: number, rough: number): void {
        const { random, stage } = this.world;
        if (this.fright >= 1) {
            this.wait -= dt;
            if (this.wait <= 0 && rough < 0.3) {
                this.fright = 0;
                this.count = random.int(5, FLOCK);
                this.x = random.range(0.2, 0.8) * stage.width;
                this.y = random.range(0.38, 0.62) * stage.horizon;
            }
            return;
        }
        for (let i = 0; i < this.count; i++) {
            this.angle[i] += this.pace[i] * dt * (1 + this.fright * 2);
        }
        this.x += this.world.wind * 0.12 * dt;
        if (this.fright > 0 || drama > 0.85 || rough > 0.4) {
            if (this.fright === 0) {
                this.world.tell("crows", LaneId.City, this.x, this.count / FLOCK, DISTANCES[LaneId.Back]);
            }
            this.fright += dt * 0.4;
            if (this.fright >= 1) {
                this.wait = random.range(16, 40);
            }
        }
    }
    survey(out: SceneSurvey): void {
        out.crows = this.fright === 0 ? this.count / FLOCK : 0;
        out.crowColumn = this.world.toSide(this.x, LaneId.City);
    }
    draw(): void {
        const { fright, world } = this;
        if (fright >= 1) {
            return;
        }
        const { frame, time } = world;
        const spread = 1 + fright * fright * 12;
        for (let i = 0; i < this.count; i++) {
            const x = Math.round(this.x + Math.cos(this.angle[i]) * this.radius[i] * spread) - world.shift[LaneId.City];
            const y = Math.round(this.y + Math.sin(this.angle[i]) * this.radius[i] * 0.34 * spread + (i % 3) * 5 - fright * 40);
            // Glides now and then instead of flapping.
            const glide = fright === 0 && (time * 0.3 + i * 0.37) % 1 > 0.6;
            const wing = glide ? 0 : WINGS[Math.floor(time * 9 + i * 1.7) & 3];
            const color = world.darkness > 0.6 ? INK : SMOKE;
            frame.plot(x, y, color, Bank.Far);
            frame.plot(x - 1, y + (wing > 0 ? 0 : wing), color, Bank.Far);
            frame.plot(x + 1, y + (wing > 0 ? 0 : wing), color, Bank.Far);
            if (i % 2 === 0) {
                frame.plot(x - 2, y + wing, color, Bank.Far);
                frame.plot(x + 2, y + wing, color, Bank.Far);
            }
        }
    }
}

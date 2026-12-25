import type { VfxContext } from "../core/VfxContext";
import { getPoisonParticles, type PoisonParticles } from "../radiation/poisonParticles";
/** World units above the straight way at which a jet is highest, for a way of 1000. */
const ARC = 240;
/** Portions of slime of one spit, each a little later than the one before, and the seconds between two of them. */
const GOBS = 6, GAP = 0.035;
/** Drops per second that each of them leaves behind. */
const TRAIL = 22;
const FASTEST = 0.12;
interface Gob {
    readonly fromX: number;
    readonly fromY: number;
    readonly fromZ: number;
    readonly to: { x: number; y: number; z: number };
    readonly seconds: number;
    readonly high: number;
    readonly size: number;
    age: number;
}
const MOST_GOBS = 90;
/** What the spitters throw up: a jet of slime that glows, and the splash where it lands. */
export class Acid {
    private gobs: Gob[] = [];
    private readonly types: PoisonParticles;
    constructor(private readonly ctx: VfxContext) {
        this.types = getPoisonParticles(ctx);
    }
    get count(): number {
        return this.gobs.length;
    }
    /** @param seconds Until it is there */
    spit(from: Readonly<{ x: number; y: number; z: number }>, to: Readonly<{ x: number; y: number; z: number }>, seconds: number): void {
        const { random, kit } = this.ctx, far = Math.hypot(to.x - from.x, to.z - from.z), high = ARC * far / 1000;
        for (let i = 0; i < GOBS && this.gobs.length < MOST_GOBS; i++) {
            const stray = 12 + i * 5;
            this.gobs.push({
                fromX: from.x, fromY: from.y, fromZ: from.z, to: { x: to.x + random.spread(stray), y: to.y + random.spread(10), z: to.z + random.spread(stray) },
                seconds: Math.max(FASTEST, seconds), high: high * random.range(0.9, 1.1), size: i < 2 ? 1.5 : random.range(0.7, 1.2), age: -i * GAP,
            });
        }
        kit.burst(this.types.drip, this.ctx.amount(5), from.x, from.y, from.z, 90, 60);
        kit.flash(from.x, from.y, from.z, 110, "acid", 0.12, 0.6);
    }
    update(dt: number): void {
        const { ctx: { particles, random, kit }, types } = this;
        let kept = 0;
        for (const gob of this.gobs) {
            gob.age += dt;
            const share = gob.age / gob.seconds;
            if (share >= 1) {
                this.land(gob);
                continue;
            }
            this.gobs[kept++] = gob;
            if (share <= 0) {
                continue;
            }
            const { fromX, fromY, fromZ, to, high, size, seconds } = gob, x = fromX + (to.x - fromX) * share, y = fromY + (to.y - fromY) * share + 4 * high * share * (1 - share), z = fromZ + (to.z - fromZ) * share;
            const vx = (to.x - fromX) / seconds, vz = (to.z - fromZ) / seconds, vy = (to.y - fromY) / seconds + 4 * high * (1 - 2 * share) / seconds;
            // Its body is made anew with every frame: thick slime with something in it that glows.
            particles.spawn(types.slime, x, y, z, vx, vy, vz, size, -1, 0.08);
            particles.spawn(types.drop, x + random.spread(5), y + random.spread(5), z + random.spread(5), vx, vy, vz, size, -1, 0.14);
            if (random.chance(TRAIL * dt)) {
                particles.spawn(types.drip, x, y, z, vx * 0.35 + random.spread(40), vy * 0.2, vz * 0.35 + random.spread(40), 0.7);
            }
            if (size > 1.4) {
                kit.glow(x, y, z, 70, "acid", dt, 0.45);
            }
        }
        this.gobs.length = kept;
    }
    /** Hisses and splashes where it hits. */
    splash(x: number, y: number, z: number, size: number): void {
        const { kit, particles, random, signals } = this.ctx, { types } = this;
        kit.burst(types.drip, this.ctx.amount(5 * size), x, y + 4, z, 170 * size, 210);
        kit.burst(types.slime, this.ctx.amount(4 * size), x, y + 4, z, 150 * size, 160);
        for (let i = this.ctx.amount(2 * size); i > 0; i--) {
            particles.spawn(types.hiss, x + random.spread(18), y + 6, z + random.spread(18), random.spread(25), random.range(30, 70), random.spread(25), 1);
        }
        signals.corrode.emit({ x, y, z, strength: Math.min(1, 0.35 * size) });
    }
    clear(): void {
        this.gobs.length = 0;
    }
    private land({ to: { x, y, z }, size }: Gob): void {
        if (size > 1.4) {
            this.splash(x, y, z, size);
            return;
        }
        this.ctx.kit.burst(this.types.drip, this.ctx.amount(2), x, y + 3, z, 110, 140, 0.8);
    }
}

import type { VfxContext } from "../../core/VfxContext";
import { Animation, ParticleType } from "../../core/ParticlePool";
import { BatchMode, PIXEL_RISE } from "../../core/SpriteBatch";
import type { WarSprites } from "../warSprites";
import type { Direction, Horizon } from "./Horizon";
const MAX_SALVOS = 3;
const ROUNDS_PER_SECOND = 9;
/** Pixels per second on the screen, and the world units per second by which the rounds climb. */
const SPEED: readonly [number, number] = [300, 430];
const RISE: readonly [number, number] = [500, 850];
/** Height at which they come into the view. */
const HEIGHT: readonly [number, number] = [350, 800];
/** Seconds until a round has come from outside to the middle of its way across the corner. */
const APPROACH = 0.65;
interface Salvo {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rounds: number;
    clock: number;
}
/** Anti-aircraft fire at the front: strings of bright rounds that climb across a corner of the view. */
export class Tracers {
    private salvos: Salvo[] = [];
    private front: Direction = { x: 0, y: 1 };
    private round: ParticleType;
    constructor(private ctx: VfxContext, private horizon: Horizon, { round }: WarSprites) {
        const { palette } = ctx;
        this.round = new ParticleType({
            sprite: round, palettes: [palette.row("gold"), palette.row("fire")], life: [1.1, 1.6], mode: BatchMode.Glow,
            animation: Animation.Loop, fps: 0, streak: true, gravity: 420, coverage: [1, 1, 0.9, 0.5], nearer: 300, priority: 0,
        });
    }
    /** Some guns open fire. */
    open(count: number): void {
        const { random, ground, view } = this.ctx;
        const { horizon, salvos, front } = this;
        horizon.project(front);
        const edge = Math.min(view.halfWidth / Math.max(0.01, Math.abs(front.x)), view.halfHeight / Math.max(0.01, Math.abs(front.y)));
        for (let i = 0; i < count && salvos.length < MAX_SALVOS; i++) {
            const near = edge * random.range(0.75, 1);
            const aside = edge * random.spread(0.6);
            // Along the edge, and out of the view again.
            const speed = random.range(...SPEED);
            const turn = random.sign() * random.range(0.9, 1.3);
            const right = (front.x * Math.cos(turn) - front.y * Math.sin(turn)) * speed;
            const up = (front.y * Math.cos(turn) + front.x * Math.sin(turn)) * speed;
            const height = random.range(...HEIGHT);
            const rise = random.range(...RISE);
            const { x, z } = horizon.look(front.x * near - front.y * aside - right * APPROACH,
                front.y * near + front.x * aside - up * APPROACH - height / PIXEL_RISE);
            const way = horizon.toGround(right, up - rise / PIXEL_RISE);
            salvos.push({
                x, y: ground.groundY(x, z) + height, z, vx: way.x, vy: rise, vz: way.z, rounds: random.int(6, 14), clock: -random.range(0, 2.5),
            });
        }
    }
    update(dt: number): void {
        const { random, particles } = this.ctx;
        for (let i = this.salvos.length - 1; i >= 0; i--) {
            const salvo = this.salvos[i];
            salvo.clock += dt * ROUNDS_PER_SECOND;
            while (salvo.clock >= 1 && salvo.rounds > 0) {
                salvo.clock--;
                salvo.rounds--;
                // The gunner follows his target.
                salvo.vx += random.spread(60);
                salvo.vz += random.spread(60);
                particles.spawn(this.round, salvo.x, salvo.y, salvo.z, salvo.vx, salvo.vy + random.spread(50), salvo.vz);
            }
            if (salvo.rounds <= 0) {
                this.salvos.splice(i, 1);
            }
        }
    }
}

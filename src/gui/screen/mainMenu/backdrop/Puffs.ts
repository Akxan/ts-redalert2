import type { LaneId } from "./Stage";
import { MAX_PUFF_RADIUS, PUFF_LOOKS, PuffKind, type PuffArt } from "./sprites/PuffArt";
import type { World } from "./World";
/** Clouds of fire, smoke, dust and steam in a pool of fixed size. When it is full the oldest one makes room. */
export class Puffs {
    private readonly x: Float32Array;
    private readonly y: Float32Array;
    private readonly vx: Float32Array;
    private readonly vy: Float32Array;
    private readonly from: Float32Array;
    private readonly to: Float32Array;
    private readonly age: Float32Array;
    private readonly life: Float32Array;
    private readonly kind: Uint8Array;
    private readonly lane: Uint8Array;
    private readonly variant: Uint8Array;
    private next = 0;
    constructor(private readonly world: World, private readonly art: PuffArt, readonly capacity: number) {
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.vx = new Float32Array(capacity);
        this.vy = new Float32Array(capacity);
        this.from = new Float32Array(capacity);
        this.to = new Float32Array(capacity);
        this.age = new Float32Array(capacity);
        this.life = new Float32Array(capacity);
        this.kind = new Uint8Array(capacity);
        this.lane = new Uint8Array(capacity);
        this.variant = new Uint8Array(capacity);
    }
    get active(): number {
        let sum = 0;
        for (let i = 0; i < this.capacity; i++) {
            sum += this.life[i] > 0 ? 1 : 0;
        }
        return sum;
    }
    clear(): void {
        this.life.fill(0);
    }
    add(kind: PuffKind, lane: LaneId, x: number, y: number, vx: number, vy: number, from: number, to: number, life: number, delay: number = 0): void {
        const i = this.next;
        this.next = (this.next + 1) % this.capacity;
        this.x[i] = x;
        this.y[i] = y;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.from[i] = from;
        this.to[i] = Math.min(MAX_PUFF_RADIUS, to);
        // Not `-delay`: minus zero as an array index makes V8 throw its optimised code away, over and over.
        this.age[i] = 0 - delay;
        this.life[i] = life;
        this.kind[i] = kind;
        this.lane[i] = lane;
        this.variant[i] = this.world.random.int(0, 2);
    }
    update(dt: number): void {
        const { x, y, vx, vy, age, life, world } = this;
        for (let i = 0; i < this.capacity; i++) {
            if (life[i] <= 0) {
                continue;
            }
            age[i] += dt;
            if (age[i] < 0) {
                continue;
            }
            if (age[i] >= life[i]) {
                life[i] = 0;
                continue;
            }
            const factor = world.stage.lanes[this.lane[i]].factor;
            // Smoke gives way to the wind the higher and older it gets.
            vx[i] += (world.wind * factor * (0.6 + age[i] / life[i]) - vx[i]) * Math.min(1, 1.6 * dt);
            vy[i] *= 1 - 0.55 * dt;
            x[i] += vx[i] * dt;
            y[i] += vy[i] * dt;
        }
    }
    draw(lane: LaneId): void {
        const { world, x, y, from, to, age, life, kind } = this;
        const { frame, shift, stage } = world;
        const bank = stage.lanes[lane].bank;
        for (let i = 0; i < this.capacity; i++) {
            if (life[i] <= 0 || age[i] < 0 || this.lane[i] !== lane) {
                continue;
            }
            const t = age[i] / life[i];
            const look = PUFF_LOOKS[kind[i]];
            const radius = Math.max(1, Math.round(from[i] + (to[i] - from[i]) * (1 - (1 - t) * (1 - t))));
            const fire = kind[i] === PuffKind.Fire;
            const hot = t < look.glow;
            const worn = fire ? Math.max(0, (t - 0.5) * 1.9) : Math.max(0, (t - 0.3) * 1.42);
            const bitmap = this.art.get(radius, this.variant[i], worn, hot);
            const step = look.steps[Math.min(look.steps.length - 1, Math.floor(t * look.steps.length))];
            const half = bitmap.width >> 1;
            frame.draw(bitmap, Math.round(x[i]) - shift[lane] - half, Math.round(y[i]) - half, bank, false, step, hot);
        }
    }
}

import type { LaneId } from "./Stage";
import type { World } from "./World";
/** Short flashes that light the scene. Fires add their own steady light every frame. */
export class Lights {
    private readonly x: Float32Array;
    private readonly y: Float32Array;
    private readonly radius: Float32Array;
    private readonly power: Float32Array;
    private readonly fade: Float32Array;
    private readonly lane: Uint8Array;
    private readonly cold: Uint8Array;
    private steady = 0;
    constructor(private readonly world: World, readonly capacity: number) {
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.radius = new Float32Array(capacity);
        this.power = new Float32Array(capacity);
        this.fade = new Float32Array(capacity);
        this.lane = new Uint8Array(capacity);
        this.cold = new Uint8Array(capacity);
    }
    clear(): void {
        this.power.fill(0);
    }
    /** @param seconds time until the flash is gone */
    flash(lane: LaneId, x: number, y: number, radius: number, power: number, seconds: number, cold: boolean = false): void {
        let slot = 0;
        for (let i = 0; i < this.capacity; i++) {
            if (this.power[i] <= 0) {
                slot = i;
                break;
            }
            if (this.power[i] * this.radius[i] < this.power[slot] * this.radius[slot]) {
                slot = i;
            }
        }
        this.x[slot] = x;
        this.y[slot] = y;
        this.radius[slot] = radius;
        this.power[slot] = power;
        this.fade[slot] = power / seconds;
        this.lane[slot] = lane;
        this.cold[slot] = cold ? 1 : 0;
    }
    update(dt: number): void {
        for (let i = 0; i < this.capacity; i++) {
            if (this.power[i] > 0) {
                this.power[i] -= this.fade[i] * dt;
            }
        }
        this.steady = 0;
    }
    /** Light that only lasts for the frame being drawn. */
    glow(lane: LaneId, x: number, y: number, radius: number, power: number, cold: boolean = false): void {
        if (this.steady >= this.capacity) {
            return;
        }
        this.steady++;
        this.world.frame.light(x - this.world.shift[lane], y, radius, power, cold);
    }
    draw(): void {
        const { world } = this;
        for (let i = 0; i < this.capacity; i++) {
            if (this.power[i] > 0) {
                world.frame.light(this.x[i] - world.shift[this.lane[i]], this.y[i], this.radius[i], Math.min(1, this.power[i]), this.cold[i] === 1);
            }
        }
    }
}

import type { VfxContext } from "../core/VfxContext";
import type { Stains } from "./Stains";
/** The parts of a vehicle of the match that are read. */
export interface Vehicle {
    readonly isSpawned: boolean;
    readonly position: { readonly worldPosition: { readonly x: number; readonly y: number; readonly z: number } };
}
interface Trail {
    vehicle: Vehicle;
    bodyX: number;
    bodyZ: number;
    /** Distance to the body, 0 as soon as it is below the vehicle. */
    ahead: number;
    /** Place of the last print. */
    x: number;
    z: number;
    /** Distance until the tracks are clean again. */
    left: number;
    age: number;
}
const MAX_TRAILS = 10;
const LENGTH = 820;
const STEP = 78;
const HALF_WIDTH = 52;
const MAX_AGE = 12;
const REACHED = 30;
/** Red tracks behind a vehicle that ran somebody over, fading within a few lengths. */
export class CrushTrail {
    private trails: Trail[] = [];
    constructor(private ctx: VfxContext, private stains: Stains) { }
    get count(): number {
        return this.trails.length;
    }
    /** The match crushes somebody when the vehicle enters the tile, so it may still have to reach the body. */
    start(vehicle: Vehicle, { x, z }: { x: number; z: number }): void {
        if (this.trails.some((trail) => trail.vehicle === vehicle && trail.bodyX === x && trail.bodyZ === z)) {
            return;
        }
        if (this.trails.length >= MAX_TRAILS) {
            this.trails.shift();
        }
        this.trails.push({ vehicle, bodyX: x, bodyZ: z, ahead: Infinity, x, z, left: LENGTH, age: 0 });
    }
    update(dt: number): void {
        // Rain rinses the tracks of the vehicle as well.
        const wear = 1 + this.ctx.weather.rain * 2;
        let kept = 0;
        for (const trail of this.trails) {
            trail.age += dt;
            if (trail.ahead > 0) {
                this.approach(trail);
            }
            else {
                this.follow(trail, wear);
            }
            if (trail.left > 0 && trail.age < MAX_AGE && trail.vehicle.isSpawned) {
                this.trails[kept++] = trail;
            }
        }
        this.trails.length = kept;
    }
    clear(): void {
        this.trails.length = 0;
    }
    private approach(trail: Trail): void {
        const { vehicle, bodyX, bodyZ } = trail;
        const { x, z } = vehicle.position.worldPosition;
        const distance = Math.hypot(x - bodyX, z - bodyZ);
        if (distance > REACHED && distance <= trail.ahead) {
            trail.ahead = distance;
            return;
        }
        trail.ahead = 0;
        for (const older of this.trails) {
            if (older !== trail && older.vehicle === vehicle && !older.ahead) {
                older.left = 0;
            }
        }
    }
    private follow(trail: Trail, wear: number): void {
        const { x, y, z } = trail.vehicle.position.worldPosition;
        const dx = x - trail.x;
        const dz = z - trail.z;
        const distance = Math.hypot(dx, dz);
        if (distance < STEP) {
            return;
        }
        if (distance < STEP * 4) {
            const dirX = dx / distance;
            const dirZ = dz / distance;
            const strength = trail.left / LENGTH;
            for (const side of [-HALF_WIDTH, HALF_WIDTH]) {
                const mx = x - dirX * STEP * 0.5 - dirZ * side;
                const mz = z - dirZ * STEP * 0.5 + dirX * side;
                this.stains.track(mx, this.ctx.ground.floorY(mx, mz, y), mz, dirX, dirZ, strength);
            }
        }
        trail.left -= Math.max(STEP, distance) * wear;
        trail.x = x;
        trail.z = z;
    }
}

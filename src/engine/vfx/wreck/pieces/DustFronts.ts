import type { VfxContext } from "../../core/VfxContext";
import type { ParticleType } from "../../core/ParticlePool";
import { hitsWall } from "./motion";
/** Fronts at the same time for each quality tier. */
const LIMITS = [0, 0, 24, 60, 110, 160];
/** Share of the speed that is left after one second. */
const SLOWING = 0.17;
/** Slower than this a front has settled. */
const CALM_SPEED = 70;
/** Way between two clouds in world units. */
const SPACING = 66;
/** How far ahead it looks for walls. */
const AHEAD = 60;
/** Angles in which it tries to pass a wall, in radians. */
const DETOURS = [0.7, -0.7, 1.4, -1.4];
/** World units of an explosion that pushes as much air, for the speed of the dust and the size of the place. */
const BELLOWS = 0.0085;
interface Front {
    x: number;
    z: number;
    dirX: number;
    dirZ: number;
    speed: number;
    size: number;
    row: number;
    /** Way since the last cloud. */
    due: number;
}
export interface DustRing {
    x: number;
    z: number;
    /** Half the size of the place it starts from. */
    width: number;
    depth: number;
    speed: number;
    /** Number of fronts in the ring. */
    count: number;
    /** Screen pixels per pixel of a cloud. */
    size: number;
    row: number;
}
/** Dust that is pressed out from below a falling building, runs through the streets and flows around walls. */
export class DustFronts {
    private fronts: Front[] = [];
    constructor(private ctx: VfxContext, private cloud: ParticleType) { }
    get count(): number {
        return this.fronts.length;
    }
    spread({ x, z, width, depth, speed, count, size, row }: DustRing): void {
        const { random, quality, amount, air, ground } = this.ctx;
        // The falling floors press out the air of the whole house, that carries the dust and hardly comes back.
        air.blast(x, ground.groundY(x, z) + 20, z, BELLOWS * speed * Math.sqrt(width + depth), 0.4);
        const start = random.next() * Math.PI * 2;
        const wanted = Math.min(amount(count), LIMITS[quality.tier] - this.fronts.length);
        for (let i = 0; i < wanted; i++) {
            const angle = start + ((i + random.spread(0.35)) / wanted) * Math.PI * 2;
            const dirX = Math.cos(angle);
            const dirZ = Math.sin(angle);
            this.fronts.push({ x: x + dirX * width, z: z + dirZ * depth, dirX, dirZ, speed: speed * random.range(0.6, 1.1), size, row, due: 0 });
        }
    }
    update(dt: number): void {
        const { wind } = this.ctx;
        const kept = Math.pow(SLOWING, dt);
        for (const front of this.fronts) {
            this.passWalls(front);
            const step = front.speed * dt;
            front.x += front.dirX * step + wind.x * 0.4 * dt;
            front.z += front.dirZ * step + wind.z * 0.4 * dt;
            front.speed *= kept;
            front.due += step;
            for (; front.due >= SPACING * front.size; front.due -= SPACING * front.size) {
                this.puff(front);
            }
        }
        this.fronts = this.fronts.filter(({ speed }) => speed > CALM_SPEED);
    }
    clear(): void {
        this.fronts.length = 0;
    }
    /** Turns along a wall in its way, or stops in front of it. */
    private passWalls(front: Front): void {
        const { x, z, dirX, dirZ } = front;
        if (!this.isBlocked(x, z, dirX, dirZ)) {
            return;
        }
        for (const angle of DETOURS) {
            const turnedX = dirX * Math.cos(angle) - dirZ * Math.sin(angle);
            const turnedZ = dirX * Math.sin(angle) + dirZ * Math.cos(angle);
            if (!this.isBlocked(x, z, turnedX, turnedZ)) {
                front.dirX = turnedX;
                front.dirZ = turnedZ;
                front.speed *= 0.85;
                return;
            }
        }
        // It climbs up the wall instead.
        this.puff(front, front.speed * 0.8);
        front.speed = 0;
    }
    private isBlocked(x: number, z: number, dirX: number, dirZ: number): boolean {
        const { ground } = this.ctx;
        const y = ground.groundY(x, z);
        return hitsWall(ground, x + dirX * AHEAD, y + 40, z + dirZ * AHEAD) && !hitsWall(ground, x, y + 40, z);
    }
    private puff({ x, z, dirX, dirZ, speed, size, row }: Front, rise = 0): void {
        const { particles, random, ground, view } = this.ctx;
        const y = ground.groundY(x, z);
        if (view.contains(x, y, z, 60)) {
            particles.spawn(this.cloud, x + random.spread(20), y + 14 * size, z + random.spread(20), dirX * speed * 0.45, rise + random.range(15, 70), dirZ * speed * 0.45, size, row);
        }
    }
}

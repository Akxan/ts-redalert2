import type { OwnerColor } from "../art/ArtSource";
import { toWorld } from "../death/VehicleWreck";
import type { WreckTools } from "../WreckTools";
const MAX_FALLING = 16;
const MAX_PIECES = 7;
const PIECE_SECONDS = 0.22;
/** World units between two puffs of the trail, so that it has no gaps at any speed. */
const PUFF_DISTANCE = 30;
const MAX_PUFFS = 12;
/** Farther than this in one frame is a jump, not a fall. */
const MAX_STEP = 1500;
/** Match ticks are uneven steps, the speed is taken over this many seconds. */
const SPEED_SECONDS = 0.12;
/** Aircraft that is falling. It is read again in every frame. */
export interface FallingCraft {
    readonly place: Readonly<{ x: number; y: number; z: number }>;
    /** Degrees as in the match. */
    readonly direction: number;
    readonly isFalling: boolean;
    /** Over ground the player has not seen yet. */
    readonly isHidden?: boolean;
    /** Of the hull in screen pixels. */
    readonly length: number;
    /** 1 = a tank. */
    readonly size: number;
    readonly color?: OwnerColor;
}
interface Trail {
    craft: FallingCraft;
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    /** Distance that has no smoke yet. */
    way: number;
    pieceIn: number;
    pieces: number;
}
/** Fire, smoke and pieces behind aircraft that fall from the sky. */
export class CrashTrails {
    private trails = new Map<object, Trail>();
    constructor(private tools: WreckTools) { }
    get count(): number {
        return this.trails.size;
    }
    /** @param key Anything that stands for this aircraft */
    follow(key: object, craft: FallingCraft): void {
        const { ctx } = this.tools;
        const { kit } = ctx;
        const { x, y, z } = craft.place;
        if (this.trails.size >= MAX_FALLING) {
            return;
        }
        this.trails.set(key, { craft, x, y, z, vx: 0, vz: 0, way: 0, pieceIn: 0.1, pieces: 0 });
        kit.burst(kit.fireball, 2, x, y, z, 120, 60);
        kit.burst(kit.spark, ctx.amount(14), x, y, z, 520, 420);
    }
    /** Ends the trail and tells how fast it came down, in world units per second along the ground. */
    land(key: object): { vx: number; vz: number } | undefined {
        const trail = this.trails.get(key);
        this.trails.delete(key);
        return trail;
    }
    update(dt: number): void {
        for (const [key, trail] of this.trails) {
            if (trail.craft.isFalling) {
                this.fall(trail, dt);
            }
            else {
                this.trails.delete(key);
            }
        }
    }
    clear(): void {
        this.trails.clear();
    }
    private fall(trail: Trail, dt: number): void {
        const { x, y, z } = trail.craft.place;
        const dx = x - trail.x;
        const dy = y - trail.y;
        const dz = z - trail.z;
        const step = Math.hypot(dx, dy, dz);
        if (step < MAX_STEP) {
            const share = Math.min(1, dt / SPEED_SECONDS);
            trail.vx += (dx / dt - trail.vx) * share;
            trail.vz += (dz / dt - trail.vz) * share;
            trail.way = Math.min(MAX_PUFFS * PUFF_DISTANCE, trail.way + step);
            if (!trail.craft.isHidden && this.tools.ctx.view.contains(x, y, z, 80)) {
                this.burn(trail, dx, dy, dz);
                this.shed(trail, dt);
            }
        }
        trail.x = x;
        trail.y = y;
        trail.z = z;
    }
    private burn(trail: Trail, dx: number, dy: number, dz: number): void {
        const { ctx, debris } = this.tools;
        const { random, particles, kit, weather } = ctx;
        const { craft, vx, vz } = trail;
        for (; trail.way > PUFF_DISTANCE; trail.way -= PUFF_DISTANCE) {
            if (!ctx.amount(1)) {
                continue;
            }
            const share = random.next();
            const offset = toWorld([random.spread(craft.length * 0.3), random.spread(3), 0], craft.direction);
            const x = trail.x + dx * share + offset.x;
            const y = trail.y + dy * share + 10;
            const z = trail.z + dz * share + offset.z;
            particles.spawn(debris.fireTrail, x, y, z, vx * 0.12, 40, vz * 0.12);
            if (random.chance(0.55 * craft.size)) {
                particles.spawn(kit.blackSmoke, x, y + 24, z, vx * 0.06, 50, vz * 0.06, 1, -1, 0.9 * (1 - 0.3 * weather.rain));
            }
            if (random.chance(0.3 * craft.size)) {
                // Slower than the craft, so that it stays visible in front of its fire.
                particles.spawn(kit.fireball, x, y, z, vx * 0.4, dy * 6, vz * 0.4);
            }
        }
    }
    private shed(trail: Trail, dt: number): void {
        const { ctx, debris, art } = this.tools;
        const { random, kit, bodies } = ctx;
        const { craft: { color }, x, y, z, vx, vz } = trail;
        if (random.chance(9 * dt)) {
            kit.burst(kit.spark, ctx.amount(3), x, y, z, 260, 120);
        }
        trail.pieceIn -= dt;
        if (trail.pieceIn < 0 && trail.pieces < MAX_PIECES) {
            trail.pieceIn = PIECE_SECONDS * random.range(0.6, 1.6);
            trail.pieces++;
            if (ctx.amount(1)) {
                bodies.spawn(random.pick(random.chance(0.4) ? debris.burningMetal : debris.metal), x, y, z,
                    vx * 0.7 + random.spread(70), random.range(-25, 90), vz * 0.7 + random.spread(70), -1, art.getPaintRow(color));
            }
        }
    }
}

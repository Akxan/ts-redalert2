import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Budget } from "../gore/Budget";
import type { VfxContext } from "../core/VfxContext";
import { Surface } from "../core/GroundModel";
import { Demise } from "../core/Terrain";
/** World units around the middle in which the earth moves. */
const WIDE = 34;
/** What the earth throws up, by the share of the way out: first it only stirs, then a hand breaks through, at last it falls off the clothes. */
const CLODS = 26;
/** Hollows that stay in the land: some at once, then one every other second. The others only tear the grass. */
const HOLLOWS = 10, HOLLOWS_PER_SECOND = 0.5;
const HOLLOW = { radius: 33, depth: 8 };
/** The land opens, and somebody comes out. */
export class Grave {
    private readonly hollows = new Budget(HOLLOWS, HOLLOWS_PER_SECOND);
    constructor(private readonly ctx: VfxContext) { }
    update(dt: number): void {
        this.hollows.refill(dt);
    }
    /** The first crack in it. */
    open(x: number, y: number, z: number, size: number): void {
        const { ctx: { terrain, kit, signals, quality }, ctx } = this, { surface, row, floor } = this.look(x, y, z);
        if (surface === Surface.Water) {
            return;
        }
        if (surface !== Surface.Hard && surface !== Surface.Rock) {
            terrain.killTurf(x, z, 48 * size, 1, Demise.Torn);
            // Every hollow makes the land around it dearer to draw.
            if (quality.tier > EffectsQuality.Low && this.hollows.take()) {
                terrain.dig(x, z, HOLLOW.radius * size, HOLLOW.depth * size);
                terrain.cool(x, z, HOLLOW.radius * size);
            }
        }
        kit.burst(kit.chip, ctx.amount(12 * size), x, floor + 4, z, 150 * size, 340, 1, row);
        kit.burst(kit.dust, ctx.amount(2.5 * size), x, floor + 6, z, 90 * size, 60, 1, row);
        signals.clatter.emit({ x, y: floor, z, speed: 240, material: "stone", surface });
    }
    /** @param share Of the way out, 0 to 1 */
    stir(x: number, y: number, z: number, size: number, share: number, dt: number): void {
        const { ctx: { kit, random, particles } } = this, { surface, row, floor } = this.look(x, y, z);
        if (surface === Surface.Water) {
            return;
        }
        const strength = share < 0.7 ? 0.55 + 0.45 * Math.sin(share * 40) : 1 - (share - 0.7) / 0.3;
        for (let i = this.ctx.amount(CLODS * size * strength * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, out = WIDE * size * Math.sqrt(random.next()), dirX = Math.cos(angle), dirZ = Math.sin(angle), speed = random.range(30, 120);
            // Later on it falls out of the clothes and the hair.
            const high = share > 0.45 && random.chance(0.6) ? random.range(20, 90) * size * share : 3;
            particles.spawn(kit.chip, x + dirX * out, floor + high, z + dirZ * out, dirX * speed, high > 3 ? 20 : random.range(90, 260), dirZ * speed, 1, row);
        }
        // Little, and none any more when he can be seen: it would hide him.
        if (share < 0.45 && random.chance(2.5 * dt * strength)) {
            particles.spawn(kit.dust, x + random.spread(WIDE), floor + 8, z + random.spread(WIDE), random.spread(60), 25, random.spread(60), 1, row);
        }
    }
    private look(x: number, y: number, z: number) {
        const { ground, terrain, kit } = this.ctx, floor = ground.floorY(x, z, y);
        const surface = ground.isAwash(x, z, y) ? Surface.Water : terrain.snowAt(x, z) > 0.3 ? Surface.Snow : ground.surfaceAt(x, z, y);
        // Below the grass and below the snow there is earth.
        return { surface, floor, row: kit.surfaceRow(surface === Surface.Grass || surface === Surface.Snow ? Surface.Soil : surface) };
    }
}

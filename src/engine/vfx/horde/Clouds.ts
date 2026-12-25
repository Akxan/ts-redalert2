import type { VfxContext } from "../core/VfxContext";
import { CloudKind } from "../core/cloudShader";
import { ParticleType } from "../core/ParticlePool";
import { Demise } from "../core/Terrain";
import { DecalPool } from "../core/DecalPool";
import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import { defineGoreSprites, type GoreSprites } from "../gore/goreSprites";
import { getPoisonParticles } from "../radiation/poisonParticles";
const TILE = 256;
/** How much of the grass below a puddle dies at a time, how far as a share of its radius, and the seconds until more of it does. The gas hangs above it and does it no harm. */
const EATEN = { share: 0.05, reach: 0.75, seconds: 0.4 };
/** Clouds and bubbles per second and per cell of a place, and of all places together. */
const PUFFS = 2.6, BUBBLES = 5, MOST_PUFFS = 46;
/** Splashes of slime that make one puddle of a radius of one cell, and of all puddles together. */
const SPLASHES = 9, MOST_SPLASHES = 160;
/** Seconds in which a cloud thins out at the end. */
const THINNING = 2.2;
interface Spot {
    readonly rx: number;
    readonly ry: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly radius: number;
    readonly isGas: boolean;
    left: number;
    /** Seconds until more of the grass dies. */
    eats: number;
}
/** What the dead leave behind: acid on the ground, in which the grass turns to straw, and clouds of poison above it. */
export class Clouds {
    private readonly spots = new Map<string, Spot>();
    private readonly cloud: ParticleType;
    /** The slime that lies on the ground, hidden until there is some. */
    private readonly batch: SpriteBatch;
    private readonly pool: DecalPool;
    private readonly splash: GoreSprites["splatter"];
    constructor(private readonly ctx: VfxContext) {
        this.cloud = new ParticleType({
            sprite: ctx.kit.sprites.puff, palettes: [ctx.palette.row("rotten-gas")], life: [2, 3.6], gravity: -9, drag: 1.1, wind: 0.4, jitter: 38, size: 2,
            coverage: [0, 0.38, 0.34, 0.22, 0.1, 0], flags: SpriteFlag.Torn, nearer: 3, priority: 0, cloud: CloudKind.Puff,
        });
        this.batch = new SpriteBatch(MOST_SPLASHES, ctx.sprites, ctx.palette, BatchMode.Solid, -0.6, { depthWrite: false });
        this.batch.mesh.visible = false;
        this.pool = new DecalPool(this.batch, ctx.light, ctx.ground);
        this.splash = defineGoreSprites(ctx.sprites).splatter;
        ctx.root.add(this.batch.mesh);
    }
    dispose(): void {
        this.clear();
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    get count(): number {
        return this.spots.size;
    }
    /** @param tile Cell of the match, @param radius Cells, @param seconds From now on, also if something lies there already */
    add(isGas: boolean, { rx, ry }: { rx: number; ry: number }, radius: number, seconds: number): void {
        const key = `${isGas}:${rx}:${ry}`, x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE, known = this.spots.get(key);
        if (known) {
            known.left = Math.max(known.left, seconds);
            return;
        }
        this.spots.set(key, { rx, ry, x, y: this.ctx.ground.mapY(x, z), z, radius, isGas, left: seconds, eats: EATEN.seconds });
        if (!isGas) {
            this.lay(x, z, radius, seconds);
        }
    }
    /** All that jumps out at once when somebody bursts. */
    burst(x: number, y: number, z: number, radius: number): void {
        const { ctx: { particles, random, kit }, ctx } = this, types = getPoisonParticles(ctx);
        for (let i = ctx.amount(16); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, speed = random.range(90, 330) * Math.max(1, radius / 2);
            particles.spawn(this.cloud, x, y + random.range(20, 90), z, Math.cos(angle) * speed, random.range(10, 130), Math.sin(angle) * speed);
        }
        kit.burst(types.drip, ctx.amount(16), x, y + 60, z, 380, 420);
        kit.burst(types.slime, ctx.amount(14), x, y + 60, z, 330, 380);
        kit.flash(x, y + 40, z, 420, "acid", 0.3, 0.9);
        ctx.signals.corrode.emit({ x, y, z, strength: 1 });
    }
    update(dt: number): void {
        if (this.batch.mesh.visible) {
            this.pool.update(dt);
            this.batch.mesh.visible = this.pool.count > 0;
        }
        const { spots, ctx: { particles, random, ground, view, terrain }, ctx } = this;
        if (!spots.size) {
            return;
        }
        const types = getPoisonParticles(ctx);
        let area = 0;
        for (const { radius, isGas } of spots.values()) {
            area += isGas ? radius * radius * 3 : 0;
        }
        const share = Math.min(1, MOST_PUFFS / Math.max(1, area * PUFFS));
        for (const [key, spot] of spots) {
            spot.left -= dt;
            if (spot.left <= 0) {
                spots.delete(key);
                continue;
            }
            const { x, y, z, radius, isGas, left } = spot;
            spot.eats -= dt;
            if (!isGas && spot.eats <= 0) {
                spot.eats = EATEN.seconds;
                terrain.killTurf(x, z, radius * TILE * EATEN.reach, EATEN.share, Demise.Withered);
            }
            if (!view.contains(x, y, z, 120)) {
                continue;
            }
            const thin = Math.min(1, left / THINNING), count = radius * radius * 3 * dt * thin * (isGas ? PUFFS * share : BUBBLES);
            for (let i = ctx.amount(count); i > 0; i--) {
                const angle = random.next() * Math.PI * 2, out = radius * TILE * (isGas ? 0.85 : 0.55) * Math.sqrt(random.next()), px = x + Math.cos(angle) * out, pz = z + Math.sin(angle) * out, floor = ground.floorY(px, pz, y);
                if (isGas) {
                    particles.spawn(this.cloud, px, floor + random.range(12, 70), pz, random.spread(24), random.range(0, 14), random.spread(24), random.range(0.8, 1.25));
                }
                else {
                    particles.spawn(random.chance(0.22) ? types.breath : types.bubble, px, floor + 3, pz, 0, random.range(0, 16), 0, random.range(0.6, 1.1));
                }
            }
        }
    }
    clear(): void {
        this.spots.clear();
    }
    private lay(x: number, z: number, radius: number, seconds: number): void {
        const { ctx, ctx: { ground, palette, random }, pool, splash: sprite } = this, y = ground.mapY(x, z);
        this.batch.mesh.visible = true;
        for (let i = ctx.amount(SPLASHES * radius); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, out = radius * TILE * 0.5 * Math.sqrt(random.next()), px = x + Math.cos(angle) * out, pz = z + Math.sin(angle) * out;
            pool.add({
                sprite, image: random.int(0, sprite.variants - 1), palette: palette.row(random.chance(0.35) ? "acid" : "acid-slime"), x: px, y: ground.floorY(px, pz, y) + 1, z: pz,
                size: random.range(1, 2), rotation: random.next() * Math.PI * 2, flags: SpriteFlag.Ground, seconds: seconds * random.range(0.8, 1.1),
            });
        }
    }
}

import { RAZING_POWER } from "../core/GroundZeros";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { NUKE_POWER } from "./blastClass";
import type { HitBlast } from "./BlastFx";
import type { CombatTypes } from "./CombatTypes";
import type { GroundFire } from "./GroundFire";
import type { GroundMatter } from "./GroundMatter";
import { HitMaterial } from "./ImpactFx";
import { MushroomCloud } from "./MushroomCloud";
import type { Timeline } from "./Timeline";
const MAX_CLOUDS = 3;
/** Puffs of a cloud per quality level, relative to the full number. */
const DETAIL = [0.42, 0.55, 0.8, 1, 1.15];
const PUFFS_PER_CLOUD = 210;
/** Nuclear explosions with their clouds. */
export class NukeFx {
    private clouds: MushroomCloud[] = [];
    private batch: SpriteBatch;
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private groundFire: GroundFire,
        private matter: GroundMatter) {
        this.batch = new SpriteBatch(MAX_CLOUDS * PUFFS_PER_CLOUD, ctx.sprites, ctx.palette, BatchMode.Solid, 4);
        ctx.root.add(this.batch.mesh);
    }
    /** False if there are too many clouds already. */
    get hasRoom(): boolean {
        return this.clouds.length < MAX_CLOUDS;
    }
    explode({ x, y, z, power, material = HitMaterial.Ground }: HitBlast): void {
        const { ctx, types, timeline } = this;
        const { kit, random, particles, ground, bodies } = ctx;
        const scale = Math.min(1.1, Math.cbrt(power / NUKE_POWER));
        const floor = material === HitMaterial.Ground ? Math.max(ground.floorY(x, z, y), this.matter.getMapY(x, z)) : y;
        this.clouds.push(new MushroomCloud(ctx, types, x, floor, z, scale, DETAIL[ctx.quality.tier - 1], this.matter));
        for (let i = 0; i < 3; i++) {
            timeline.after(i * 0.07, () => particles.spawn(types.burst[1], x, floor + 60 * scale, z, 0, 0, 0, scale > 0.8 ? 3 : 2));
        }
        const light = (size: number, seconds: number) =>
            particles.spawn(types.glare, x, floor, z, 0, 0, 0, Math.max(1, Math.round(size * scale)), -1, seconds);
        light(6, 0.9);
        timeline.after(0.25, () => light(4, 4.5 * scale));
        timeline.after(1.6, () => kit.flash(x, floor, z, 900 * scale, "fire", 5 * scale, 0.75));
        kit.burst(kit.spark, ctx.amount(60 * scale), x, floor + 40, z, 1700 * scale, 1500 * scale);
        kit.burst(kit.ember, ctx.amount(90 * scale), x, floor + 60, z, 1100 * scale, 1500 * scale);
        kit.burst(types.comet, ctx.amount(26 * scale), x, floor + 40, z, 1300 * scale, 1900 * scale);
        particles.spawn(types.ring, x, floor + 4, z, 0, 0, 0, 3);
        for (let i = ctx.amount(40 * scale); i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            const speed = random.range(2200, 4200) * scale;
            const row = this.matter.getDustRow(x, z, ground.surfaceAt(x + Math.cos(angle) * speed * 0.2, z + Math.sin(angle) * speed * 0.2));
            particles.spawn(types.rollingDust, x, floor + 14, z, Math.cos(angle) * speed, random.range(20, 120), Math.sin(angle) * speed, 2, row, 1.6);
        }
        if (power < RAZING_POWER) {
            // Around a hole that glows `Aftermath` lights them.
            timeline.after(0.45, () => this.groundFire.ignite(x, floor, z, 560 * scale, Math.round(30 * scale)));
        }
        bodies.blast(x, floor, z, 1500 * scale, 1000 * scale);
    }
    update(dt: number): void {
        const { batch, clouds } = this;
        if (!clouds.length && !batch.count) {
            return;
        }
        for (let i = clouds.length - 1; i >= 0; i--) {
            if (!clouds[i].update(dt)) {
                clouds.splice(i, 1);
            }
        }
        batch.begin();
        for (const cloud of clouds) {
            cloud.draw(batch);
        }
        batch.end();
    }
    dispose(): void {
        this.clouds.length = 0;
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
}

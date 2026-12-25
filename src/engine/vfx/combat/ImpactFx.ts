import { viewFrame } from "../core/ViewFrame";
import type { VfxContext } from "../core/VfxContext";
import type { Budget } from "./Budget";
import type { CombatTypes } from "./CombatTypes";
import { Load } from "./ground/arrival";
import type { GroundHits } from "./ground/GroundHits";
import { isSlab } from "./ground/groundStuff";
import { isHard, type GroundMatter } from "./GroundMatter";
import type { Point } from "./Shot";
import type { Timeline } from "./Timeline";
import type { RockSpot } from "../breach/shots/RockTargets";
/** What a shot meets. `Ground` stands for whatever the surface is made of. */
export enum HitMaterial {
    Ground = 0,
    Metal = 1,
    Stone = 2,
    Wood = 3
}
const MARK_SECONDS = 45;
/** How hard a bullet hits rock, see `Strike`. */
const ROCK_FORCE = 0.15;
/** Of a man who shoots at the ground a few cells away. */
const USUAL_STEEP = 0.3;
/** World units between the bullets of one shot in the ground. */
const STRIDE = 40;
/** The hole of a bullet is as small as it really is there, and has no hard edge. */
const MARK_IN_SOLID_VIEW = { size: 0.42, coverage: 0.8 };
/** Hits of bullets and splinters: what flies off depends on what was hit. */
export class ImpactFx {
    /** The bullet that hits right now flies on. */
    private isDeflected = false;
    constructor(private ctx: VfxContext, private types: CombatTypes, private timeline: Timeline, private matter: GroundMatter,
        private marks: Budget, private ground: GroundHits) { }
    /**
     * @param dx Flight direction on the map, a unit vector. Splinters fly back towards the shooter
     * @param steep Angle to the ground in radians
     * @param size 1 = the bullet of a rifle
     */
    hit(x: number, y: number, z: number, material: HitMaterial, dx: number, dz: number, steep = USUAL_STEEP, size = 1): void {
        if (material === HitMaterial.Stone && this.ground.isShown && isSlab(this.ctx, x, y, z)) {
            this.ground.bullet(x, y, z, size, { dx, dz, steep, load: Load.Slug, calibre: 8 });
            return;
        }
        switch (material) {
            case HitMaterial.Metal:
                this.hitHard(x, y, z, dx, dz, 4, 0.35);
                break;
            case HitMaterial.Stone:
                this.hitHard(x, y, z, dx, dz, 1, 0.2);
                this.throwOff(this.ctx.kit.chip, 3, x, y, z, dx, dz, "smoke");
                this.puff(x, y, z, "smoke");
                break;
            case HitMaterial.Wood:
                this.throwOff(this.types.splinter, 3, x, y, z, dx, dz, "dust");
                this.puff(x, y, z, "sand");
                break;
            case HitMaterial.Ground:
                this.hitGround(x, z, y, dx, dz, steep, size);
                break;
        }
        this.ctx.signals.shot.emit({ x, y, z, material, isDeflected: this.isDeflected });
        this.isDeflected = false;
    }
    /** The bullets of one shot arrive one after the other. In the ground they make a row that runs away from the shooter, elsewhere they scatter. */
    hitRepeatedly({ x, y, z, material }: Point & { material: HitMaterial }, dx: number, dz: number, count: number, delay: number, steep = USUAL_STEEP, size = 1): void {
        const { random } = this.ctx;
        for (let i = 0; i < count; i++) {
            if (material === HitMaterial.Ground && this.ground.isShown) {
                const along = (i - (count - 1) / 2) * STRIDE + random.spread(12), aside = random.spread(11);
                this.timeline.after(delay + i * 0.07, () => this.hit(x + dx * along - dz * aside, y, z + dz * along + dx * aside, material, dx, dz, steep, size));
                continue;
            }
            this.timeline.after(delay + i * 0.07, () =>
                this.hit(x + random.spread(32), y + random.spread(12), z + random.spread(32), material, dx, dz));
        }
    }
    /**
     * Bullets of one shot in rock.
     * @param next Where another one of them hits
     */
    hitRock(first: RockSpot, next: () => RockSpot | undefined, dx: number, dz: number, count: number, delay: number): void {
        for (let i = 0; i < count; i++) {
            const spot = i ? next() : first;
            spot && this.timeline.after(delay + i * 0.07, () => {
                const { signals } = this.ctx, { x, y, z } = spot;
                this.hitHard(x, y, z, dx, dz, 1, 0.2);
                signals.rockShot.emit(spot);
                i || signals.strike.emit({ x, y, z, force: ROCK_FORCE, isBlocked: false, material: "stone" });
            });
        }
    }
    /** Wood and leaves of a tree. */
    hitTree(x: number, y: number, z: number, dx: number, dz: number, count: number): void {
        const { ctx, types } = this;
        this.throwOff(types.splinter, count, x, y, z, dx, dz, "dust");
        for (let i = ctx.amount(count * 1.5); i > 0; i--) {
            ctx.particles.spawn(types.leaf, x + ctx.random.spread(60), y + ctx.random.range(60, 170), z + ctx.random.spread(60),
                ctx.random.spread(180), ctx.random.range(0, 180), ctx.random.spread(180));
        }
    }
    private hitGround(x: number, z: number, height: number, dx: number, dz: number, steep: number, size: number): void {
        const { ctx, types } = this;
        const { ground, kit, random, particles } = ctx;
        const y = ground.floorY(x, z, height + 20);
        const surface = ground.surfaceAt(x, z, y);
        if (this.ground.isShown) {
            this.ground.bullet(x, y, z, size, { dx, dz, steep, load: Load.Slug, calibre: 8 });
            if (!this.matter.isFlooded(x, z, y)) {
                this.mark(x, y, z, this.matter.getSoilRow(x, z, surface));
            }
            return;
        }
        if (this.matter.isFlooded(x, z, y)) {
            const level = this.matter.getWaterY(x, z, y), row = kit.waterRow(x, z);
            particles.spawn(kit.splashCrown, x, level, z, 0, 0, 0, 1, row);
            kit.burst(kit.droplet, ctx.amount(4), x, level + 4, z, 80, 300, 1, row);
            return;
        }
        const row = this.matter.getSoilRow(x, z, surface);
        if (isHard(surface)) {
            this.hitHard(x, y + 4, z, dx, dz, 2, 0.3);
            this.throwOff(kit.chip, 2, x, y + 4, z, dx, dz, "smoke");
            this.puff(x, y + 6, z, "smoke");
        }
        else {
            particles.spawn(types.fountain[0], x, y, z, 0, 0, 0, 1, row);
            for (let i = ctx.amount(3); i > 0; i--) {
                particles.spawn(types.crumb, x, y + 6, z, random.spread(110) - dx * 60, random.range(180, 460), random.spread(110) - dz * 60, 1, row);
            }
        }
        this.mark(x, y, z, row);
    }
    private mark(x: number, y: number, z: number, row: number): void {
        const { ctx, types } = this;
        if (ctx.random.chance(0.5) && this.marks.take(MARK_SECONDS)) {
            const { mark } = types.sprites;
            ctx.decals.add({
                sprite: mark, image: ctx.random.int(0, mark.variants - 1), palette: row, x, y, z,
                seconds: ctx.random.range(0.6, 1) * MARK_SECONDS * (1 - ctx.weather.rain * 0.6), ...(viewFrame.isSolid && MARK_IN_SOLID_VIEW),
            });
        }
    }
    private hitHard(x: number, y: number, z: number, dx: number, dz: number, sparks: number, ricochet: number): void {
        const { ctx, types } = this;
        const { random, particles, kit } = ctx;
        for (let i = ctx.amount(sparks); i > 0; i--) {
            particles.spawn(kit.spark, x, y, z, random.spread(260) - dx * random.range(40, 340), random.range(60, 420),
                random.spread(260) - dz * random.range(40, 340));
        }
        if (random.chance(ricochet)) {
            const turn = Math.atan2(dz, dx) + random.spread(1.1);
            const speed = random.range(1300, 2400);
            particles.spawn(types.ricochet, x, y, z, Math.cos(turn) * speed, random.range(300, 1100), Math.sin(turn) * speed);
            this.isDeflected = true;
        }
    }
    private throwOff(type: CombatTypes["splinter"], count: number, x: number, y: number, z: number, dx: number, dz: number, row: string): void {
        const { random, particles, palette } = this.ctx;
        for (let i = this.ctx.amount(count); i > 0; i--) {
            particles.spawn(type, x, y, z, random.spread(170) - dx * random.range(30, 200), random.range(120, 430),
                random.spread(170) - dz * random.range(30, 200), 1, palette.row(row));
        }
    }
    private puff(x: number, y: number, z: number, row: string): void {
        const { random, particles, palette } = this.ctx;
        particles.spawn(this.types.gunSmoke, x, y, z, random.spread(40), random.range(20, 70), random.spread(40), 1, palette.row(row), 0.7);
    }
}

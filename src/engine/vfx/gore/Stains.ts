import { DecalPool, type DecalOptions } from "../core/DecalPool";
import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import { Fluid } from "../core/Terrain";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { Budget } from "./Budget";
import { Place } from "./deathPlan";
import { findFooting } from "./footing";
import type { GoreSprites } from "./goreSprites";
const CAPACITY = 320;
const SECONDS = 32;
/** Brightness while a mark dries, so that fresh ones stand out. */
const DRYING = [1, 0.85, 0.72, 0.62, 0.55];
const DRYING_SECONDS = 3.5;
/** A spray does not reach the ground beyond a step that is higher or deeper. */
const STEP = 60;
/** World units above the ground from which on a mark is on a bridge or on a roof. */
const RAISED = 20;
/** Blood of the smallest and the largest drop, of a splash, a piece of a track and a large mark, 1 = what a body loses. */
const DROP = 0.006;
const LARGE_DROP = 0.024;
const SPLASH = 0.04;
const TRACK = 0.022;
const PRINT = 0.3;
/** How much thick black there is in the blood of the dead who walk again, compared with the red. */
const OLD = 0.42;
/** World units: length of a splash and of a piece of a track, and between two spots of them. */
const SPLASH_LENGTH = 105;
const TRACK_LENGTH = 60;
const SPOTS = 26;
/** A spray that is still in the air. */
interface Spray {
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    /** Seconds until it is on the ground. */
    wait: number;
    isOld: boolean;
}
const MAX_SPRAYS = 24;
interface Mark {
    x: number;
    y: number;
    z: number;
    time: number;
    stage: number;
}
/** Drops and red tracks. In a layer of their own, so that they never push out the marks of others. */
export class Stains {
    private batch: SpriteBatch;
    private pool: DecalPool;
    private budget = new Budget(0, 0);
    private blood: number;
    /** Of the dead who walk again. */
    private oldBlood: number;
    private marks: Mark[] = [];
    private sprays: Spray[] = [];
    private time = 0;
    private lightVersion = 0;
    private groundVersion = 0;
    constructor(private ctx: VfxContext, private sprites: GoreSprites) {
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, -0.6, { depthWrite: false });
        this.pool = new DecalPool(this.batch, ctx.light, ctx.ground);
        this.blood = ctx.palette.row("blood");
        this.oldBlood = ctx.palette.row("old-blood");
        ctx.root.add(this.batch.mesh);
        this.applyQuality(ctx.quality);
    }
    get count(): number {
        return this.pool.count;
    }
    applyQuality(profile: QualityProfile): void {
        const limit = Math.min(CAPACITY, Math.round(profile.maxDecals * 0.6));
        this.pool.setLimit(limit);
        this.marks.length = Math.min(this.marks.length, limit);
        this.budget.resize(limit * 0.5, (limit * 0.5) / SECONDS);
    }
    /** Where a drop hit the ground. `size` 0 to 1. */
    drop(x: number, y: number, z: number, size: number, isOld = false): void {
        const { random } = this.ctx;
        x += random.spread(14);
        z += random.spread(14);
        if (this.isFlooded(x, y, z) || !this.budget.take() || this.soak(x, y, z, DROP + size * (LARGE_DROP - DROP), 0, 0, 0, isOld)) {
            return;
        }
        const { spot } = this.sprites;
        const image = Math.min(spot.variants - 1, Math.floor((size * 0.7 + random.next() * 0.3) * spot.variants));
        this.add({
            sprite: spot, image, palette: isOld ? this.oldBlood : this.blood, x, y: y + 1, z,
            flags: random.chance(0.5) ? SpriteFlag.FlipX : SpriteFlag.None,
            seconds: SECONDS * random.range(0.6, 1.2),
        });
    }
    /** What a spray in this direction leaves on the ground a moment later. */
    splatter(x: number, y: number, z: number, dirX: number, dirZ: number, wait: number, isOld = false): void {
        if (this.sprays.length < MAX_SPRAYS) {
            this.sprays.push({ x, y, z, dirX, dirZ, wait, isOld });
        }
    }
    /** Piece of a red track, about 80 world units long. `dirX, dirZ` is a unit vector, `strength` 0 to 1. */
    track(x: number, y: number, z: number, dirX: number, dirZ: number, strength: number): void {
        if (this.isFlooded(x, y, z) || this.soak(x - dirX * TRACK_LENGTH / 2, y, z - dirZ * TRACK_LENGTH / 2, TRACK * strength, dirX, dirZ, TRACK_LENGTH)) {
            return;
        }
        const { random } = this.ctx;
        const { tread } = this.sprites;
        const wear = Math.min(tread.frames - 1, Math.floor((1 - strength) * tread.frames));
        this.add({
            sprite: tread, image: random.int(0, tread.variants - 1) * tread.frames + wear, palette: this.blood, x, y: y + 1, z,
            rotation: getGroundAngle(dirX, dirZ), flags: SpriteFlag.Ground, seconds: SECONDS * random.range(0.6, 0.8),
        });
    }
    /** A large mark, for example of a vehicle that blew up with its crew. */
    print(options: Omit<DecalOptions, "palette">): void {
        const { x, y, z } = options;
        if (!this.isFlooded(x, y, z) && this.budget.take(2) && !this.soak(x, y, z, PRINT)) {
            this.add({ ...options, palette: this.blood });
        }
    }
    update(dt: number): void {
        const { ground, weather } = this.ctx;
        this.budget.refill(dt);
        this.sprays = this.sprays.filter((spray) => (spray.wait -= dt) > 0 || this.spread(spray));
        this.pool.weather.snowfall = weather.snowfall;
        this.pool.weather.snow = ground.isSnowy ? 1 : weather.snow;
        this.pool.update(dt * (1 + weather.rain * 6));
        if (ground.motion.touched.length) {
            this.marks.forEach((mark) => ground.carry(mark));
        }
        this.time += dt;
        this.dry();
        if (ground.version !== this.groundVersion) {
            this.groundVersion = ground.version;
            this.removeLost();
        }
    }
    clear(): void {
        this.marks.length = this.sprays.length = 0;
        this.pool.setLimit(0);
        this.applyQuality(this.ctx.quality);
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** @returns False, because it is not in the air any more */
    private spread({ x, y, z, dirX, dirZ, isOld }: Spray): boolean {
        const { ground, random } = this.ctx;
        const floor = ground.floorY(x, z, y);
        const { splatter } = this.sprites;
        if (Math.abs(floor - y) < STEP && !this.isFlooded(x, floor, z) && this.budget.take(2) &&
            !this.soak(x, floor, z, SPLASH, dirX, dirZ, SPLASH_LENGTH, isOld)) {
            this.add({
                sprite: splatter, image: random.int(0, splatter.variants - 1), palette: isOld ? this.oldBlood : this.blood, x, y: floor + 1, z,
                rotation: getGroundAngle(dirX, dirZ), flags: SpriteFlag.Ground, seconds: SECONDS * random.range(0.8, 1.2),
            });
        }
        return false;
    }
    /**
     * In the 3D view blood is on the ground itself, below the bodies that lie there, and it runs, dries and freezes with it.
     * Marks that lie on top are for bridges, and for the pictures of the classic view.
     * @param length World units of a mark that is thinner towards its end
     */
    private soak(x: number, y: number, z: number, amount: number, dirX = 0, dirZ = 0, length = 0, isOld = false): boolean {
        const { ground, models, random, source, terrain } = this.ctx;
        if (!models.isShown || y > ground.groundY(x, z) + RAISED) {
            return false;
        }
        for (let way = 0; way <= length && source.settings.gore.value; way += SPOTS) {
            const share = 1 - way / (length + SPOTS), stray = length ? 7 : 0;
            pourBlood(terrain, x + dirX * way + random.spread(stray), z + dirZ * way + random.spread(stray), amount * share, isOld);
        }
        return true;
    }
    private add(options: DecalOptions): void {
        if (!this.ctx.source.settings.gore.value) {
            // What was still in the air when the option was switched off comes down without a trace.
            return;
        }
        const index = this.pool.add(options);
        if (index >= 0) {
            this.marks[index] = { x: options.x, y: options.y, z: options.z, time: this.time, stage: 0 };
        }
    }
    private dry(): void {
        const { batch, marks, ctx: { light }, time } = this;
        const isRelit = light.version !== this.lightVersion;
        this.lightVersion = light.version;
        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            const stage = Math.min(DRYING.length - 1, Math.floor((time - mark.time) / DRYING_SECONDS));
            if (stage !== mark.stage || isRelit) {
                mark.stage = stage;
                batch.setTint(i, darken(light.tintAt(mark.x, mark.z), DRYING[stage]));
                batch.upload(i, 1);
            }
        }
    }
    /** A bridge that breaks takes its marks along. */
    private removeLost(): void {
        this.marks.forEach((mark, index) => {
            if (findFooting(this.ctx.ground, mark) !== Place.Ground) {
                this.pool.remove(index);
            }
        });
    }
    private isFlooded(x: number, y: number, z: number): boolean {
        const { ground } = this.ctx;
        return ground.isAwash(x, z, y) || ground.poolDepth(x, z, y) > 2;
    }
}
/** Blood on the land. That of the dead is thick and nearly black: red with something of what makes the land dark and shiny. */
export function pourBlood(terrain: VfxContext["terrain"], x: number, z: number, amount: number, isOld: boolean): void {
    terrain.spill(Fluid.Blood, x, z, isOld ? amount * (1 - OLD / 2) : amount);
    if (isOld) {
        terrain.spill(Fluid.Oil, x, z, amount * OLD);
    }
}
/** Rotation of something that lies flat and points to a direction on the map. */
function getGroundAngle(dirX: number, dirZ: number): number {
    return Math.atan2(dirX + dirZ, dirX - dirZ);
}
function darken(tint: number, brightness: number): number {
    let result = 0;
    for (let shift = 0; shift < 24; shift += 8) {
        result |= Math.round(((tint >> shift) & 255) * brightness) << shift;
    }
    return result;
}

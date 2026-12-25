import type { LightColor } from "../core/VfxKit";
import { HitParticles } from "../hits/HitParticles";
import { getDustRow, type SmallFabric } from "../wreck/death/fabric";
import type { GarrisonContext } from "./tools";
/** A window in the world, and which way it looks. */
export interface Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly nx: number;
    readonly nz: number;
    readonly width: number;
    readonly height: number;
}
/** Bursts of splinters in one frame: when a bomb hits a town there is enough to see. */
const MOST_BURSTS = 7;
/** Speed at which splinters of a window are heard. */
const CLINK = 230;
const KNOCK = 190;
/** What comes out of a window that soldiers fight in: glass, plaster, dust, blood and fire. */
export class WindowFx {
    private readonly types: HitParticles;
    private bursts = 0;
    constructor(private readonly ctx: GarrisonContext) {
        this.types = new HitParticles(ctx);
    }
    begin(): void {
        this.bursts = 0;
    }
    /** The pane breaks. @param push How far the glass flies, 0..1 */
    shatter(spot: Spot, push: number): void {
        if (!this.take(spot)) {
            return;
        }
        const { ctx: { random, particles, signals }, types: { debris: { glass } } } = this, { nx, nz, width, height } = spot;
        for (let n = this.ctx.amount(5 + 7 * push); n > 0; n--) {
            const along = random.spread(width / 2), out = random.range(25, 90 + 190 * push);
            particles.spawn(glass, spot.x + nz * along + nx * 5, spot.y + random.spread(height / 2), spot.z - nx * along + nz * 5,
                nx * out + random.spread(45), random.range(-10, 70 + 80 * push), nz * out + random.spread(45));
        }
        signals.clatter.emit({ x: spot.x, y: spot.y, z: spot.z, speed: CLINK * (0.6 + push * 0.6), material: "glass", surface: this.surfaceAt(spot) });
    }
    /** A sandbag drops on the sill, or a plank is nailed up. */
    settle(spot: Spot, isWood: boolean): void {
        const { ctx: { random, particles, kit, signals }, types } = this, { nx, nz, width, height } = spot;
        if (!this.isSeen(spot)) {
            return;
        }
        for (let n = this.ctx.amount(2); n > 0; n--) {
            const along = random.spread(width / 2);
            particles.spawn(types.wallDust[0], spot.x + nz * along + nx * 8, spot.y - height * (isWood ? -0.3 : 0.4), spot.z - nx * along + nz * 8,
                nx * random.range(10, 45), random.range(-20, 25), nz * random.range(10, 45), 1, types.getCloudRow("sand"));
        }
        if (isWood) {
            kit.burst(kit.chip, this.ctx.amount(1), spot.x + nx * 8, spot.y + height * 0.3, spot.z + nz * 8, 40, 60, 1, getDustRow(this.ctx.palette, "wood"));
        }
        signals.clatter.emit({ x: spot.x, y: spot.y, z: spot.z, speed: KNOCK * (isWood ? 1 : 0.7), material: isWood ? "wood" : "stone", surface: this.surfaceAt(spot) });
    }
    /** Something hits the frame or the wall around it. @param force 0..1 */
    crumble(spot: Spot, fabric: SmallFabric, force: number): void {
        if (!this.take(spot)) {
            return;
        }
        const { ctx: { random, particles, kit, palette }, types } = this, { nx, nz, width, height } = spot, dust = getDustRow(palette, fabric), wood = getDustRow(palette, "wood");
        for (let n = this.ctx.amount(2 + 6 * force); n > 0; n--) {
            // Mostly from the edges of the frame.
            const side = random.chance(0.5) ? 1 : -1, isUpright = random.chance(0.6), along = isUpright ? side * width / 2 : random.spread(width / 2);
            const up = isUpright ? random.spread(height / 2) : side * height / 2, out = random.range(40, 130 + 200 * force);
            particles.spawn(kit.chip, spot.x + nz * along + nx * 5, spot.y + up, spot.z - nx * along + nz * 5,
                nx * out + random.spread(60), random.range(-20, 110), nz * out + random.spread(60), 1, n % 2 ? wood : dust);
        }
        for (let n = this.ctx.amount(1 + 2 * force); n > 0; n--) {
            particles.spawn(types.wallDust[force > 0.45 ? 1 : 0], spot.x + nx * 8 + random.spread(12), spot.y + random.spread(height / 2), spot.z + nz * 8 + random.spread(12),
                nx * random.range(25, 110), random.range(-25, 35), nz * random.range(25, 110), 1, types.getCloudRow(fabric));
        }
        // Dust runs down below the sill.
        particles.spawn(types.trickle, spot.x + nx * 4 + random.spread(width / 3) * nz, spot.y - height / 2, spot.z + nz * 4 - random.spread(width / 3) * nx, nx * 8, -20, nz * 8, 1, types.getCloudRow(fabric));
    }
    /** Somebody behind the window is hit. */
    bleed(spot: Spot, force: number): void {
        const { ctx: { random, particles, kit, palette, source, signals } } = this, { nx, nz } = spot;
        if (!source.settings.gore.value || !this.isSeen(spot)) {
            return;
        }
        const row = palette.row("blood");
        for (let n = this.ctx.amount(5 + 9 * force); n > 0; n--) {
            const out = random.range(15, 70 + 120 * force);
            particles.spawn(kit.droplet, spot.x + nx * 3 + random.spread(8), spot.y + random.range(-4, 14), spot.z + nz * 3 + random.spread(8),
                nx * out + random.spread(50), random.range(-10, 90), nz * out + random.spread(50), 1, row);
        }
        signals.strike.emit({ x: spot.x, y: spot.y, z: spot.z, force, isBlocked: false, material: "flesh" });
    }
    /** The room behind the window burns. Call it once per frame. @param rate Flames per second */
    burn(spot: Spot, dt: number, rate: number): void {
        const { ctx: { random, particles, kit }, types } = this, { nx, nz, width, height } = spot, chance = rate * dt;
        if (random.chance(chance)) {
            const along = random.spread(width * 0.42);
            particles.spawn(random.chance(0.6) ? kit.flame : types.lick, spot.x + nz * along + nx * random.range(-6, 7), spot.y + random.range(-0.35, 0.35) * height, spot.z - nx * along + nz * random.range(-6, 7),
                nx * random.range(8, 40), random.range(45, 120), nz * random.range(8, 40), 1, -1, random.range(0.35, 0.8));
        }
        if (random.chance(chance * 0.34)) {
            particles.spawn(kit.blackSmoke, spot.x + nx * 12 + random.spread(width / 3) * nz, spot.y + height * 0.45, spot.z + nz * 12 - random.spread(width / 3) * nx,
                nx * random.range(15, 45), random.range(30, 70), nz * random.range(15, 45));
        }
        if (random.chance(chance * 0.12)) {
            particles.spawn(kit.ember, spot.x + nx * 10, spot.y + height * 0.3, spot.z + nz * 10, nx * 40 + random.spread(30), random.range(40, 110), nz * 40 + random.spread(30));
        }
    }
    /** Light on the wall around it. */
    light(spot: Spot, radius: number, color: LightColor, seconds: number, strength: number): void {
        this.ctx.kit.flash(spot.x + spot.nx * 26, spot.y, spot.z + spot.nz * 26, radius, color, seconds, strength);
    }
    /** Dust that comes along with whoever leaves a house that falls apart. */
    choke(x: number, y: number, z: number): void {
        const { ctx: { random, particles }, types } = this;
        particles.spawn(types.wallDust[1], x + random.spread(8), y + random.range(20, 70), z + random.spread(8), random.spread(20), random.range(5, 25), random.spread(20), 1, types.getCloudRow("concrete"));
    }
    private surfaceAt({ x, y, z }: Spot): ReturnType<GarrisonContext["ground"]["surfaceAt"]> {
        return this.ctx.ground.surfaceAt(x, z, y);
    }
    private isSeen({ x, y, z }: Spot): boolean {
        return this.ctx.view.contains(x, y, z, 60);
    }
    private take(spot: Spot): boolean {
        return this.isSeen(spot) && this.bursts++ < MOST_BURSTS;
    }
}

import { Surface } from "../../core/GroundModel";
import { ParticleType } from "../../core/ParticlePool";
import type { VfxContext } from "../../core/VfxContext";
import type { TerrainGrid } from "../TerrainGrid";
/** Earth that came down in one place until it is worth a cloud of dust, in world units. */
const DUSTY = 5;
/** Wet earth raises no dust. */
const DRY = 0.35;
/** Things that are thrown up by slides in one second. */
const PER_SECOND = 90;
const RESERVE = 24;
const POOL = 3;
/** What is seen when the walls of a crater give way: crumbs that roll down, dust, and rings where they fall into water. */
export class PitFx {
    private left = RESERVE;
    private slope = { x: 0, y: 0 };
    private earth: number;
    /** A pool is not as blue as a lake. */
    private spray: number;
    private dust: ParticleType;
    constructor(private ctx: VfxContext, private grid: TerrainGrid) {
        const { kit, palette } = ctx;
        this.earth = palette.addRamp("pitEarth", [0x1d1313, 0x2a1c18, 0x3a281e, 0x4c3526, 0x6d492e, 0x885f3c, 0xa2774d]) ?? palette.row("dust");
        this.spray = palette.row("murky");
        const cloud = palette.addRamp("pitDust", [0x2e221a, 0x433326, 0x5a4634, 0x755f48, 0x927b60]) ?? palette.row("dust");
        this.dust = new ParticleType({
            sprite: kit.sprites.wisp, palettes: [cloud], life: [0.4, 0.9], drag: 2.6, gravity: -25, wind: 0.7, jitter: 50,
            coverage: [1, 1, 0.9, 0.5], priority: 0,
        });
    }
    update(dt: number): void {
        this.left = Math.min(RESERVE, this.left + PER_SECOND * dt);
    }
    slide = (x: number, z: number, amount: number): void => {
        const { ctx, slope } = this;
        const { ground, kit, particles, random, view, weather } = ctx;
        const y = ground.groundY(x, z);
        if (this.left < 1 || !view.contains(x, y, z, 20)) {
            return;
        }
        ground.slope(x, z, slope);
        const water = this.grid.waterAt(x, z);
        if (water > POOL) {
            this.left -= 3;
            this.grid.waves.push(x, z, 24, Math.min(4, amount * 0.4));
            particles.spawn(kit.ripple, x, y + water, z, 0, 0, 0, 1, this.spray);
            kit.burst(kit.droplet, ctx.amount(2), x, y + water, z, 90, 260, 1, this.spray);
            return;
        }
        const surface = ground.surfaceAt(x, z);
        const palette = surface === Surface.Sand ? kit.surfaceRow(surface) : this.earth;
        const crumbs = ctx.amount(Math.min(3, 0.4 + amount * 0.2));
        for (let i = 0; i < crumbs; i++) {
            const pace = random.range(120, 300);
            particles.spawn(kit.chip, x + random.spread(20), y + 5, z + random.spread(20), -slope.x * pace, random.range(20, 150), -slope.y * pace, 1, palette);
        }
        this.left -= crumbs;
        if (amount > DUSTY && weather.wetness < DRY && random.chance(0.3)) {
            this.left--;
            particles.spawn(this.dust, x, y + 8, z, -slope.x * 60, random.range(20, 70), -slope.y * 60);
        }
    };
}

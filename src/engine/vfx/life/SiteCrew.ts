import type { Site, Spot } from "@/engine/view3d/things/site/Site";
import type { VfxContext } from "../core/VfxContext";
import type { GroundDust } from "./GroundDust";
import type { LifeTypes } from "./LifeTypes";
/** Shares of the construction: until then the floor is laid, and in between something is welded or bolted together. */
const LAYING = 0.26;
const WELDING = [0.14, 0.94] as const;
/** Puffs per second and cell of the edge while the floor is laid, and per second and building while the walls go up. */
const DIGGING_RATE = 2.6;
const DUST_RATE = 7;
/** Share of the sparks of a Soviet welder that fly where the Allies bolt their finished parts together. */
const BOLTING = 0.3;
const spot: Spot = { x: 0, y: 0, z: 0, nx: 0, nz: 0 };
/** What the work on a building site of the 3D view throws up: sparks, dust, splashes, and now and then a plank that falls. */
export class SiteCrew {
    constructor(private readonly ctx: VfxContext, private readonly types: LifeTypes, private readonly dust: GroundDust) { }
    /** Sparks of a torch, 1 = all of them. */
    getHeat({ plan }: Site): number {
        return plan.side === "allied" ? BOLTING : 1;
    }
    /** Looks for a place that a torch can work at. @returns Is there any at the moment? */
    findSeam(site: Site, target: { x: number; y: number; z: number }): boolean {
        const { random } = this.ctx, { share } = site;
        if (share < WELDING[0] || share > WELDING[1] || !site.findSeam(random.next(), random.next(), spot)) {
            return false;
        }
        target.x = spot.x + spot.nx * 4;
        target.y = spot.y;
        target.z = spot.z + spot.nz * 4;
        return true;
    }
    /** Dust, mud, snow or water, wherever the work goes on. */
    update(site: Site, dt: number): void {
        const { ctx, types, dust } = this, { random, particles } = ctx, { share, plan: { box } } = site;
        const cells = (box.x1 - box.x0 + box.z1 - box.z0) / 128;
        if (share < LAYING) {
            for (let i = ctx.amount(cells * DIGGING_RATE * dt); i > 0; i--) {
                site.findFoot(random.next(), spot);
                const out = random.range(20, 100), along = random.spread(50);
                dust.puff(spot.x, spot.z, spot.nx * out + spot.nz * along, random.range(10, 50), spot.nz * out + spot.nx * along);
            }
        }
        else if (!site.plan.isAfloat && site.findSeam(random.next(), random.next(), spot)) {
            for (let i = ctx.amount(DUST_RATE * dt); i > 0; i--) {
                particles.spawn(types.haze, spot.x, spot.y, spot.z, spot.nx * 40, random.range(-20, 10), spot.nz * 40);
            }
        }
        for (const part of site.landings.splice(0)) {
            this.land(site, part);
        }
    }
    /** Something heavy was set down, or taken off. */
    private land(site: Site, part: number): void {
        const { ctx, types } = this, { random, particles } = ctx, radius = site.findLanding(part, spot), { x, y, z } = spot, count = ctx.amount(12);
        for (let i = 0; i < count; i++) {
            const angle = (i + random.next()) / count * Math.PI * 2, dx = Math.cos(angle), dz = Math.sin(angle), out = random.range(50, 130);
            particles.spawn(types.haze, x + dx * radius, y + 4, z + dz * radius, dx * out, random.range(0, 25), dz * out);
            if (this.getHeat(site) === 1 && random.chance(0.7)) {
                particles.spawn(types.weldSpark, x + dx * radius, y + 6, z + dz * radius, dx * 120, random.range(40, 200), dz * 120);
            }
        }
    }
    /** What is carried off falls down now and then. */
    dropCrate(site: Site): void {
        const { bodies, random } = this.ctx;
        if (this.ctx.amount(1) && site.findSeam(random.next(), random.next(), spot)) {
            const out = random.range(35, 110), along = random.spread(35);
            bodies.spawn(random.chance(0.45) ? this.types.crate : this.types.plank, spot.x + spot.nx * 8, spot.y, spot.z + spot.nz * 8,
                spot.nx * out + spot.nz * along, random.range(35, 140), spot.nz * out + spot.nx * along);
        }
    }
    /** Dust runs out from below the walls. @param strength 1 = of a new house */
    settle(site: Site, strength: number): void {
        const { random } = this.ctx, { plan: { box } } = site, count = this.ctx.amount((box.x1 - box.x0 + box.z1 - box.z0) / 34 * strength);
        for (let i = 0; i < count; i++) {
            site.findFoot((i + random.next()) / count, spot);
            const out = random.range(60, 220), along = random.spread(40);
            this.dust.puff(spot.x, spot.z, spot.nx * out + spot.nz * along, random.range(5, 40), spot.nz * out + spot.nx * along);
        }
    }
    /** The place is empty again. */
    clear(site: Site): void {
        const { random } = this.ctx, { figure: { place }, plan: { box } } = site;
        this.settle(site, 0.8);
        for (let i = this.ctx.amount((box.x1 - box.x0) * (box.z1 - box.z0) / 26000); i > 0; i--) {
            this.dust.puff(place.x + random.range(box.x0, box.x1), place.z + random.range(box.z0, box.z1), random.spread(90), random.range(30, 110), random.spread(90));
        }
    }
    /** It is finished: something shines, and the machines let off steam. */
    polish(site: Site): void {
        const { ctx, types } = this, { random, particles } = ctx, { figure: { place }, plan: { box } } = site;
        particles.spawn(types.glint, place.x + (box.x0 + box.x1) / 2, place.y + box.y1, place.z + (box.z0 + box.z1) / 2, 0, 0, 0, 2);
        for (let i = ctx.amount(site.plan.isSmall ? 2 : 5); i > 0; i--) {
            site.findFoot(random.next(), spot);
            particles.spawn(types.steamJet, spot.x - spot.nx * 40, place.y + 30, spot.z - spot.nz * 40, spot.nx * 60, random.range(60, 130), spot.nz * 60);
        }
    }
}

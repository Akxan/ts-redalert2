import * as THREE from "three";
import type { BodyType } from "../../core/BodyPool";
import type { PlacedModel } from "../../core/ModelPlaces";
import { ParticleType } from "../../core/ParticlePool";
import { defineHitSprites } from "../../hits/hitSprites";
import { locatePixel, type Footprint } from "../art/footprint";
import { getDustRow, getFabricTypes } from "../death/fabric";
import { toWorld } from "../death/VehicleWreck";
import type { Fabric } from "../sprites/rubbleSprites";
import type { WreckTools } from "../WreckTools";
/** Percent of health from which on a vehicle smokes. */
const SMOKING_HEALTH = 50;
/** World units a leaking vehicle drives from one drop of oil to the next, at the end. */
const DROP_DISTANCE = 230;
const DROP_SECONDS = 40;
const spot = new THREE.Vector3();
export interface DamagedVehicle {
    x: number;
    y: number;
    z: number;
    /** Degrees as in the match. */
    direction: number;
    /** Of the hull in screen pixels. */
    length: number;
    height: number;
    /** World units per second along the ground. */
    vx: number;
    vz: number;
    /** Close to its end. */
    isCritical: boolean;
    /** Percent. */
    health: number;
    /** What shows it in the 3D view: that knows where its engine is. */
    model?: PlacedModel;
}
export interface DamagedBuilding {
    footprint: Footprint;
    /** Places that burn, in screen pixels from the north corner of the footprint. */
    places: readonly (readonly [number, number])[];
    fabric: Fabric;
    /** Close to its end. */
    isCritical: boolean;
    /** Cables and switchgear inside. */
    isPowered: boolean;
}
/** Smoke, sparks and leaks of everything that is damaged and still stands or drives. */
export class DamageFx {
    private greySmoke: ParticleType;
    private blackSmoke: ParticleType;
    constructor(private tools: WreckTools) {
        const { sprites, palette } = tools.ctx;
        const { smoke: clouds } = defineHitSprites(sprites);
        const smoke = { drag: 1.6, wind: 0.8, jitter: 50, priority: 0 as const };
        this.greySmoke = new ParticleType({ ...smoke, sprite: clouds[1], palettes: [palette.row("smoke")], life: [0.8, 1.6], gravity: -70 });
        this.blackSmoke = new ParticleType({ ...smoke, sprite: clouds[2], palettes: [palette.row("oil")], life: [1.1, 2.2], gravity: -90 });
    }
    /** Call it once per frame. */
    smokeVehicle(vehicle: DamagedVehicle, dt: number): void {
        const { ctx } = this.tools;
        const { kit, random, particles, weather } = ctx;
        const { isCritical, vx, vz } = vehicle;
        // 0 at half of its health, 1 at the end.
        const worse = 1 - Math.min(1, vehicle.health / SMOKING_HEALTH);
        const wet = Math.max(weather.rain, weather.snowfall * 0.5);
        const smoke = ctx.amount((2.5 + 5 * worse) * (1 - 0.45 * wet) * dt);
        const flames = isCritical ? ctx.amount(9 * worse * worse * (1 - 0.7 * wet) * dt) : 0;
        const steam = isCritical ? ctx.amount(3.5 * wet * dt) : 0;
        if (smoke || flames || steam) {
            const { x, y, z } = this.findEngine(vehicle);
            for (let n = smoke; n > 0; n--) {
                particles.spawn(isCritical ? this.blackSmoke : this.greySmoke, x + random.spread(12), y + (isCritical ? 40 : 20), z + random.spread(12),
                    random.spread(16), random.range(130, 170) + 110 * worse, random.spread(16));
            }
            for (let n = flames; n > 0; n--) {
                particles.spawn(kit.flame, x + random.spread(26), y, z + random.spread(26), vx, 20, vz, 1, -1, 0.55);
            }
            for (let n = steam; n > 0; n--) {
                particles.spawn(kit.steam, x + random.spread(26), y + 10, z + random.spread(26), 0, 80, 0);
            }
        }
        if (isCritical && random.chance(0.9 * dt)) {
            // A short circuit or burning fuel that drips.
            const { x, y, z } = this.findEngine(vehicle);
            kit.burst(random.chance(0.6) ? kit.spark : kit.ember, ctx.amount(7), x, y + 8, z, 330, 420);
        }
        if (random.chance((Math.hypot(vx, vz) * worse * dt) / DROP_DISTANCE)) {
            this.dropOil(vehicle);
        }
    }
    /** Call it once per frame. The game shows the fires, this is what rises and falls from them. */
    smokeBuilding(building: DamagedBuilding, dt: number): void {
        const { ctx } = this.tools;
        const { kit, random, particles, weather } = ctx;
        const { isCritical, isPowered, places, footprint } = building;
        const wet = Math.max(weather.rain, weather.snowfall * 0.5);
        for (const [right, down] of places) {
            const smoke = ctx.amount((isCritical ? 5 : 3) * (1 - 0.4 * wet) * dt);
            const embers = ctx.amount((isCritical ? 3.4 : 1.2) * (1 - 0.8 * wet) * dt);
            const steam = ctx.amount(2.4 * wet * dt);
            if (!smoke && !embers && !steam) {
                continue;
            }
            const { x, y, z } = locatePixel(footprint, right, down);
            for (let n = smoke; n > 0; n--) {
                particles.spawn(isCritical ? this.blackSmoke : this.greySmoke, x + random.spread(18), y + 110, z + random.spread(18),
                    random.spread(14), random.range(230, 320), random.spread(14));
            }
            for (let n = embers; n > 0; n--) {
                particles.spawn(kit.ember, x + random.spread(30), y + 60, z + random.spread(30), random.spread(60), random.range(120, 300), random.spread(60));
            }
            for (let n = steam; n > 0; n--) {
                particles.spawn(kit.steam, x + random.spread(30), y + 40, z + random.spread(30), 0, 90, 0);
            }
        }
        if (isCritical && places.length && random.chance(0.5 * dt)) {
            const { x, y, z } = this.pickPlace(building);
            if (isPowered && random.chance(0.55)) {
                kit.burst(kit.spark, ctx.amount(9), x, y + 30, z, 380, 460, 1, ctx.palette.row("electric"));
                kit.flash(x, y + 20, z, 170, "electric", 0.1, 0.7);
            }
            else {
                kit.burst(kit.chip, ctx.amount(5), x, y + 20, z, 160, 160, 1, getDustRow(ctx.palette, building.fabric));
            }
        }
    }
    /** A hard hit tears plates off. `count` 2 is usual. */
    shedVehicle(vehicle: DamagedVehicle, row: number, count: number): void {
        const { ctx, debris } = this.tools;
        const { random, kit } = ctx;
        const { x, z, y } = vehicle;
        const height = y + vehicle.height * 6;
        for (let n = ctx.amount(count); n > 0; n--) {
            this.throwPiece(random.pick(debris.metal), x, height, z, 175, 370, row);
        }
        kit.burst(kit.spark, ctx.amount(8), x, height, z, 420, 520);
    }
    /** A hard hit breaks pieces out of the walls. */
    shedBuilding(building: DamagedBuilding): void {
        const { ctx, debris } = this.tools;
        const { random, particles } = ctx;
        if (!building.places.length) {
            return;
        }
        for (let n = ctx.amount(building.isCritical ? 9 : 6); n > 0; n--) {
            const { x, y, z } = this.pickPlace(building);
            this.throwPiece(random.pick(getFabricTypes(debris, building.fabric)), x, y + 30, z, 150, 210);
            particles.spawn(debris.glass, x, y + 40, z, random.spread(300), random.range(80, 380), random.spread(300));
        }
        const { x, y, z } = this.pickPlace(building);
        debris.puff(x, y + 20, z, 34);
    }
    private throwPiece(type: BodyType, x: number, y: number, z: number, reach: number, rise: number, row: number = -1): void {
        const { random, bodies } = this.tools.ctx;
        bodies.spawn(type, x + random.spread(40), y, z + random.spread(40), random.spread(reach), rise * random.range(0.4, 1), random.spread(reach), -1, row);
    }
    /** Top of the engine at the back of the hull. */
    private findEngine({ x, y, z, direction, length, height, model }: DamagedVehicle): { x: number; y: number; z: number } {
        const engine = model?.locate("smoke", spot) ?? model?.locate("fire", spot);
        if (engine) {
            return engine;
        }
        const offset = toWorld([-0.26 * length, this.tools.ctx.random.spread(3), 0.75 * height], direction);
        return { x: x + offset.x, y: y + offset.y, z: z + offset.z };
    }
    private dropOil({ x, y, z, direction, length }: DamagedVehicle): void {
        const { ctx, parts } = this.tools;
        const { ground, decals, random, palette, weather } = ctx;
        const floor = ground.floorY(x, z, y + 20);
        // Marks do not show on the deck of a high bridge, and a flying one is too high for drops.
        if (!ctx.amount(1) || y - floor > 12 || floor !== ground.groundY(x, z) || ground.isWater(x, z)) {
            return;
        }
        const offset = toWorld([random.range(-0.4, -0.1) * length, random.spread(5), 0], direction);
        decals.add({
            sprite: parts.drop, image: random.int(0, parts.drop.variants - 1), palette: palette.row("master"),
            x: x + offset.x, y: floor, z: z + offset.z, seconds: DROP_SECONDS * (1 - 0.7 * weather.wetness),
        });
    }
    private pickPlace({ footprint, places }: DamagedBuilding): { x: number; y: number; z: number } {
        const [right, down] = this.tools.ctx.random.pick(places);
        return locatePixel(footprint, right, down);
    }
}

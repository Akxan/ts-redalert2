import { Fanning } from "../air/Fanning";
import { approachLight, FIRE_SHINE, waver } from "../core/fireLight";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { Budget } from "./Budget";
import type { CombatTypes } from "./CombatTypes";
import { SPLASH_DEPTH } from "./GroundMatter";
interface Spot {
    x: number;
    y: number;
    z: number;
    /** Seconds it would still burn on a dry day. */
    fuel: number;
    size: number;
    /** How often the fire may jump on from here. */
    jumps: number;
    clock: number;
    fan: Fanning;
    /** One of the few that light up what is around them. */
    isLit: boolean;
    /** 1 = a lamp. */
    light: number;
    seed: number;
}
/** Seconds that burning fuel lasts on a surface, grass burns on by itself. */
const FUEL: Record<Surface, number> = {
    [Surface.Grass]: 6, [Surface.Soil]: 4, [Surface.Hard]: 3, [Surface.Rock]: 3, [Surface.Sand]: 3, [Surface.Snow]: 1.6, [Surface.Water]: 0,
};
const SPOTS_PER_TIER = [6, 14, 28, 44, 64];
/** One in so many gives light, and only so many at once. */
const DARK_ONES = 5;
const MAX_LIT = 6;
const JUMP_DISTANCE = 62;
/** Compared to a burning tank. */
const SPOT_SIZE = 0.3;
/** Flames on the ground: they eat along dry grass with the wind, rain and water put them out. */
export class GroundFire {
    private spots: Spot[] = [];
    private time = 0;
    constructor(private ctx: VfxContext, private types: CombatTypes, private lights: Budget) { }
    get count(): number {
        return this.spots.length;
    }
    /** Sets a round area on fire. @param inner Up to here nothing burns */
    ignite(x: number, y: number, z: number, radius: number, count: number, inner = 0): void {
        const { random } = this.ctx;
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            const away = i || inner ? Math.sqrt(inner * inner + (radius * radius - inner * inner) * random.next()) : 0;
            this.light(x + Math.cos(angle) * away, y, z + Math.sin(angle) * away, random.range(0.6, 1.1), 2);
        }
    }
    update(dt: number): void {
        const { ctx, spots } = this;
        const { ground, random, particles, kit, weather, terrain, view } = ctx;
        this.time += dt;
        const drying = 1 + weather.rain * 4 + weather.snowfall * 0.6 + weather.wetness * 0.8;
        for (let i = spots.length - 1; i >= 0; i--) {
            const spot = spots[i];
            const drowned = terrain.waterAt(spot.x, spot.z) > SPLASH_DEPTH;
            spot.fuel -= dt * drying;
            if (spot.fuel <= 0 || drowned) {
                spots.splice(i, 1);
                this.putOut(spot, drowned || weather.rain > 0.15);
                continue;
            }
            const { fan } = spot;
            if (!fan.update(dt, spot.x, spot.y, spot.z, SPOT_SIZE * spot.size * Math.min(1, spot.fuel), random)) {
                spots.splice(i, 1);
                this.putOut(spot, false);
                continue;
            }
            if (fan.isCatching) {
                kit.burst(kit.ember, ctx.amount(3), spot.x, spot.y + 14, spot.z, 90, 160);
            }
            if (spot.isLit && view.contains(spot.x, spot.y, spot.z, 90)) {
                spot.light = approachLight(spot.light, FIRE_SHINE * Math.min(1, spot.fuel) * Math.min(1, fan.flames), dt);
                kit.glow(spot.x, spot.y, spot.z, 150, "fire", dt, spot.light * waver(this.time, spot.seed));
            }
            // Torn off flames are gone for a moment, a storm fans them.
            spot.clock -= dt * fan.flames;
            if (spot.clock > 0) {
                continue;
            }
            spot.clock = random.range(0.16, 0.3);
            // The next shell can dig a crater below it.
            spot.y = ground.floorY(spot.x, spot.z, spot.y);
            const small = spot.fuel < 1.4 || spot.size < 0.75 || fan.flames < 0.7;
            particles.spawn(small ? this.types.flicker : kit.flame, spot.x + random.spread(16), spot.y, spot.z + random.spread(16));
            if (ctx.amount(0.22)) {
                particles.spawn(weather.rain > 0.15 ? kit.steam : kit.blackSmoke, spot.x, spot.y + 60, spot.z,
                    random.spread(30), random.range(70, 140), random.spread(30));
            }
            if (ctx.amount(0.3 + 0.6 * fan.roar)) {
                particles.spawn(kit.ember, spot.x + random.spread(20), spot.y + 30, spot.z + random.spread(20),
                    random.spread(60), random.range(60, 200), random.spread(60));
            }
            this.spread(spot);
        }
    }
    clear(): void {
        this.spots.length = 0;
    }
    private spread(spot: Spot): void {
        const { random, wind, weather, ground, signals } = this.ctx;
        if (spot.jumps <= 0 || weather.wetness > 0.25 || weather.snow > 0.2 || !random.chance(0.05) ||
            ground.surfaceAt(spot.x, spot.z, spot.y) !== Surface.Grass) {
            return;
        }
        spot.jumps--;
        const angle = random.next() * Math.PI * 2;
        // Below a rotor it runs away to all sides.
        const { windX, windZ } = viewFrame.isSolid ? spot.fan : { windX: wind.x, windZ: wind.z };
        const drift = Math.min(1.4, Math.hypot(windX, windZ) / 120);
        const direction = Math.atan2(windZ, windX);
        const next = this.light(spot.x + (Math.cos(angle) + Math.cos(direction) * drift) * JUMP_DISTANCE, spot.y,
            spot.z + (Math.sin(angle) + Math.sin(direction) * drift) * JUMP_DISTANCE, spot.size * 0.8, spot.jumps);
        if (next) {
            // The blast has announced the first flames, but not these.
            signals.fire.emit({ x: next.x, y: next.y, z: next.z, seconds: next.fuel, size: SPOT_SIZE * next.size });
        }
    }
    private light(x: number, height: number, z: number, size: number, jumps: number): Spot | undefined {
        const { ctx, spots } = this;
        const { ground, terrain, weather } = ctx;
        const y = ground.floorY(x, z, height);
        const surface = ground.hasRoof(x, z) ? Surface.Hard : ground.surfaceAt(x, z, y);
        const fuel = FUEL[surface] * size * (terrain.snowAt(x, z) > 0.3 ? 0.35 : 1);
        const spot: Spot = { x, y, z, fuel, size, jumps, clock: ctx.random.range(0, 0.2), fan: new Fanning(), isLit: false, light: 0, seed: ctx.random.next() * 9 };
        if (!fuel || terrain.waterAt(x, z) > SPLASH_DEPTH) {
            this.putOut(spot, true);
            return undefined;
        }
        if (spots.length >= SPOTS_PER_TIER[ctx.quality.tier - 1]) {
            return undefined;
        }
        const lit = spots.reduce((count, { isLit }) => count + (isLit ? 1 : 0), 0);
        spot.isLit = lit < Math.min(MAX_LIT, this.lights.limit, 1 + Math.floor(spots.length / DARK_ONES));
        spots.push(spot);
        terrain.scorch(x, z, 52 * size, 0.5 * (1 - weather.wetness * 0.5));
        return spot;
    }
    private putOut(spot: Spot, hissing: boolean): void {
        const { random, particles, kit } = this.ctx;
        for (let i = this.ctx.amount(hissing ? 3 : 1); i > 0; i--) {
            particles.spawn(hissing ? kit.steam : this.types.gunSmoke, spot.x + random.spread(20), spot.y + 8, spot.z + random.spread(20),
                random.spread(30), random.range(50, 130), random.spread(30));
        }
    }
}

import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { Fanning } from "../../air/Fanning";
import { approachLight, FIRE_SHINE, waver } from "../../core/fireLight";
import type { VfxContext } from "../../core/VfxContext";
import { getQuenching } from "../../core/quench";
import { WET_DEPTH } from "../pieces/DebrisTypes";
import { hitsWall } from "../pieces/motion";
/** Fires at the same time for each quality tier. */
const LIMITS = [0, 4, 8, 16, 28, 40];
/** Fires that light up the ground around them, the others would take the lights of the explosions. */
const MAX_LIT = 5;
const GROW_SECONDS = 0.7;
/** Fires of different wrecks closer than this take the air from each other, in world units. */
const NEIGHBOUR = 360;
/** Younger ones, in seconds, belong to the same wreck: its turret needs time to come down. */
const SAME_FIRE = 3;
/** World units above the ground up to which the ground carries a fire, and not a bridge. */
const HIGH = 80;
/** How many more sparks a storm blows out of a fire, and how many fly when it catches again behind the front of an explosion. */
const SPARKS = 5;
const CAUGHT = 14;
/** Tongues of fire per second that it tears off a burning tank. */
const TONGUES = 16;
/** Share of the time in which only embers and thin smoke are left. */
const SMOULDER_SHARE = 0.35;
export interface FireOptions {
    x: number;
    y: number;
    z: number;
    /** 1 = a burning tank. */
    size: number;
    /** How long it would burn on a dry day. */
    seconds: number;
    /** Oil and rubber smoke black, wood and houses grey. */
    isOily?: boolean;
    /** Floats on the sea, so water does not put it out. */
    isOnWater?: boolean;
}
interface Fire extends FireOptions {
    age: number;
    /** What the wind and explosions do to it. */
    fan: Fanning;
    /** Not below the ruin of a building. */
    isOpen: boolean;
    /** What it gives to the ground around it, 1 = a lamp. */
    light: number;
    /** Fires do not waver together. */
    seed: number;
}
/** Fires that burn down where something was destroyed. Rain shortens them, standing water puts them out. */
export class GroundFires {
    private fires: Fire[] = [];
    private limit: number;
    private time = 0;
    constructor(private ctx: VfxContext) {
        this.limit = LIMITS[ctx.quality.tier];
    }
    get count(): number {
        return this.fires.length;
    }
    setQuality(profile: QualityProfile): void {
        this.limit = LIMITS[profile.tier];
        this.fires.splice(0, Math.max(0, this.fires.length - this.limit));
    }
    /** The oldest fire goes out when there are too many. */
    add(options: FireOptions): void {
        if (this.fires.length >= this.limit) {
            this.fires.shift();
        }
        this.calmNeighbours(options);
        this.fires.push({ ...options, age: 0, fan: new Fanning(), isOpen: !this.isBuiltOver(options), light: 0, seed: this.ctx.random.next() * 9 });
        if (!this.isFlooded(options)) {
            const { x, y, z, seconds, size, isOily } = options;
            this.ctx.signals.fire.emit({ x, y, z, seconds: seconds * (1 - SMOULDER_SHARE), size, isOily });
        }
    }
    /** Nothing burns within a radius any more. */
    sweep(x: number, z: number, radius: number): void {
        this.fires = this.fires.filter((fire) => Math.hypot(fire.x - x, fire.z - z) > radius);
    }
    update(dt: number): void {
        const { weather, view, kit, ground, random } = this.ctx;
        this.time += dt;
        let lit = 0;
        for (let i = this.fires.length - 1; i >= 0; i--) {
            const fire = this.fires[i];
            fire.age += dt * getQuenching(weather);
            ground.carry(fire, HIGH);
            if (this.isFlooded(fire)) {
                this.quench(fire);
                this.fires.splice(i, 1);
                continue;
            }
            if (fire.age > fire.seconds || (fire.isOpen && this.isBuiltOver(fire))) {
                this.fires.splice(i, 1);
                continue;
            }
            if (!view.contains(fire.x, fire.y, fire.z, 90)) {
                continue;
            }
            const { x, y, z, size, fan } = fire, burning = getStrength(fire);
            if (!fan.update(dt, x, y, z, size * burning, random)) {
                // Blown out: only smoke is left.
                kit.burst(kit.smoke, this.ctx.amount(3 * size), x, y + 20, z, 60, 90);
                this.fires.splice(i, 1);
                continue;
            }
            const strength = burning * fan.flames;
            this.burn(fire, strength, dt);
            // The youngest ones give light. The others go dark slowly, and not at the moment when something explodes beside them.
            const isLit = strength > 0 && lit++ < MAX_LIT;
            fire.light = approachLight(fire.light, isLit ? FIRE_SHINE * Math.min(1, strength * 1.4) : 0, dt);
            kit.glow(fire.x, fire.y + 10, fire.z, 150 + 110 * fire.size, "fire", dt, fire.light * waver(this.time, fire.seed));
        }
    }
    /** Many black clouds side by side would hide the fight. */
    private calmNeighbours({ x, z }: FireOptions): void {
        for (const fire of this.fires) {
            if (fire.age > SAME_FIRE && Math.hypot(fire.x - x, fire.z - z) < NEIGHBOUR) {
                fire.age += (fire.seconds - fire.age) * 0.4;
            }
        }
    }
    private isFlooded({ x, z, isOnWater }: FireOptions): boolean {
        return !isOnWater && this.ctx.terrain.waterAt(x, z) > WET_DEPTH;
    }
    /** A new building must not look as if it burns. */
    private isBuiltOver({ x, y, z }: FireOptions): boolean {
        return hitsWall(this.ctx.ground, x, y, z);
    }
    private burn(fire: Fire, strength: number, dt: number): void {
        const { ctx } = this;
        const { kit, particles, random, wind, weather } = ctx;
        const { x, y, z, size } = fire;
        const reach = 46 * size;
        const spot = () => random.spread(reach) * Math.sqrt(random.next());
        const wet = Math.max(weather.rain, weather.wetness * 0.4);
        for (let n = ctx.amount(11 * size * strength * dt); n > 0; n--) {
            particles.spawn(kit.flame, x + spot(), y + 12, z + spot(), wind.x * 0.12, 26, wind.z * 0.12, 1, -1, 0.5 + 0.5 * strength);
        }
        const { roar, isCatching, windX, windZ } = fire.fan;
        // A storm tears tongues of fire off, they burn on over the ground for a moment.
        for (let n = ctx.amount(TONGUES * roar * size * strength * dt); n > 0; n--) {
            const pace = random.range(0.35, 0.75);
            particles.spawn(kit.flame, x + spot() + windX * 0.05, y + random.range(8, 40), z + spot() + windZ * 0.05, windX * pace, random.range(0, 40), windZ * pace, random.range(0.5, 0.9), -1, 0.4);
        }
        const smoke = fire.isOily ? kit.blackSmoke : kit.smoke;
        for (let n = ctx.amount((1.5 + 5 * strength) * size * dt); n > 0; n--) {
            particles.spawn(smoke, x + spot() * 0.6, y + 70 + 90 * strength, z + spot() * 0.6, 0, 120 + 60 * strength, 0, 1, -1, 0.8 + 0.6 * strength);
        }
        for (let n = ctx.amount((4 * dt * (1 + SPARKS * roar) + (isCatching ? CAUGHT : 0) * size) * strength * (1 - wet)); n > 0; n--) {
            particles.spawn(kit.ember, x + spot(), y + 40, z + spot(), random.spread(50), random.range(90, 260), random.spread(50));
        }
        for (let n = ctx.amount((wet * 5 + weather.snowfall * 2) * size * (0.3 + strength) * dt); n > 0; n--) {
            particles.spawn(kit.steam, x + spot(), y + 16, z + spot(), 0, 70, 0);
        }
    }
    /** Water got to it. */
    private quench({ x, y, z, size }: Fire): void {
        const { ctx } = this;
        const { kit } = ctx;
        if (ctx.view.contains(x, y, z, 60)) {
            kit.burst(kit.steam, ctx.amount(9 * size), x, y + 10, z, 130 * size, 190);
            kit.burst(kit.droplet, ctx.amount(6 * size), x, y + 8, z, 150, 260, 1, kit.waterRow(x, z));
        }
    }
}
/** 0 to 1: flares up, burns, burns down, smoulders. */
export function getStrength({ age, seconds }: { age: number; seconds: number }): number {
    const burning = seconds * (1 - SMOULDER_SHARE);
    return age > burning ? 0 : Math.min(1, age / GROW_SECONDS) * Math.min(1, 0.25 + (1.6 * (burning - age)) / burning);
}

import { Fanning } from "../air/Fanning";
import { Animation, ParticleType } from "../core/ParticlePool";
import type { SpriteRef } from "../core/SpriteBank";
import { approachLight, FIRE_SHINE, waver } from "../core/fireLight";
import type { VfxContext } from "../core/VfxContext";
import type { Coastline } from "./Coastline";
import type { SeaFlow, Way } from "./SeaFlow";
/** Burning oil on the water. Lengths are world units. */
interface Blaze {
    x: number;
    y: number;
    z: number;
    size: number;
    age: number;
    seconds: number;
    /** What it gives to what is around it, 1 = a lamp. */
    light: number;
    seed: number;
    fan: Fanning;
}
const GROW_SECONDS = 1.6;
const REACH = 95;
/** How much faster it goes out in the rain, in falling snow, and where a ship goes through. */
const RAIN = 4;
const SNOWFALL = 1.6;
const TEAR = 5;
/** How many more sparks a storm blows out of it, and how many fly when it catches again behind the front of an explosion. */
const SPARKS = 5;
const CAUGHT = 10;
/** Only so many light up what is around them. */
const MAX_LIT = 4;
/** Fires on the water that drift with it, shrink from the edge and go out. */
export class OilFires {
    private blazes: Blaze[] = [];
    private flame: ParticleType;
    private way: Way = { x: 0, z: 0 };
    private time = 0;
    /** @param limit Fires at once. The oldest make room */
    constructor(private ctx: VfxContext, private coast: Coastline, private flow: SeaFlow, flame: SpriteRef, public limit: number) {
        this.flame = new ParticleType({
            sprite: flame, palettes: [ctx.palette.row("fire")], life: [0.45, 0.9], lit: false, animation: Animation.Loop, fps: 11, nearer: 5,
        });
    }
    get count(): number {
        return this.blazes.length;
    }
    /** @param size 1 = as wide as a small ship */
    ignite(x: number, z: number, size: number, seconds: number): void {
        if (!this.coast.isWater(x, z) || !this.limit) {
            return;
        }
        if (this.blazes.length >= this.limit) {
            this.blazes.shift();
        }
        const y = this.ctx.ground.mapY(x, z);
        this.blazes.push({ x, y, z, size, seconds, age: 0, fan: new Fanning(), light: 0, seed: this.ctx.random.next() * 9 });
        this.ctx.signals.fire.emit({ x, y, z, seconds, size: size * 0.7 });
    }
    update(dt: number): void {
        const { weather, view, kit, random } = this.ctx;
        this.time += dt;
        let lit = 0;
        this.blazes = this.blazes.filter((blaze) => {
            this.flow.carry(blaze.x, blaze.z, 0.01, this.way);
            const churn = this.flow.stir(blaze.x, blaze.z, this.way);
            blaze.age += dt * (1 + RAIN * weather.rain + SNOWFALL * weather.snowfall + TEAR * churn);
            const x = blaze.x + this.way.x * dt;
            const z = blaze.z + this.way.z * dt;
            if (this.coast.isWater(x, z)) {
                blaze.x = x;
                blaze.z = z;
            }
            if (view.contains(blaze.x, blaze.y, blaze.z, 90)) {
                const burning = Math.min(1, blaze.age / GROW_SECONDS) * Math.sqrt(Math.max(0, 1 - blaze.age / blaze.seconds));
                if (!blaze.fan.update(dt, blaze.x, blaze.y, blaze.z, blaze.size * burning, random)) {
                    return false;
                }
                const strength = burning * blaze.fan.flames;
                this.burn(blaze, strength, dt);
                blaze.light = approachLight(blaze.light, lit++ < MAX_LIT ? FIRE_SHINE * Math.min(1, strength * 1.3) : 0, dt);
                kit.glow(blaze.x, blaze.y, blaze.z, 170 + 90 * blaze.size, "fire", dt, blaze.light * waver(this.time, blaze.seed));
            }
            return blaze.age < blaze.seconds;
        });
    }
    private burn({ x, y, z, size, fan }: Blaze, strength: number, dt: number): void {
        const { ctx } = this;
        const { particles, kit, random, wind, weather } = ctx;
        const reach = REACH * Math.sqrt(size) * (0.35 + 0.65 * strength);
        for (let n = ctx.amount(17 * size * strength * dt); n > 0; n--) {
            const angle = random.next() * Math.PI * 2;
            const out = reach * Math.sqrt(random.next());
            particles.spawn(this.flame, x + Math.cos(angle) * out, y + 3, z + Math.sin(angle) * out, wind.x * 0.05, 5, wind.z * 0.05);
        }
        for (let n = ctx.amount(2.2 * size * strength * dt); n > 0; n--) {
            particles.spawn(kit.blackSmoke, x + random.spread(reach * 0.5), y + 60, z + random.spread(reach * 0.5), 0, 130, 0, 1, -1, 1 + 0.5 * strength);
        }
        for (let n = ctx.amount((2 * dt * (1 + SPARKS * fan.roar) + (fan.isCatching ? CAUGHT : 0) * size) * strength); n > 0; n--) {
            particles.spawn(kit.ember, x + random.spread(reach), y + 20, z + random.spread(reach), random.spread(50), random.range(90, 220), random.spread(50));
        }
        for (let n = ctx.amount((6 * weather.rain + 3 * weather.snowfall) * size * strength * dt); n > 0; n--) {
            particles.spawn(kit.steam, x + random.spread(reach), y + 12, z + random.spread(reach), 0, 80, 0);
        }
    }
}

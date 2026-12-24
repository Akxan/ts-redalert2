import { TheaterType } from "@/engine/TheaterType";
import { CloudKind } from "../core/cloudShader";
import type { VfxContext } from "../core/VfxContext";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import { BatchMode } from "../core/SpriteBatch";
import { pickPlace } from "../weather/places";
import { Trace, type WarMap } from "./WarMap";
import type { WarSprites } from "./warSprites";
/** Fires that are remembered at the same time. */
const MAX_FIRES = 48;
/** For a fire as big as a tank, per second. */
const EMBERS = 5;
const SCRAPS = 0.7;
/** When more fires than this burn on the screen they share what is there. */
const FULL_FIRES = 8;
/** Flakes per second on a screen in the middle of a battle. */
const FLAKES = 16;
const FLAKE_HEIGHT = 520;
/** Share of them that the wind brings from the front, at the beginning and in a long war. */
const FAR_ASH: readonly [number, number] = [0.02, 0.11];
/** Seconds the ash is in the air: that far down the wind it settles. */
const ASH_FLIGHT = 4;
const ASH_SECONDS = 1;
interface Fire {
    x: number;
    y: number;
    z: number;
    size: number;
    seconds: number;
}
/** What fires throw into the air: long lived embers, burning scraps, and ash that comes down again all over the place. */
export class Cinders {
    readonly fires: Fire[] = [];
    private ember: ParticleType;
    private scrap: ParticleType;
    private ash: ParticleType;
    private clock = 0;
    private seen = 0;
    constructor(private ctx: VfxContext, private map: WarMap, sprites: WarSprites) {
        const { palette } = ctx;
        const fire = palette.row("fire");
        const ember = palette.row("ember");
        const charred = palette.row("oil");
        this.ember = new ParticleType({
            sprite: sprites.ember, palettes: [fire, fire, fire, ember], life: [2.4, 5.5], mode: BatchMode.Glow, animation: Animation.Loop, fps: 7,
            coverage: [1, 1, 0.8, 1, 0.6, 0.9, 0.3], gravity: -42, drag: 0.7, wind: 0.95, jitter: 620, nearer: 60, priority: 0,
        });
        this.scrap = new ParticleType({
            sprite: sprites.scrap, palettes: [ember, ember, charred, charred], life: [4, 8], lit: false, animation: Animation.Loop, fps: 9,
            gravity: 95, drag: 1.5, wind: 0.8, jitter: 520, ground: GroundRule.Stop, nearer: 4, priority: 0, cloud: CloudKind.Scrap,
        });
        this.ash = new ParticleType({
            sprite: sprites.ash, palettes: [palette.row("smoke")], life: [7, 11], animation: Animation.Loop, fps: 3,
            gravity: 60, drag: 0.8, wind: 0.8, jitter: 260, ground: GroundRule.Stop, nearer: 4, priority: 0,
        });
    }
    /** Something burns for some seconds. */
    add(x: number, y: number, z: number, size: number, seconds: number): void {
        if (this.fires.length >= MAX_FIRES) {
            this.fires.shift();
        }
        this.fires.push({ x, y, z, size, seconds });
    }
    /** An explosion tears burning things to pieces. */
    burst(x: number, y: number, z: number, power: number): void {
        const { ctx, scrap } = this;
        const { random, particles, view } = ctx;
        if (view.contains(x, y, z, 80)) {
            for (let n = ctx.amount(Math.min(14, 3.2 * power)); n > 0; n--) {
                particles.spawn(scrap, x + random.spread(60), y + random.range(20, 90), z + random.spread(60),
                    random.spread(420), random.range(280, 760), random.spread(420));
            }
        }
    }
    update(dt: number): void {
        const { ctx, fires, map } = this;
        const { random, view, wind, weather, particles } = ctx;
        const dry = 1 - weather.rain;
        this.clock += dt;
        const isDue = this.clock >= ASH_SECONDS;
        const share = Math.min(1, FULL_FIRES / Math.max(1, this.seen)) * dry * dt;
        this.seen = 0;
        for (let i = fires.length - 1; i >= 0; i--) {
            const { x, y, z, size } = fires[i];
            fires[i].seconds -= dt * (1 + weather.rain * 2);
            if (fires[i].seconds <= 0) {
                fires.splice(i, 1);
                continue;
            }
            if (isDue) {
                const far = ASH_FLIGHT * random.range(0.2, 1.4);
                map.add(Trace.Ash, x + wind.x * far + random.spread(260), z + wind.z * far + random.spread(260), 0.02 * size * dry, 760);
                map.add(Trace.Heat, x, z, 0.012 * size, 900);
            }
            if (view.contains(x, y, z, 40)) {
                const reach = 40 * size;
                this.seen++;
                for (let n = ctx.amount(EMBERS * size * share); n > 0; n--) {
                    particles.spawn(this.ember, x + random.spread(reach), y + random.range(40, 200), z + random.spread(reach),
                        random.spread(70), random.range(120, 280), random.spread(70));
                }
                for (let n = ctx.amount(SCRAPS * size * share); n > 0; n--) {
                    particles.spawn(this.scrap, x + random.spread(reach), y + 60, z + random.spread(reach),
                        random.spread(90), random.range(240, 520), random.spread(90));
                }
            }
        }
        if (isDue) {
            this.clock = 0;
        }
        this.snow(dt * dry);
    }
    /** Ash comes down where a lot has burned, and here and there some from far away. */
    private snow(dt: number): void {
        const { ctx, map } = this;
        const { random, view, ground, particles, source } = ctx;
        const far = source.theater === TheaterType.Lunar ? 0 : FAR_ASH[0] + (FAR_ASH[1] - FAR_ASH[0]) * map.tension;
        for (let n = ctx.amount(FLAKES * dt); n > 0; n--) {
            const { x, z } = pickPlace(view, random, 1.05);
            if (random.chance(far + map.at(Trace.Heat, x, z) * 0.6 + map.at(Trace.Ash, x, z) * 0.6)) {
                particles.spawn(this.ash, x, ground.groundY(x, z) + random.range(60, FLAKE_HEIGHT), z, 0, -40, 0);
            }
        }
    }
}

import { flameWind } from "../../air/FlameWind";
import { CloudKind } from "../../core/cloudShader";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { ParticleType } from "../../core/ParticlePool";
import { createCloudLook, PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { BurntGround } from "../BurntGround";
import type { FireKit } from "../FireKit";
import type { FireStage } from "../FireStage";
import type { GlowSpots } from "../GlowSpots";
import { FLAME_FRAMES } from "../sprites/flameSprites";
import { CELL_SIZE } from "./GrassField";
import type { GrassFires } from "./GrassFires";
/** Pixels around the screen in which flames are drawn. */
const MARGIN = 24;
const FPS = 12;
/** Per second for every cell in flames, and for all of them together. */
const SMOKE = { each: 0.34, most: 13 };
const EMBERS = { each: 0.3, most: 11 };
/** Burning leaves per second that a wind of 100 units per second carries away, they light new fires. */
const BRANDS = 0.12;
const CARRYING_WIND = 60;
/** Share of the burnt cells that glow for a while. */
const GLOWING = 0.55;
/** Seconds that they glow. */
const GLOW_SECONDS = [5, 22] as const;
/** Seconds after which the noise in a flame begins anew. */
const LONGEST_TIME = 30;
const look = createCloudLook(CloudKind.Flame);
/** A line of small flames in the grass, thin smoke above it and black ground with glowing spots behind it. */
export class GrassFireView {
    private flicker = 0;
    private lamp = 0;
    constructor(private ctx: VfxContext, private kit: FireKit, private stage: FireStage, private burnt: BurntGround, private glow: GlowSpots,
        private grass: GrassFires) {
        grass.onBurntDown = (x, z, seconds, isWet) => this.leave(x, z, seconds, isWet);
    }
    draw(dt: number, time: number, tilt: number): void {
        const { ctx: { view, ground }, grass: { cells } } = this;
        let seen = 0;
        for (let i = 0; i < cells.count; i++) {
            const x = cells.x[i];
            const z = cells.z[i];
            const y = ground.groundY(x, z);
            if (view.contains(x, y, z, MARGIN)) {
                seen++;
                this.drawCell(i, x, y, z, time, tilt);
            }
        }
        this.shine(dt);
        if (dt > 0 && seen) {
            this.emit(seen, dt);
        }
    }
    private drawCell(i: number, x: number, y: number, z: number, time: number, tilt: number): void {
        const { stage: { flames }, kit, grass: { cells } } = this;
        const seed = cells.seed[i];
        const sprite = kit.flames.grass[getLick(cells.age[i], cells.fuel[i], seed)];
        look.seed = seed & 255;
        look.time = (time + seed * 0.13) % LONGEST_TIME;
        x += ((seed % 5) - 2) * 9;
        z += ((seed % 7) - 3) * 7;
        look.length = 1;
        if (viewFrame.isSolid) {
            const flame = flameWind.lean(x, y, z, sprite.lift * PIXEL_RISE, look.seed);
            x += flame.x;
            y += flame.y;
            z += flame.z;
            tilt = flame.turn;
            look.length = flame.length;
        }
        flames.addCloud(sprite, (seed % sprite.variants) * FLAME_FRAMES, time * FPS + seed, true, kit.fireRow, x, y, z, 1, tilt, 1, NEUTRAL_TINT, sprite.h[0] * 0.5 + 2, look);
    }
    /** One lamp for every fire. */
    private shine(dt: number): void {
        const { ctx, stage, kit, grass: { fires } } = this;
        this.flicker -= dt;
        if (this.flicker <= 0) {
            this.flicker = 0.11;
            this.lamp = ctx.random.int(0, 3);
        }
        for (let i = 0; i < fires.length; i++) {
            const { x, z, count } = fires[i];
            if (count > 3) {
                const pool = ctx.kit.sprites.pool[count > 24 ? 1 : 0];
                stage.lights.add(pool, 0, kit.emberRow, x, ctx.ground.groundY(x, z) + 10, z, 1, 0, this.lamp === i % 4 ? 0.25 : 0.375, NEUTRAL_TINT, 0);
            }
        }
    }
    private emit(seen: number, dt: number): void {
        const { ctx, kit } = this;
        const { random, weather, wind } = ctx;
        const smoke = Math.min(SMOKE.most, SMOKE.each * seen);
        for (let n = ctx.amount(smoke * dt); n > 0; n--) {
            this.spawn(kit.grassSmoke, 14, random.range(60, 150));
        }
        for (let n = ctx.amount(smoke * weather.rain * 2 * dt); n > 0; n--) {
            this.spawn(ctx.kit.steam, 8, 90);
        }
        for (let n = ctx.amount(Math.min(EMBERS.most, EMBERS.each * seen) * (1 - weather.rain) * dt); n > 0; n--) {
            this.spawn(ctx.kit.ember, 10, random.range(80, 260));
        }
        const force = Math.max(0, Math.hypot(wind.x, wind.z) - CARRYING_WIND) / 100;
        for (let n = ctx.amount(BRANDS * force * Math.min(4, seen / 8) * dt); n > 0; n--) {
            this.spawn(kit.brand, 16, random.range(200, 330));
        }
    }
    /** From one of the cells in flames, whichever it is. */
    private spawn(type: ParticleType, up: number, rise: number): void {
        const { ctx: { random, particles, ground, wind, view }, grass: { cells } } = this;
        const i = random.int(0, cells.count - 1);
        const x = cells.x[i] + random.spread(CELL_SIZE / 2);
        const z = cells.z[i] + random.spread(CELL_SIZE / 2);
        const y = ground.groundY(x, z);
        if (view.contains(x, y, z, MARGIN)) {
            particles.spawn(type, x, y + up, z, wind.x * 0.2 + random.spread(30), rise, wind.z * 0.2 + random.spread(30));
        }
    }
    private leave(x: number, z: number, seconds: number, isWet: boolean): void {
        const { ctx: { random, ground, particles, kit }, burnt, glow } = this;
        const y = ground.groundY(x, z);
        // Every patch is wide enough to cover the cells beside it.
        if ((Math.floor(x / CELL_SIZE) + Math.floor(z / CELL_SIZE)) % 2 === 0) {
            burnt.add(x, z, seconds);
        }
        if (isWet) {
            particles.spawn(kit.steam, x, y + 6, z, random.spread(20), 80, random.spread(20));
        }
        else if (random.chance(GLOWING)) {
            glow.add(x + random.spread(30), y + 2, z + random.spread(30), random.range(...GLOW_SECONDS));
        }
    }
}
/** @returns Which size of flame a cell shows: it grows, stands as high as the grass and dies down */
function getLick(age: number, fuel: number, seed: number): number {
    const most = fuel > 0.62 && seed % 3 ? 2 : fuel > 0.4 || seed % 4 === 0 ? 1 : 0;
    return age < 0.1 || age > 0.86 ? 0 : age > 0.62 ? Math.max(0, most - 1) : most;
}

import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { ELECTRIC } from "./beamColors";
import { hash } from "./beams";
import { Creep } from "./electricity";
import { screenRight, screenUp, type Point } from "./ScreenLine";
import type { Stage } from "./Stage";
import type { StormShade } from "./StormShade";
import { strokeArc } from "./strokeShapes";
import { Billow, COVERING_DEPTH, getWaterDepth, isWet } from "./surface";
const ARMS = 3;
const CLOUDS_PER_ARM = 5;
/** World units from the centre to the first and to the last cloud of an arm. The middle stays open. */
const INNER = 700;
const OUTER = 1480;
/** How far an arm winds around the centre, in radians. */
const WINDING = 2.6;
const TURN_SPEED = 0.55;
const SHADE_RADIUS = 2300;
const GATHER_SECONDS = 1.1;
const SCATTER_SECONDS = 1.4;
/** How long a cloud stays lit by a bolt, and up to which distance. */
const LIT_SECONDS = 0.16;
const LIT_RADIUS = 520;
/** Pixels on the screen that a cloud must be above a place to strike there. */
const STRIKE_HEIGHT = 60;
export interface StormPalettes {
    dark: number;
    lit: number;
}
/** Vortex of black clouds that the game's own storm rages in. */
export class StormCell {
    private age = 0;
    private start?: number;
    private left = SCATTER_SECONDS;
    /** Where the clouds were in the last frame. */
    private clouds: { x: number; y: number; z: number }[] = [];
    private flashX = 0;
    private flashZ = 0;
    private flashAge = 1;
    private nextFlicker = 0.5;
    /**
     * @param center On the ground
     * @param cloudY World height of the clouds
     * @param ticks Match time until it falls apart
     */
    constructor(private center: Point, private cloudY: number, private ticks: number, private shade: StormShade,
        private palettes: StormPalettes) { }
    /** Returns false when it is over. */
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        this.flashAge += dt;
        this.start ??= stage.ticks;
        if (stage.ticks - this.start > this.ticks) {
            this.left -= dt;
        }
        if (this.left <= 0) {
            return false;
        }
        if (!stage.isRevealed(this.center.x, this.center.z)) {
            return true;
        }
        const strength = Math.min(1, this.age / GATHER_SECONDS, this.left / SCATTER_SECONDS);
        this.flicker(stage);
        this.drawClouds(stage, strength);
        // The first moment of a flash drives the dark away.
        if (stage.ctx.quality.tier > EffectsQuality.Minimal && this.flashAge > 0.05) {
            const rolling = 0.85 + 0.15 * Math.sin(this.age * 1.7);
            this.shade.show(this.center, SHADE_RADIUS, strength * rolling, this.age);
        }
        return true;
    }
    covers({ x, z }: Point): boolean {
        return Math.hypot(this.center.x - x, this.center.z - z) < SHADE_RADIUS;
    }
    /**
     * Lights up a cloud above a place and returns the point below it that a bolt can come from. It is
     * the nearest one on the screen: the bolt of any other would disappear behind it.
     */
    discharge({ x, y, z }: Point): Point | undefined {
        let nearest: Point | undefined;
        let shortest = Infinity;
        for (const cloud of this.clouds) {
            const up = screenUp(cloud.x - x, cloud.y - y, cloud.z - z);
            const distance = Math.hypot(up, screenRight(cloud.x - x, cloud.z - z));
            if (up > STRIKE_HEIGHT && distance < shortest) {
                shortest = distance;
                nearest = cloud;
            }
        }
        if (nearest) {
            this.light(nearest);
        }
        return nearest && { x: nearest.x, y: nearest.y - 60, z: nearest.z };
    }
    /** Lightning that stays inside the clouds. */
    private flicker({ ctx: { random } }: Stage): void {
        if (this.age >= this.nextFlicker && this.clouds.length) {
            this.light(random.pick(this.clouds));
            this.nextFlicker = this.age + random.range(0.35, 0.9);
        }
    }
    private light({ x, z }: Point): void {
        this.flashX = x;
        this.flashZ = z;
        this.flashAge = 0;
        this.nextFlicker = Math.max(this.nextFlicker, this.age + LIT_SECONDS * 2);
    }
    private drawClouds(stage: Stage, strength: number): void {
        const { center, cloudY, age, palettes, clouds } = this;
        const { cloud } = stage.sprites;
        const spread = 1 + (1 - strength) * 0.7;
        const isLit = this.flashAge < LIT_SECONDS && (this.flashAge * 30) % 2 < 1.4;
        const perArm = Math.ceil(CLOUDS_PER_ARM * (0.5 + 0.5 * stage.detail));
        clouds.length = 0;
        for (let arm = 0; arm < ARMS; arm++) {
            for (let i = 0; i < perArm; i++) {
                const seed = arm * 40 + i;
                const way = (i + hash(seed) * 0.4) / perArm;
                const angle = (arm / ARMS) * Math.PI * 2 + way * WINDING + age * TURN_SPEED;
                const radius = (INNER + (OUTER - INNER) * way) * spread;
                // They come and go one after the other.
                const presence = Math.min(1, (strength * 1.3 - hash(seed, 1)) / 0.3);
                if (presence <= 0) {
                    continue;
                }
                const place = {
                    x: center.x + Math.cos(angle) * radius, y: cloudY + (hash(seed, 2) - 0.5) * 200 + Math.sin(age * 1.3 + seed) * 18,
                    z: center.z + Math.sin(angle) * radius,
                };
                clouds.push(place);
                const lit = isLit && Math.hypot(place.x - this.flashX, place.z - this.flashZ) < LIT_RADIUS;
                const image = Math.floor(hash(seed, 3) * cloud.variants) * cloud.frames + (lit ? 1 : 0);
                stage.image(cloud, image, lit ? palettes.lit : palettes.dark, place, 2, presence, 42, false, !lit);
            }
        }
        if (isLit) {
            const base = { x: this.flashX, y: cloudY, z: this.flashZ };
            const { front, beat } = stage;
            strokeArc(front, base, -40 - hash(beat) * 30, -14, 40 + hash(beat, 1) * 30, 8, beat, ELECTRIC, 1, 90);
        }
    }
}
/** What a bolt does where it hits: light, steam, soot, and it runs on where the ground is wet. */
export function strikeGround(stage: Stage, target: Point): void {
    const { ctx } = stage;
    const { kit, terrain, ground } = ctx;
    const { x, y, z } = target;
    kit.flash(x, y, z, 410, "electric", 0.4, 1);
    if (isWet(ctx, x, z, y)) {
        stage.add(new Creep(target, ground.isWater(x, z, y) ? 520 : 380, 7));
        stage.add(new Billow(target, ctx.amount(14), 150, "steam"));
    }
    if (getWaterDepth(ctx, x, z, y) > COVERING_DEPTH) {
        kit.splash(x, y, z, 2.6);
    }
    else {
        terrain.scorch(x, z, 90, 0.7);
        stage.add(new Billow(target, ctx.amount(6), 70, "smoke"));
    }
}
export function addStormPalettes({ palette }: VfxContext): StormPalettes {
    const dark = palette.addRamp("energy-storm", [0x050608, 0x0b0e12, 0x141a20, 0x1f2830, 0x2e3a44, 0x46545f, 0x66767f]);
    const lit = palette.addRamp("energy-storm-lit", [0x0b0e12, 0x141f30, 0x1f3450, 0x2f5a8a, 0x4f8fc8, 0x8cc4ea, 0xbfe2f4, 0xf2fbff]);
    return { dark: dark ?? palette.row("oil"), lit: lit ?? palette.row("electric") };
}

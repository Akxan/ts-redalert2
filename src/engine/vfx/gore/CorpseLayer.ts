import { NEUTRAL_TINT } from "../core/LightGrid";
import type { SpriteRef } from "../core/SpriteBank";
import { BatchMode, NEARER_PER_DEPTH, PIXEL_RISE, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { FLOATING_DEPTH, getSnowStage, Pose, type Corpse } from "./Corpse";
import { SNOW_STAGES } from "./figureCutter";
import type { SoldierArt } from "./SoldierArt";
export const FADE_SECONDS = 1.6;
export const FLOAT_SECONDS = 6;
export const SINK_SECONDS = 1.4;
/** The match draws its dead as bright as the living. Ours go dark within this time, so that the living stand out. */
export const DARKEN_SECONDS = 5;
const DARK = 0.75;
const FALL_FPS = 15;
const TURN_STEPS = 16 / (Math.PI * 2);
const MAX_AIRBORNE = 32;
/** The red cloud around a body in a lake spreads and thins out within this time. */
const CLOUD_SECONDS = 7;
/** World units of snow in a crater that hide a body completely, after less than half of that nothing is missing yet. */
const BURIED = 24;
const HALF_BURIED = 8;
/** The same for the snow on a body. */
const VANISHED = 1.8;
const HALF_VANISHED = 1.15;
/** Draws corpses: those on the ground below everything else and rarely, those in the air every frame. */
export class CorpseLayer {
    private ground: SpriteBatch;
    private air: SpriteBatch;
    private order: Corpse[] = [];
    constructor(private ctx: VfxContext, private art: SoldierArt, private cloud: SpriteRef, capacity: number) {
        this.ground = new SpriteBatch(capacity * 2, ctx.sprites, ctx.palette, BatchMode.Solid, -0.4, { depthWrite: false });
        this.air = new SpriteBatch(MAX_AIRBORNE * 2, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        ctx.root.add(this.ground.mesh, this.air.mesh);
    }
    drawGround(corpses: readonly Corpse[], time: number): void {
        const { ground, order } = this;
        order.length = 0;
        for (const corpse of corpses) {
            if (corpse.pose !== Pose.Flying && corpse.pose !== Pose.Falling && !corpse.isHidden && !corpse.doll) {
                order.push(corpse);
            }
        }
        // They write no depth, so the nearer ones have to come later.
        order.sort((a, b) => a.x + a.z - b.x - b.z);
        ground.begin();
        for (const corpse of order) {
            if (corpse.pose !== Pose.Lying && corpse.blood) {
                this.drawCloud(corpse);
            }
            this.drawLying(corpse, time);
        }
        ground.end();
    }
    drawAirborne(corpses: readonly Corpse[]): void {
        const { air } = this;
        const { kit, light, palette } = this.ctx;
        air.begin();
        for (const corpse of corpses) {
            const { picture: { sprite }, x, y, z } = corpse;
            if (corpse.doll) {
                continue;
            }
            if (corpse.pose === Pose.Falling) {
                const image = Math.min(sprite.frames - 1, Math.floor(corpse.since * FALL_FPS));
                air.add(sprite, image, corpse.palette, x, y, z, 1, 0, 1, light.tintAt(x, z),
                    sprite.h[image] * 0.5 + 1 + this.getDepth(x, y, z), corpse.flags);
            }
            else if (corpse.pose === Pose.Flying) {
                const turn = Math.round(corpse.turn * TURN_STEPS) / TURN_STEPS;
                air.add(sprite, corpse.image, corpse.palette, x, y, z, 1, turn, 1, light.tintAt(x, z),
                    12 + this.getDepth(x, y, z), corpse.flags);
                const floor = this.ctx.ground.floorY(x, z, y);
                if (y - floor > 12) {
                    air.add(kit.shadow, 2, palette.row("master"), x, floor, z, 1, 0, 0.55, NEUTRAL_TINT, 3 + this.getDepth(x, floor, z));
                }
            }
        }
        if (air.count || air.mesh.visible) {
            air.end();
        }
    }
    dispose(): void {
        for (const batch of [this.ground, this.air]) {
            this.ctx.root.remove(batch.mesh);
            batch.dispose();
        }
    }
    /** What is in a crater would be hidden by the flat tiles of the map. */
    private getDepth(x: number, y: number, z: number): number {
        return this.ctx.ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
    }
    private drawCloud({ x, y, z, vx, pose, since, flags }: Corpse): void {
        const { light, palette } = this.ctx;
        const { frames, variants } = this.cloud;
        const age = (since + (pose === Pose.Sinking ? FLOAT_SECONDS : 0)) / CLOUD_SECONDS;
        if (age < 1) {
            const image = (vx > 0 ? variants - 1 : 0) * frames + Math.floor(age * frames);
            this.ground.add(this.cloud, image, palette.row("blood"), x, y, z, 1, 0, 1, light.tintAt(x, z), 1, flags);
        }
    }
    private drawLying(corpse: Corpse, time: number): void {
        const { x, z, picture, palette, pose, snow, buried, flags } = corpse;
        let { y, image } = corpse;
        let { sprite } = picture;
        let coverage = Math.min(1, corpse.left / FADE_SECONDS);
        const stage = getSnowStage(corpse);
        const swims = pose !== Pose.Lying || corpse.water > FLOATING_DEPTH;
        if (swims) {
            sprite = this.art.afloat(picture) ?? sprite;
            y += Math.round(Math.sin(time * 1.9 + x)) * PIXEL_RISE;
            if (pose === Pose.Sinking) {
                coverage = Math.min(coverage, 1 - corpse.since / SINK_SECONDS);
            }
        }
        else if (stage) {
            const snowed = this.art.snowed(picture);
            if (snowed) {
                sprite = snowed;
                image = image * SNOW_STAGES + stage - 1;
            }
        }
        const hidden = Math.max((buried - HALF_BURIED) / (BURIED - HALF_BURIED), (snow - HALF_VANISHED) / (VANISHED - HALF_VANISHED));
        if (hidden > 0) {
            coverage *= Math.max(0, 1 - hidden);
        }
        // Whatever is missing goes in lumps, a dither pattern would flicker over so small a figure.
        this.ground.add(sprite, image, palette, x, y, z, 1, 0, coverage, this.shade(corpse),
            sprite.h[image] * 0.5 + 1 + this.getDepth(x, y, z), flags | SpriteFlag.Snowed);
    }
    private shade({ x, z, age, snow }: Corpse): number {
        const tint = this.ctx.light.tintAt(x, z);
        const share = Math.min(1, age / DARKEN_SECONDS);
        const dark = DARK + (1 - DARK) * Math.min(1, snow);
        let result = 0;
        for (let shift = 0; shift < 24; shift += 8) {
            const lit = (tint >> shift) & 255;
            result |= Math.round(128 + (lit * dark - 128) * share) << shift;
        }
        return result;
    }
}

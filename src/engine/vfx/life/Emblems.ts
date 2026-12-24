import { NEUTRAL_TINT } from "../core/LightGrid";
import { PIXEL_RISE, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { Point } from "./Facade";
import { DIGIT_STEP, GLYPHS, WAVE_FRAMES, type LifeSprites } from "./lifeSprites";
import { ON_TOP, type LifeStage } from "./LifeStage";
import type { LifeObject } from "./matchTypes";
const MAX_EMBLEMS = 48;
const ORIGIN: Readonly<Point> = { x: 0, y: 0, z: 0 };
/** World units along each ground axis that make one pixel to the right. */
const RIGHT = 128 / 30;
/** Share of its time in which a sign fades. */
const FADE = 0.2;
const WAVE_SECONDS = 0.4;
/** Pixels that the far part of a wave is behind the place where it starts. */
const WAVE_BEHIND = 19;
export interface EmblemOptions {
    sprite: SpriteRef;
    image?: number;
    palette: number;
    /** Follows it as long as it is there. */
    target?: LifeObject;
    /** Place of the sign, or how far it is from its target. */
    x: number;
    y: number;
    z: number;
    delay?: number;
    seconds: number;
    /** Pixels it moves up in its time, quickly at first. */
    rise?: number;
    /** Pixels to the right of its place. */
    right?: number;
    /** Frames per second, 0 = a still picture. */
    fps?: number;
    nearer?: number;
    flags?: SpriteFlag;
}
interface Emblem extends Required<Omit<EmblemOptions, "target">> {
    target?: LifeObject;
    base: Point;
    age: number;
}
/** Signs that tell the player something. They are small, short, and in front of everything. */
export class Emblems {
    private emblems: Emblem[] = [];
    constructor(private sprites: LifeSprites, private stage: LifeStage, private master: number) { }
    get count(): number {
        return this.emblems.length;
    }
    add(options: EmblemOptions): void {
        if (this.emblems.length >= MAX_EMBLEMS) {
            this.emblems.shift();
        }
        const { delay = 0, target } = options;
        const { x, y, z } = target?.position.worldPosition ?? ORIGIN;
        this.emblems.push({
            image: 0, rise: 0, right: 0, fps: 0, nearer: ON_TOP, flags: SpriteFlag.None, ...options, delay, age: -delay, base: { x, y, z },
        });
    }
    /** An income like "+$500", centred above a place. */
    addMoney(amount: number, x: number, y: number, z: number): void {
        const text = `+$${Math.round(amount)}`;
        for (let i = 0; i < text.length; i++) {
            this.add({
                sprite: this.sprites.digit, image: GLYPHS.indexOf(text[i]), palette: this.master, x, y, z,
                right: (i - (text.length - 1) / 2) * DIGIT_STEP, rise: 20, seconds: 1.7,
            });
        }
    }
    /** A ring that runs over the ground around whatever stands there. */
    addWave(palette: number, x: number, y: number, z: number): void {
        const wave = { palette, x, y, z, seconds: WAVE_SECONDS, fps: WAVE_FRAMES / WAVE_SECONDS, flags: SpriteFlag.Ground };
        this.add({ ...wave, sprite: this.sprites.farWave, nearer: -WAVE_BEHIND });
        this.add({ ...wave, sprite: this.sprites.nearWave, nearer: 0 });
    }
    update(dt: number): void {
        let isDone = false;
        for (const emblem of this.emblems) {
            emblem.age += dt;
            isDone ||= emblem.age >= emblem.seconds;
        }
        if (isDone) {
            this.emblems = this.emblems.filter(({ age, seconds }) => age < seconds);
        }
        for (const emblem of this.emblems) {
            this.draw(emblem);
        }
    }
    private draw(emblem: Emblem): void {
        const { sprite, age, seconds, target, base, right, fps, flags } = emblem;
        if (target?.isSpawned) {
            const { x, y, z } = target.position.worldPosition;
            base.x = x;
            base.y = y;
            base.z = z;
        }
        if (age < 0) {
            return;
        }
        const left = 1 - age / seconds;
        const rise = Math.round((1 - left ** 3) * emblem.rise);
        const image = emblem.image + (fps ? Math.floor(age * fps) % sprite.frames : 0);
        // What lies on the ground reaches towards the viewer.
        const nearer = emblem.nearer + (flags & SpriteFlag.Ground ? sprite.h[image] / 4 : 0);
        this.stage.put(sprite, image, emblem.palette, base.x + emblem.x + right * RIGHT, base.y + emblem.y + rise * PIXEL_RISE,
            base.z + emblem.z - right * RIGHT, Math.min(1, left / FADE), NEUTRAL_TINT, nearer, flags);
    }
}

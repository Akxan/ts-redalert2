import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { NEUTRAL_TINT } from "../core/LightGrid";
import { CloudKind } from "../core/cloudShader";
import { createCloudLook, type SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
const CAPACITY = 420;
/** Spots at the same time for each quality tier. */
const LIMITS = [0, 24, 60, 160, 300, CAPACITY];
/** Pixels around the screen. */
const MARGIN = 6;
const look = createCloudLook(CloudKind.Grains);
/** Spots in ash, charcoal and burnt grass that glow for a while and die down one after another. */
export class GlowSpots {
    private x = new Float32Array(CAPACITY);
    private y = new Float32Array(CAPACITY);
    private z = new Float32Array(CAPACITY);
    private age = new Float32Array(CAPACITY);
    private life = new Float32Array(CAPACITY);
    private next = 0;
    private limit = 0;
    constructor(private ctx: VfxContext, private sprite: SpriteRef, private row: number) {
        this.applyQuality(ctx.quality);
    }
    get count(): number {
        return this.life.reduce((sum, life, i) => sum + (this.age[i] < life ? 1 : 0), 0);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.limit = LIMITS[tier];
        this.life.fill(0, this.limit);
        this.next %= this.limit;
    }
    /** The oldest one makes room when there are too many. */
    add(x: number, y: number, z: number, seconds: number): void {
        const i = this.next;
        this.next = (this.next + 1) % this.limit;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.age[i] = 0;
        this.life[i] = seconds;
    }
    update(dt: number): void {
        const { ground, weather: { rain, snowfall } } = this.ctx;
        const passed = dt * (1 + rain * 5 + snowfall);
        for (let i = 0; i < this.limit; i++) {
            this.age[i] += passed;
        }
        if (ground.motion.touched.length || ground.motion.turned.length) {
            this.ride();
        }
    }
    draw(batch: SpriteBatch, time: number): void {
        const { x, y, z, age, life, sprite } = this;
        for (let i = 0; i < this.limit; i++) {
            if (age[i] < life[i] && this.ctx.view.contains(x[i], y[i], z[i], MARGIN)) {
                // A breath of wind lets it glow brighter now and then. It swells and fades: hundreds that go on and off make the black ground flicker.
                const breath = 0.5 + 0.5 * Math.sin(time * (1.1 + (i % 5) * 0.2) + i * 1.9);
                const frame = Math.max(0, Math.min(sprite.frames - 1, (age[i] / life[i]) * (sprite.frames - 1) + 1 - breath * breath));
                look.age = age[i] / life[i];
                look.seed = (i * 37) & 255;
                batch.addCloud(sprite, (i % sprite.variants) * sprite.frames, frame, false, this.row, x[i], y[i], z[i], 1, 0, 1, NEUTRAL_TINT, 3, look);
            }
        }
    }
    clear(): void {
        this.life.fill(0);
    }
    /** Where the ground breaks, earth and stones choke them. */
    private ride(): void {
        const { x, y, z, age, life, ctx: { ground } } = this;
        for (let i = 0; i < this.limit; i++) {
            if (age[i] < life[i]) {
                y[i] += ground.motion.stepAt(x[i], z[i]);
                life[i] = ground.breaksAt(x[i], z[i]) ? 0 : life[i];
            }
        }
    }
}

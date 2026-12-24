import { soft } from "../air/shapes";
import { NEUTRAL_TINT } from "../core/LightGrid";
import { CloudKind } from "../core/cloudShader";
import { createCloudLook, type SpriteBatch } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { CombatTypes } from "./CombatTypes";
import type { GroundMatter } from "./GroundMatter";
const TAU = Math.PI * 2;
/** Seconds until the last smoke is gone, for the nuclear missile. */
const LIFETIME = 12.5;
/** World units along both axes. Radiation and lamps do not light the ground that far away. */
const GLOW_REACH = 3000;
/** Seconds between which the air runs in again below the rising cloud, and the share of its way that the dust on the ground goes back with it. */
const DRAWN = [1.2, 3.8] as const;
const DRAWN_BACK = 0.36;
enum Part {
    /** Rolling ring of the cap. */
    Cap = 0,
    /** Fills the middle of the cap. */
    Crown = 1,
    Stem = 2,
    /** Dust that the pressure wave drives over the ground. */
    Wave = 3
}
/** Values per puff: part, angle, phase, difference in heat, difference in size, image variant. */
const STRIDE = 6;
/** Height, width and heat of the cloud at a moment, sizes for the nuclear missile. */
interface Stage {
    height: number;
    major: number;
    minor: number;
    heat: number;
    /** 0 while it stands, 1 = dissolved. */
    decay: number;
}
/** The cloud of one nuclear explosion. Its puffs roll on fixed paths, inside upwards and outside down again. */
export class MushroomCloud {
    private age = 0;
    private readonly look = createCloudLook(CloudKind.Puff);
    private puffs: Float32Array;
    private stage: Stage = { height: 0, major: 0, minor: 0, heat: 0, decay: 0 };
    private pace: number;
    private pixels: number;
    private dustRow: number;
    private ashClock = 0;
    private daylight = NEUTRAL_TINT;
    /**
     * @param scale 1 = nuclear missile
     * @param detail Share of the full number of puffs
     */
    constructor(private ctx: VfxContext, private types: CombatTypes, private x: number, private y: number, private z: number,
        private scale: number, private detail: number, private matter: GroundMatter) {
        // A small cloud is over much sooner.
        this.pace = Math.pow(scale, -1.6);
        this.pixels = scale > 0.8 ? 2 : 1;
        this.dustRow = matter.getDustRow(x, z, ctx.ground.surfaceAt(x, z, y));
        this.puffs = this.createPuffs();
    }
    /** False when nothing is left of it. */
    update(dt: number): boolean {
        this.age += dt * this.pace;
        const { age, stage } = this;
        stage.height = 110 + 1330 * (1 - Math.exp(-age * 0.62));
        stage.major = 50 + 370 * (1 - Math.exp(-age * 0.6));
        stage.minor = 130 + 150 * (1 - Math.exp(-age * 0.85));
        stage.heat = 1.3 * Math.exp(-age * 0.4);
        stage.decay = Math.max(0, (age - LIFETIME * 0.56) / (LIFETIME * 0.44));
        this.dropAsh(dt);
        return age < LIFETIME;
    }
    draw(batch: SpriteBatch): void {
        const { ground, light } = this.ctx;
        this.daylight = light.tintAt(this.x + (this.x < ground.width * 128 ? GLOW_REACH : -GLOW_REACH),
            this.z + (this.z < ground.height * 128 ? GLOW_REACH : -GLOW_REACH));
        for (let i = 0; i < this.puffs.length; i += STRIDE) {
            this.drawPuff(batch, i);
        }
        this.drawRings(batch);
    }
    private createPuffs(): Float32Array {
        const { random } = this.ctx;
        const wanted: [Part, number][] = [[Part.Wave, 64], [Part.Stem, 34], [Part.Cap, 58], [Part.Crown, 12]];
        const values: number[] = [];
        for (const [part, full] of wanted) {
            const count = Math.max(6, Math.round(full * this.detail));
            for (let i = 0; i < count; i++) {
                // The golden angle spreads them evenly without a visible order.
                values.push(part, i * 2.39996 + random.spread(0.2), (i + random.next()) / count, random.spread(0.16),
                    random.range(0.8, 1.15), random.int(0, 3));
            }
        }
        return new Float32Array(values);
    }
    private drawPuff(batch: SpriteBatch, i: number): void {
        const { puffs, stage, age, scale, ctx } = this;
        const angle = puffs[i + 1];
        const phase = puffs[i + 2];
        const varied = puffs[i + 4];
        let heat = stage.heat + puffs[i + 3];
        let out = 0;
        let up = 0;
        let row = -1;
        let decay = stage.decay * 1.25 - (1 - varied) * 0.5;
        let turn = angle;
        switch (puffs[i] as Part) {
            case Part.Cap: {
                const roll = phase * TAU - 2.1 * (1 - Math.exp(-age * 0.45)) * 2.2;
                out = stage.major + Math.cos(roll) * stage.minor * varied;
                up = stage.height + Math.sin(roll) * stage.minor * 0.8;
                heat -= Math.sin(roll) * 0.16;
                break;
            }
            case Part.Crown:
                out = stage.major * phase * 0.9;
                up = stage.height + stage.minor * (0.82 - phase * 0.2);
                heat -= 0.12;
                break;
            case Part.Stem: {
                const flow = (phase + Math.min(age, LIFETIME * 0.6) * 0.17) % 1;
                up = flow * (stage.height - stage.minor * 0.3);
                out = (62 + 190 * Math.exp(-flow * 8) * Math.min(1, age)) * varied;
                turn += age * 0.5 + flow * 2;
                heat += flow * 0.3 - 0.34;
                row = flow < 0.45 && heat < 0.62 ? this.dustRow : -1;
                decay += (1 - flow) * stage.decay * 0.5;
                break;
            }
            case Part.Wave:
                out = 1750 * (1 - Math.exp(-age * 1.05)) * (0.74 + ((phase * 7) % 1) * 0.34);
                if (viewFrame.isSolid) {
                    out *= 1 - DRAWN_BACK * soft(...DRAWN, age);
                }
                up = 26 + 70 * phase * Math.min(1, age);
                heat = age < 0.35 ? heat - 0.1 : 0;
                decay = (age - 1.3) / 2.6 + (varied - 0.8) * 0.7;
                break;
        }
        if (decay >= 1) {
            return;
        }
        const drift = Math.min(8, Math.max(0, age - 1)) * 0.6 * (up / 1400);
        const x = this.x + Math.cos(turn) * out * scale + ctx.wind.x * drift;
        const z = this.z + Math.sin(turn) * out * scale + ctx.wind.z * drift;
        let floor = this.y;
        if (puffs[i] === Part.Wave) {
            // From a roof it pours down while it spreads.
            floor = Math.max(this.matter.getMapY(x, z), this.y - out * scale);
            row = age < 0.35 ? -1 : this.matter.getDustRow(x, z, ctx.ground.surfaceAt(x, z));
        }
        this.drawVolume(batch, x, floor + up * scale, z, heat, decay, row, puffs[i + 5], i);
    }
    /** Hot gas is a ball of fire, then smoke that glows from inside, then plain smoke. */
    private drawVolume(batch: SpriteBatch, x: number, y: number, z: number, heat: number, decay: number, row: number, variant: number, seed: number): void {
        const { ctx, types } = this;
        if (!ctx.view.contains(x, y, z, 90)) {
            return;
        }
        const { puff, fireball } = ctx.kit.sprites;
        const { palette } = ctx;
        const hot = heat > 0.84 && row < 0;
        const sprite = hot ? fireball : puff;
        const frame = hot ? (heat > 1.12 ? 2 : heat > 0.98 ? 3 : 4)
            : decay > 0 ? 4 + Math.min(3, decay * 4) : 3 + ((seed / STRIDE) & 1);
        const first = (hot ? variant % fireball.variants : variant) * sprite.frames;
        const color = row >= 0 ? row : hot ? palette.row("burn") : heat > 0.3 ? types.palettes.ember : palette.row(heat > 0.13 ? "oil" : "smoke");
        // The radiation on the ground shines on the dust above it, but not up to the cloud.
        const tint = hot || heat > 0.3 ? NEUTRAL_TINT : this.puffs[seed] === Part.Wave ? ctx.light.tintAt(x, z) : this.daylight;
        const { look } = this;
        look.seed = seed & 255;
        look.time = this.age;
        look.row = color;
        look.heat = hot ? 1 : 0;
        batch.addCloud(sprite, first, frame, false, color, x, y, z, this.pixels, 0, decay > 0.55 ? 1 - (decay - 0.55) * 1.6 : 1, tint,
            sprite.h[first + Math.floor(frame)] * this.pixels * 0.5 + 4, look);
    }
    /** Rings of vapour around the stem while the air is torn upwards. */
    private drawRings(batch: SpriteBatch): void {
        const { age, stage, types, ctx } = this;
        const { ring } = types.sprites;
        for (let i = 0; i < 2; i++) {
            const time = (age - 0.75 - i * 0.55) / 1.5;
            if (time > 0 && time < 1) {
                const image = i * ring.frames + Math.min(ring.frames - 1, 1 + Math.floor(time * 5));
                batch.add(ring, image, ctx.palette.row("steam"), this.x, this.y + stage.height * (0.42 + i * 0.3) * this.scale, this.z,
                    this.pixels + i, 0, 1 - time * 0.7, NEUTRAL_TINT, 40);
            }
        }
    }
    private dropAsh(dt: number): void {
        const { ctx, age, stage, scale } = this;
        if (age < 2.5 || age > LIFETIME * 0.85) {
            return;
        }
        this.ashClock += dt * 34 * this.detail * scale;
        while (this.ashClock >= 1) {
            this.ashClock -= 1;
            const angle = ctx.random.next() * TAU;
            const away = 1100 * scale * Math.sqrt(ctx.random.next());
            ctx.particles.spawn(this.types.ash, this.x + Math.cos(angle) * away, this.y + stage.height * scale * ctx.random.range(0.35, 0.8),
                this.z + Math.sin(angle) * away, 0, 0, 0);
        }
    }
}

import { PixelFilter } from "@/performance/quality/VisualQuality";
import { airLens } from "../air/AirLens";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { RAMPS } from "../core/VfxPalette";
import type { Blast } from "../core/VfxSignals";
import { buildLut, reduceColors } from "./PaletteLut";
import { MAX_WAVES, ScreenPass } from "./ScreenPass";
const COLORS = 256;
/** Shake and distortion change this many times per second, not smoothly. */
const STEPS_PER_SECOND = 24;
const MAX_SHAKE = 11;
const HUGE_BLAST = 8;
/** Trembling ground is felt less far away than the pressure of an explosion, and never shakes more than this. */
const TREMOR_REACH = 0.9, MOST_TREMOR = 0.42;
interface Wave {
    x: number;
    y: number;
    z: number;
    age: number;
    seconds: number;
    reach: number;
    strength: number;
}
/** Effects on the finished picture: screen shake, shock waves, flash and the 8-bit filter. */
export class ScreenModule implements VfxModule {
    readonly name = "screen";
    readonly pass: ScreenPass;
    private ctx!: VfxContext;
    private waves: Wave[] = [];
    private trauma = 0;
    private shakeSeconds = 0;
    /** What the ground does on its own, and for how long. */
    private tremor = 0;
    private tremorSeconds = 0;
    private flash = 0;
    private clock = 0;
    private gameColors: number[] = [];
    private lut?: Uint8Array;
    constructor() {
        this.pass = new ScreenPass(({ width, height }) => this.getWorldOrigin(width, height));
    }
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        ctx.signals.blast.on((blast) => this.react(blast));
        ctx.signals.gust.on((gust) => this.react(gust));
        ctx.signals.tremor.on(({ x, y, z, strength, seconds }) => {
            this.tremorSeconds = Math.max(this.tremorSeconds, seconds);
            this.tremor = Math.max(this.tremor, MOST_TREMOR * Math.min(1, strength) * Math.max(0, 1 - this.distanceTo(x, y, z) / TREMOR_REACH));
        });
        ctx.source.settings.pixelFilter.onChange.subscribe(this.applyFilter);
        this.applyFilter();
    }
    connect(world: VfxWorld): void {
        const { theater, game, worldScene } = world;
        const palettes = [theater.isoPalette, theater.unitPalette, theater.ovlPalette, theater.animPalette];
        const players = game.getCombatants().map((player: any) => theater.unitPalette.clone().remap(player.color));
        for (const palette of [...palettes, ...players]) {
            for (let index = 1; index < (palette?.size ?? 0); index++) {
                const color = palette.getColorAsHex(index);
                this.gameColors.push(color, darken(color, 0.8));
            }
        }
        this.lut = undefined;
        this.applyFilter();
        worldScene.postPass = this.pass;
        world.onDispose(() => {
            if (worldScene.postPass === this.pass) {
                worldScene.postPass = undefined;
            }
        });
    }
    /** Shakes the picture and sends a shock wave, depending on size and distance from the view. */
    react({ x, y, z, power }: Blast): void {
        const { view } = this.ctx;
        const distance = this.distanceTo(x, y, z);
        const nearness = Math.max(0, 1 - Math.max(0, distance - 0.6) / (0.8 + power * 0.15));
        if (!nearness) {
            return;
        }
        if (power >= 0.6) {
            this.trauma = Math.min(1, this.trauma + Math.min(0.9, 0.1 + power * 0.075) * nearness);
            this.shakeSeconds = Math.max(this.shakeSeconds, Math.min(2.6, 0.18 + power * 0.18));
        }
        // In the 3D view the front itself bends the picture, there where it is.
        if (power >= 0.9 && !airLens.isOn && view.contains(x, y, z, 120)) {
            if (this.waves.length >= MAX_WAVES) {
                this.waves.shift();
            }
            this.waves.push({ x, y, z, age: 0, seconds: 0.28 + Math.min(1.4, power * 0.06), reach: 60 + power * 34, strength: Math.min(9, 2 + power * 0.8) });
        }
        if (power >= HUGE_BLAST) {
            this.flash = Math.max(this.flash, 0.9 * nearness);
        }
    }
    /** From the middle of the view, 1 = at its edge. */
    private distanceTo(x: number, y: number, z: number): number {
        const { view } = this.ctx;
        return Math.hypot((view.toScreenX(x, z) - view.centerX) / Math.max(1, view.halfWidth), (view.toScreenY(x, y, z) - view.centerY) / Math.max(1, view.halfHeight));
    }
    update({ dt }: VfxFrame): void {
        this.clock += dt;
        this.shakeSeconds = Math.max(0, this.shakeSeconds - dt);
        this.trauma = this.shakeSeconds ? this.trauma * Math.exp(-2.2 * dt) : 0;
        this.tremorSeconds = Math.max(0, this.tremorSeconds - dt);
        this.tremor = this.tremorSeconds ? this.tremor : this.tremor * Math.exp(-3.5 * dt);
        this.flash = this.flash < 0.05 ? 0 : this.flash * Math.exp(-2.6 * dt);
        for (const wave of this.waves) {
            wave.age += dt;
        }
        this.waves = this.waves.filter((wave) => wave.age < wave.seconds);
        if (this.clock >= 1 / STEPS_PER_SECOND) {
            this.clock = 0;
            this.refresh();
        }
    }
    onQualityChange(): void {
        this.applyFilter();
    }
    dispose(): void {
        this.ctx?.source.settings.pixelFilter.onChange.unsubscribe(this.applyFilter);
        this.pass.dispose();
    }
    private refresh(): void {
        const { state } = this.pass;
        const { random, view, quality, source } = this.ctx;
        const enabled = quality.postProcess;
        const shake = enabled && source.settings.screenShake.value ? MAX_SHAKE * Math.max(this.trauma, this.tremor > 0.05 ? this.tremor : 0) ** 2 : 0;
        state.shakeX = Math.round(random.spread(shake));
        state.shakeY = Math.round(random.spread(shake * 0.8));
        state.flash = enabled ? Math.round(this.flash * 5) / 5 : 0;
        state.waves = enabled ? this.waves.map((wave) => {
            const progress = wave.age / wave.seconds;
            return {
                x: (view.toScreenX(wave.x, wave.z) - view.centerX + view.halfWidth) * view.zoom,
                y: (view.centerY - view.toScreenY(wave.x, wave.y, wave.z) + view.halfHeight) * view.zoom,
                radius: wave.reach * Math.sqrt(progress) * view.zoom,
                strength: Math.round(wave.strength * (1 - progress) * view.zoom),
            };
        }) : [];
    }
    private applyFilter = (): void => {
        const wanted = this.ctx.source.settings.pixelFilter.value;
        // Big pixels are always the player's own choice, so they work on every quality level.
        const filter = this.ctx.quality.postProcess || wanted > PixelFilter.Palette ? wanted : PixelFilter.Off;
        this.pass.state.block = filter === PixelFilter.Pixel2 ? 2 : filter === PixelFilter.Pixel3 ? 3 : 1;
        if (filter !== PixelFilter.Off) {
            this.lut ??= buildLut(reduceColors(this.gameColors, COLORS, Object.values(RAMPS).flat()));
        }
        this.pass.setPalette(filter === PixelFilter.Off ? null : this.lut!);
    };
    private getWorldOrigin(width: number, height: number): { x: number; y: number } {
        const { view } = this.ctx;
        const scale = width / Math.max(1, view.halfWidth * 2);
        return { x: width / 2 - view.centerX * scale, y: height / 2 + view.centerY * scale };
    }
}
function darken(color: number, factor: number): number {
    return (Math.round((color >> 16) * factor) << 16) | (Math.round(((color >> 8) & 255) * factor) << 8) | Math.round((color & 255) * factor);
}

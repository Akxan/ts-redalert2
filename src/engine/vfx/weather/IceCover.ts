import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { INK } from "../core/VfxPalette";
import { GlazeLayer } from "./layers/GlazeLayer";
import { Mark, type MarkMap } from "./MarkMap";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** Thinner ice bends instead of breaking. */
const BRITTLE = 0.12;
/** Seconds of strong freezing rain that close a hole, and seconds until flat grass stands up again. */
const HEALING_SECONDS = 50;
const GROWING_SECONDS = 260;
/** A machine on legs this heavy breaks the ice, a soldier does not. */
const HEAVY_STEP = 4;
/** Water below the ice that splashes up. */
const DEEP_ENOUGH = 1.5;
/** Ice of freezing rain on the ground. Tracks, wheels and explosions break it, and rain closes the holes again. */
export class IceCover implements WeatherPart {
    private glaze: GlazeLayer;
    private marks: MarkMap;
    private shard: ParticleType;
    private time = 0;
    private ice = 0;
    constructor(private ctx: VfxContext, { shared, highest, marks }: WeatherStage) {
        const { signals, sprites, palette } = ctx;
        this.marks = marks;
        this.glaze = new GlazeLayer(ctx.view, highest, marks.texture, shared, Order.Ice);
        ctx.root.add(this.glaze.mesh);
        const { snow, blue } = INK;
        const sprite = sprites.define("weather.shard", { width: 5, height: 4, frames: 4 }, (canvas, frame) => {
            const shape = [["..a..", ".bba.", "bcb..", ".c..."], [".ab..", "abbc.", ".bc..", "....."], ["...a.", "..ab.", ".abc.", ".bc.."], [".....", "abba.", ".bbc.", "....."]][frame];
            shape.forEach((row, y) => [...row].forEach((cell, x) => {
                if (cell !== ".") {
                    canvas.set(x, y, cell === "a" ? snow[4] : cell === "b" ? blue[5] : snow[1]);
                }
            }));
        });
        this.shard = new ParticleType({
            sprite, palettes: [palette.row("master")], life: [0.5, 1.3], animation: Animation.Still, gravity: 1500, ground: GroundRule.Bounce,
            bounce: 0.3, coverage: [1, 1, 1, 0.5], nearer: 3, priority: 0,
        });
        signals.roll.on(({ x, z, way, heft }) => {
            if (way === "tracks" || way === "wheels") {
                this.crack(x, z, 60 + 60 * heft, 0.5 + 0.5 * heft, 3 * heft);
            }
        });
        signals.step.on(({ x, z, weight }) => {
            if (weight >= HEAVY_STEP) {
                this.crack(x, z, 70, 0.9, 3);
            }
        });
        signals.blast.on(({ x, z, power }) => this.crack(x, z, 170 + 230 * Math.sqrt(power), 1, 10 * Math.sqrt(power)));
    }
    update({ dt, air, ground }: WeatherFrame): void {
        this.time += dt;
        this.ice = ground.ice;
        this.glaze.update(this.time, this.ctx.quality.fogLayers > 0 ? ground.ice : 0);
        this.marks.update(dt, ground.ice > BRITTLE ? air.freezing / HEALING_SECONDS : 1 / HEALING_SECONDS, 1 / GROWING_SECONDS);
    }
    dispose(): void {
        this.glaze.dispose();
    }
    /** @param strength 0 to 1 */
    private crack(x: number, z: number, radius: number, strength: number, shards: number): void {
        const { ctx, ice } = this;
        if (ice < BRITTLE) {
            return;
        }
        const isFresh = this.marks.at(Mark.Broken, x, z) < 0.3;
        this.marks.crack(x, z, radius, Math.min(1, strength));
        const { ground, kit, terrain, view, random, particles } = ctx;
        const y = ground.groundY(x, z);
        if (!isFresh || !view.contains(x, y, z, radius)) {
            return;
        }
        const isWet = terrain.waterAt(x, z) > DEEP_ENOUGH;
        for (let i = ctx.amount(shards * (0.4 + ice)); i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            const speed = random.range(40, 160) + radius * 0.4;
            const out = radius * random.range(0.2, 0.8);
            particles.spawn(this.shard, x + Math.cos(angle) * out, y + 4, z + Math.sin(angle) * out, Math.cos(angle) * speed, random.range(120, 340), Math.sin(angle) * speed);
        }
        if (isWet) {
            kit.splash(x, y, z, 0.8);
        }
    }
}

import { Surface } from "../core/GroundModel";
import type { IndexedCanvas } from "../core/IndexedCanvas";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { INK } from "../core/VfxPalette";
import { pickPlace } from "./places";
/** Wind in units per second that tears off leaves, and that tears off the most. */
const WEAKEST = 230;
const STRONGEST = 700;
const PER_SECOND = 30;
/** Leaves that a strong wind chases over the grass. */
export class Leaves {
    private type: ParticleType;
    private world?: VfxWorld;
    constructor(private ctx: VfxContext) {
        const sprite = ctx.sprites.define("weather.leaf", { width: 5, height: 5, frames: 4, variants: 3 }, drawLeaf);
        this.type = new ParticleType({
            sprite, palettes: [ctx.palette.row("master")], life: [1.3, 2.6], animation: Animation.Loop, fps: 11, gravity: 130, drag: 1.1,
            wind: 1, jitter: 2200, ground: GroundRule.Stop, coverage: [1, 1, 1, 0.3], nearer: 6, priority: 0,
        });
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    /** @param wind Units per second */
    update(seconds: number, wind: number): void {
        const { ctx, world } = this;
        const { view, random, ground, particles } = ctx;
        const share = Math.min(1, (wind - WEAKEST) / (STRONGEST - WEAKEST));
        for (let i = share > 0 ? ctx.amount(PER_SECOND * share * seconds) : 0; i > 0; i--) {
            const { x, z } = pickPlace(view, random, 1.1);
            if (ground.indexAt(x, z) >= 0 && ground.surfaceAt(x, z) === Surface.Grass && (world?.isRevealed(x, z) ?? true)) {
                particles.spawn(this.type, x, ground.groundY(x, z) + random.range(20, 190), z, 0, random.range(20, 120), 0);
            }
        }
    }
}
/** Turns over in the air: broad, slanted, edge on, slanted the other way. */
function drawLeaf(canvas: IndexedCanvas, frame: number, variant: number): void {
    const [dark, middle, light] = variant === 0 ? [INK.olive[2], INK.olive[4], INK.olive[5]]
        : variant === 1 ? [INK.earth[2], INK.earth[4], INK.earth[5]] : [INK.olive[1], INK.olive[3], INK.olive[4]];
    const shapes = [
        [".....", ".bc..", "abbc.", ".abb.", "....a"],
        [".....", "..c..", ".bb..", ".ab..", "a...."],
        [".....", ".....", "abbc.", ".....", "....."],
        [".....", ".c...", ".bb..", "..ba.", "...a."],
    ];
    shapes[frame].forEach((row, y) => [...row].forEach((cell, x) => {
        if (cell !== ".") {
            canvas.set(x, y, cell === "a" ? dark : cell === "b" ? middle : light);
        }
    }));
}
